// Shared scaffolding for filmed takes: mark timestamps relative to the
// recording start and persist the raw webm into recordings/.
const fs = require('fs');
const path = require('path');
const { ROOT } = require('./lib');

const FILM = { delay: 60, pause: 2200, human: true };

function marker(name) {
  const marks = [];
  let t0 = null;
  return {
    start() {
      t0 = Date.now();
      this.mark('recording-baseline');
    },
    mark(label, extra = {}) {
      const t = t0 ? (Date.now() - t0) / 1000 : 0;
      marks.push({ label, t: Math.round(t * 100) / 100, ...extra });
      console.log(`[mark ${name}] ${t.toFixed(1)}s ${label}`);
    },
    save() {
      const dir = path.join(ROOT, 'temp', 'marks');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(marks, null, 2));
      console.log(`[marks saved] ${name}.json`);
    },
  };
}

// context.close() finalizes the video file; then move it to recordings/.
async function saveVideo(page, context, name, browser = null) {
  const video = page.video();
  await context.close();
  if (browser) await browser.close();
  const src = await video.path();
  const dir = path.join(ROOT, 'recordings');
  fs.mkdirSync(dir, { recursive: true });
  const dest = path.join(dir, `${name}.webm`);
  fs.copyFileSync(src, dest);
  console.log('[recording saved]', dest);
  return dest;
}

const STATE_FILE = path.join(ROOT, 'temp', 'take-state.json');
function readState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch {
    return {};
  }
}
function writeState(patch) {
  const cur = readState();
  const next = { ...cur, ...patch };
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(next, null, 2));
  return next;
}

module.exports = { FILM, marker, saveVideo, readState, writeState };
