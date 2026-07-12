// Assembles the demo video from recordings + overlays + narration.
//
//   node build-video.js timeline.json preview   -> output/demo-video-preview.mp4 (720p)
//   node build-video.js timeline.json final     -> output/demo-video-final-1080p.mp4 (1080p30)
//
// timeline.json:
// {
//   "audio": "../dmeo-video-audio.wav",       // relative to docs/demo/video-edit
//   "audioEnd": 214.5,                          // fade out end
//   "segments": [
//     { "id": "S01", "src": "temp/overlays/card_intro.png", "mode": "still",
//       "t0": 0, "t1": 7.4 },
//     { "id": "S02", "src": "recordings/01-top.webm", "mode": "speed",
//       "in": 1.0, "out": 14.0, "t0": 7.4, "t1": 16.0 },
//     { "id": "S03", "src": "recordings/02-admin-setup.webm", "mode": "freeze",
//       "in": 2.0, "out": 10.0, "t0": 16.0, "t1": 24.1,
//       "zoom": { "x": 0, "y": 0, "w": 1440, "h": 720 } }
//   ]
// }
// modes: still (image), cut (1:1, trimmed), speed (retimed to fit),
//        freeze (1:1 then hold last frame). zoom crops (2:1 aspect) then scales.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { ROOT } = require('./lib');
const { CUES } = require('./subtitles');

const timelinePath = path.resolve(__dirname, process.argv[2] || 'timeline.json');
const kind = process.argv[3] || 'preview';
const TL = JSON.parse(fs.readFileSync(timelinePath, 'utf8').replace(/^﻿/, ''));

const SEG_DIR = path.join(ROOT, 'temp', 'segs');
const OUT_DIR = path.join(ROOT, 'output');
const OVERLAYS = path.join(ROOT, 'temp', 'overlays');
fs.mkdirSync(SEG_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

function ff(args) {
  console.log('ffmpeg', args.join(' '));
  execFileSync('ffmpeg', ['-y', '-v', 'error', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
}

function buildSegment(seg, idx) {
  const dur = +(seg.t1 - seg.t0).toFixed(3);
  if (dur <= 0) throw new Error(`${seg.id}: non-positive duration`);
  const outFile = path.join(SEG_DIR, `${String(idx).padStart(2, '0')}-${seg.id}.mp4`);
  const src = path.join(ROOT, seg.src);
  let vf = [];
  if (seg.zoom) {
    const { x, y, w, h } = seg.zoom;
    if (Math.abs(w / h - 2) > 0.01) throw new Error(`${seg.id}: zoom must be 2:1 aspect (viewport ratio)`);
    vf.push(`crop=${w}:${h}:${x}:${y}`);
  }
  vf.push('scale=1920:960:flags=lanczos');

  if (seg.mode === 'still') {
    vf.push('fps=30', 'format=yuv420p');
    ff(['-loop', '1', '-t', String(dur), '-i', src, '-vf', vf.join(','), '-an',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', outFile]);
    return outFile;
  }

  const srcDur = +(seg.out - seg.in).toFixed(3);
  if (srcDur <= 0) throw new Error(`${seg.id}: bad in/out`);

  // Input-side -ss seeking is unreliable on Playwright's cue-less VFR webm;
  // decode from 0 and trim inside the filtergraph for frame accuracy.
  const trim = (extra) => {
    const chain = [`trim=start=${seg.in}:end=${seg.out}`, ...extra, ...vf];
    return chain.join(',');
  };

  if (seg.mode === 'speed') {
    const factor = srcDur / dur; // >1 = speed up
    ff(['-i', src, '-vf',
      trim([`setpts=(PTS-STARTPTS)/${factor.toFixed(5)}`]) + ',fps=30,format=yuv420p', '-an',
      '-t', String(dur), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', outFile]);
    return outFile;
  }

  if (seg.mode === 'freeze') {
    const hold = Math.max(0, dur - srcDur);
    ff(['-i', src, '-vf',
      trim(['setpts=PTS-STARTPTS']) + `,fps=30,tpad=stop_mode=clone:stop_duration=${hold.toFixed(3)},format=yuv420p`, '-an',
      '-t', String(dur), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', outFile]);
    return outFile;
  }

  if (seg.mode === 'cut') {
    ff(['-i', src, '-vf',
      `trim=start=${seg.in}:end=${(seg.in + dur).toFixed(3)},setpts=PTS-STARTPTS,` +
      vf.join(',') + ',fps=30,format=yuv420p', '-an',
      '-t', String(dur), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', outFile]);
    return outFile;
  }

  throw new Error(`${seg.id}: unknown mode ${seg.mode}`);
}

(function main() {
  // 1. per-segment normalized clips (pass --skip-segs to reuse existing files)
  const skipSegs = process.argv.includes('--skip-segs');
  const files = TL.segments.map((seg, i) => {
    const f = path.join(SEG_DIR, `${String(i).padStart(2, '0')}-${seg.id}.mp4`);
    if (skipSegs && fs.existsSync(f)) return f;
    return buildSegment(seg, i);
  });
  const expectTotal = TL.segments[TL.segments.length - 1].t1;

  // 2. concat — use the concat FILTER: the concat demuxer mishandles the
  // per-segment timestamps here (overlapping PTS shifted content earlier).
  const baseFile = path.join(SEG_DIR, '_base.mp4');
  const catInputs = [];
  files.forEach((f) => catInputs.push('-i', f));
  const catFilter =
    files.map((_, i) => `[${i}:v]`).join('') + `concat=n=${files.length}:v=1:a=0,fps=30,setpts=N/(30*TB)[v]`;
  ff([...catInputs, '-filter_complex', catFilter, '-map', '[v]',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', baseFile]);

  // 3. band overlays + audio
  const audio = path.join(ROOT, TL.audio);
  const audioEnd = TL.audioEnd || expectTotal;
  const myGroup = TL.myGroup || '';

  const inputs = ['-i', baseFile];
  const chipWindow = TL.chipWindow; // e.g. [139.8, 148.0]
  // scene-role band ranges: label-only band shown for the whole scene window,
  // cue bands (with subtitles) overlay on top of it.
  const roleRanges = TL.roleRanges || []; // [{ role: 'admin'|'participant', start, end }]
  const usedCues = CUES;
  roleRanges.forEach((r) => {
    inputs.push('-loop', '1', '-t', String(Math.ceil(r.end + 1)), '-r', '5',
      '-i', path.join(OVERLAYS, `band_plain_${r.role}.png`));
  });
  // single-frame PNG inputs are not repeated reliably by overlay in this
  // ffmpeg build; loop each band into a real stream lasting to its window end.
  usedCues.forEach((cue) => {
    inputs.push('-loop', '1', '-t', String(Math.ceil(cue.end + 1)), '-r', '5',
      '-i', path.join(OVERLAYS, `band_${cue.id}.png`));
  });
  if (chipWindow) {
    inputs.push('-loop', '1', '-t', String(Math.ceil(chipWindow[1] + 1)), '-r', '5',
      '-i', path.join(OVERLAYS, 'chip_seed.png'));
  }
  inputs.push('-i', audio);
  const roleOff = 1;
  const cueOff = roleOff + roleRanges.length;
  const chipIdx = cueOff + usedCues.length;
  const audioIdx = chipIdx + (chipWindow ? 1 : 0);

  // concat -c copy leaves per-segment timestamp quirks that break
  // enable='between(t,...)'; regenerate uniform PTS from frame numbers first.
  let filter = `[0:v]fps=30,setpts=N/(30*TB),pad=1920:1080:0:0:color=0x7C79F5,format=yuv420p[v0];`;
  let cur = 'v0';
  let vn = 0;
  roleRanges.forEach((r, i) => {
    const nxt = `v${++vn}`;
    filter += `[${cur}][${roleOff + i}:v]overlay=0:960:enable='between(t,${r.start},${r.end})'[${nxt}];`;
    cur = nxt;
  });
  usedCues.forEach((cue, i) => {
    const nxt = `v${++vn}`;
    const end = Math.min(cue.end + 0.45, (usedCues[i + 1] ? usedCues[i + 1].start - 0.05 : audioEnd));
    filter += `[${cur}][${cueOff + i}:v]overlay=0:960:enable='between(t,${(cue.start - 0.15).toFixed(2)},${end.toFixed(2)})'[${nxt}];`;
    cur = nxt;
  });
  if (chipWindow) {
    filter += `[${cur}][${chipIdx}:v]overlay=W-w-30:24:enable='between(t,${chipWindow[0]},${chipWindow[1]})'[vc];`;
    cur = 'vc';
  }
  // narration: optional cut ranges (in ORIGINAL audio time), light denoise,
  // fade out, loudness normalize. audioEnd is in FINAL (post-cut) time.
  const cuts = TL.audioCuts || [];
  let aChain;
  if (cuts.length) {
    const parts = [];
    let pos = 0;
    cuts.forEach(([cs, ce], i) => {
      parts.push(`[${audioIdx}:a]atrim=${pos}:${cs},asetpts=PTS-STARTPTS[na${i}];`);
      pos = ce;
    });
    parts.push(`[${audioIdx}:a]atrim=start=${pos},asetpts=PTS-STARTPTS[na${cuts.length}];`);
    const labels = Array.from({ length: cuts.length + 1 }, (_, i) => `[na${i}]`).join('');
    aChain = parts.join('') + `${labels}concat=n=${cuts.length + 1}:v=0:a=1[ncat];[ncat]`;
  } else {
    aChain = `[${audioIdx}:a]`;
  }
  filter += aChain +
    `atrim=0:${audioEnd},afftdn=nr=10:nf=-28,afade=t=out:st=${audioEnd - 1.2}:d=1.2,loudnorm=I=-16:TP=-1.5:LRA=11[nar]`;
  // optional BGM: TL.bgm = { "file": "assets/bgm.mp3", "volume": 0.08 }
  if (TL.bgm) {
    const bgmIdx = audioIdx + 1;
    inputs.push('-stream_loop', '-1', '-i', path.join(ROOT, TL.bgm.file));
    filter += `;[${bgmIdx}:a]atrim=0:${audioEnd},volume=${TL.bgm.volume ?? 0.08},` +
      `afade=t=in:st=0:d=1.5,afade=t=out:st=${audioEnd - 2.5}:d=2.5[bgm];` +
      `[nar][bgm]amix=inputs=2:duration=first:normalize=0[aud]`;
  } else {
    filter += `;[nar]anull[aud]`;
  }

  const isFinal = kind === 'final';
  const outFile = path.join(OUT_DIR, isFinal ? 'demo-video-final-1080p.mp4' : 'demo-video-preview.mp4');
  const args = [
    ...inputs,
    '-filter_complex', filter,
    '-map', `[${cur}]`, '-map', '[aud]',
    '-t', String(Math.max(expectTotal, audioEnd)),
    '-r', '30',
    '-c:v', 'libx264',
    '-preset', isFinal ? 'slow' : 'veryfast',
    '-crf', isFinal ? '18' : '26',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '192k',
    '-movflags', '+faststart',
  ];
  if (!isFinal) args.push('-vf');
  // (scaling for preview happens via -s to keep filtergraph unchanged)
  if (!isFinal) {
    args.pop(); // remove '-vf' - use -s instead
    args.push('-s', '1280x720');
  }
  args.push(outFile);
  ff(args);
  console.log('OUTPUT:', outFile);
})();
