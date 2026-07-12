// End-to-end rehearsal (NOT filmed): validates every selector and measures
// AI generation times on a throwaway event under the backdrop organization.
// Writes a report to ../temp/rehearsal-report.json.
//
// Usage: node rehearsal.js [existingEventId]
//   With an eventId, skips creation/setup and resumes from participant answering.
const fs = require('fs');
const path = require('path');
const { launchProfile, ROOT } = require('./lib');
const F = require('./flows');

const FAST = { delay: 3, pause: 250, human: false };
const resumeEventId = process.argv[2] || null;

(async () => {
  const report = { startedAt: new Date().toISOString(), steps: [] };
  const log = (name, extra = {}) => {
    console.log(`[rehearsal] ${name}`, JSON.stringify(extra));
    report.steps.push({ name, at: new Date().toISOString(), ...extra });
  };

  const adminCtx = await launchProfile('admin');
  adminCtx.setDefaultTimeout(60_000);
  const admin = adminCtx.pages()[0] || (await adminCtx.newPage());

  let eventId = resumeEventId;
  if (!eventId) {
    // 1. Event under backdrop org
    await F.adminOpenOrgDetail(admin, '△△大学吹奏楽部', FAST);
    log('org detail opened');

    eventId = await F.adminCreateEvent(admin, {
      title: 'リハーサル用イベント',
      purpose: '初対面の新入生同士が自然に話せるグループ分けをしたい。学年や所属だけで固まらないようにしつつ、共通の話題が生まれやすい組み合わせにしたい。',
      description: '初参加者が多いので、緊張をほぐせるグループにしたいです。',
    }, FAST);
    log('event created', { eventId });

    // 2. AI setup
    const setupSec = await F.adminRunAiSetup(admin, {
      participants: '大学1、2年生が中心。20人。初対面または初参加が多い。',
      avoidances: '同じ学年や所属だけで固まること。初参加者が孤立すること。',
      priorities: '共通の話題が生まれやすい組み合わせ。会話が得意な人が特定グループに偏らないこと。',
      freeText: 'なんとなく良い感じに分けたい気持ちを汲んでほしいです。',
    }, FAST);
    log('ai setup proposal generated', { seconds: setupSec });
    report.proposalText = (await F.readProposal(admin)).slice(0, 3000);

    // 3. Edit one criterion, approve, start collecting
    await F.adminEditFirstCriterion(admin, ' 初参加者への配慮を優先。', FAST);
    log('criterion edited');
    await F.adminApprove(admin, FAST);
    log('approved');
    await F.adminStartCollecting(admin, FAST);
    log('collecting answers');
    await F.adminCopyEventId(admin, FAST).catch((e) => log('copy failed (non-fatal)', { error: String(e).slice(0, 200) }));
  } else {
    log('resuming with existing event', { eventId });
  }

  // 4. Participant joins and answers
  const partCtx = await launchProfile('participant');
  partCtx.setDefaultTimeout(60_000);
  const part = partCtx.pages()[0] || (await partCtx.newPage());
  await part.goto('http://localhost:5173/home', { waitUntil: 'networkidle' });
  const alreadyJoined = (await part.locator(`a[href*="${eventId}"]`).count()) > 0;
  if (!alreadyJoined) {
    await F.participantJoin(part, eventId, FAST);
    log('participant joined');
  } else {
    log('participant already joined');
  }
  const answers = await F.participantAnswerQuestions(part, eventId, FAST);
  log('participant answered', { answers });
  report.answers = answers;

  // 5. Seed 19 demo participants
  await admin.goto(`http://localhost:5173/admin/events/${eventId}`, { waitUntil: 'networkidle' });
  await F.adminSeedDemo(admin, 19, FAST);
  log('seeded 19 demo participants');
  const rows = await F.adminOpenParticipants(admin, FAST);
  log('participants table', { rows });

  // 6. Generate groups
  const groupsSec = await F.adminGenerateGroups(admin, eventId, FAST);
  log('groups generated', { seconds: groupsSec });
  const groupsText = await admin.evaluate(() => document.body.innerText);
  report.groupsText = groupsText.slice(0, 6000);
  const hasIchinensei = groupsText.includes('testいちねんせい');
  log('group page mentions testいちねんせい', { hasIchinensei });

  // 7. Confirm + publish
  await F.adminConfirmGroup(admin, FAST);
  log('confirmed');
  await F.adminPublish(admin, FAST);
  log('published');

  // 8. Participant checks result
  const resultText = await F.participantViewResult(part, eventId, FAST);
  report.resultText = resultText.slice(0, 3000);
  log('participant result page ok');

  report.finishedAt = new Date().toISOString();
  report.eventId = eventId;
  const out = path.join(ROOT, 'temp', 'rehearsal-report.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(report, null, 2));
  console.log('[rehearsal] DONE. report:', out);

  await adminCtx.close();
  await partCtx.close();
})().catch((err) => {
  console.error('[rehearsal] FAILED:', err);
  process.exit(1);
});
