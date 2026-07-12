// Take 02 (admin): home -> admin top -> register org -> create event ->
// AI setup -> proposal -> edit -> approve -> start collecting -> copy ID.
// Covers scenes 2-6 in one continuous recording; cut points come from marks.
const { launchProfile, sleep, slowScroll } = require('./lib');
const F = require('./flows');
const { FILM, marker, saveVideo, writeState } = require('./take-utils');

(async () => {
  const m = marker('02-admin-setup');
  const context = await launchProfile('admin', { record: true, recordingName: '02-admin-setup', cursor: true });
  context.setDefaultTimeout(90_000);
  const page = context.pages()[0] || (await context.newPage());
  m.start();

  // Scene 2: home -> admin top -> register org
  await page.goto('http://localhost:5173/home', { waitUntil: 'networkidle' });
  await page.getByRole('link', { name: '管理者画面へ' }).waitFor({ timeout: 30_000 });
  m.mark('home-shown');
  await sleep(3000);
  await F.adminGoToAdminTop(page, FILM);
  m.mark('admin-top-shown'); // org list with backdrop org
  await sleep(1500);
  await F.adminRegisterOrg(page, '○○大学△△サークル', FILM);
  m.mark('org-registered-detail-shown');
  await sleep(1500);

  // Scene 3: create event
  const eventId = await F.adminCreateEvent(page, {
    title: '新入生歓迎交流会',
    purpose: '初対面の新入生同士が自然に話せるグループ分けをしたい。学年や所属だけで固まらないようにしつつ、共通の話題が生まれやすい組み合わせにしたい。',
    description: '初参加者が多いので、緊張をほぐせるグループにしたいです。',
  }, FILM);
  m.mark('event-created-detail-shown', { eventId });
  writeState({ eventId });
  await sleep(2500); // event ID visible at top of detail page

  // Scene 4: AI setup (input -> proposal)
  const aiSeconds = await F.adminRunAiSetup(page, {
    participants: '大学1、2年生が中心。20人。初対面または初参加が多い。',
    avoidances: '同じ学年や所属だけで固まること。初参加者が孤立すること。',
    priorities: '共通の話題が生まれやすい組み合わせ。会話が得意な人が特定グループに偏らないこと。',
    freeText: 'なんとなく良い感じに分けたい気持ちを汲んでほしいです。',
  }, FILM);
  m.mark('proposal-shown', { aiSeconds });
  await sleep(2000);
  await slowScroll(page, 600, 3200);
  m.mark('proposal-questions-scrolled');
  await sleep(1500);
  await slowScroll(page, 600, 3200);
  m.mark('proposal-criteria-scrolled');
  await sleep(2000);

  // Scene 5: edit -> approve
  await F.adminEditFirstCriterion(page, ' 初参加者への配慮を優先。', FILM);
  m.mark('criterion-edited-back-to-confirm');
  await sleep(1200);
  await F.adminApprove(page, FILM);
  m.mark('approved-summary-shown');
  await sleep(2500);

  // Scene 6: start collecting -> event ID copy
  await F.adminStartCollecting(page, FILM);
  m.mark('collecting-badge-shown');
  await sleep(1500);
  await F.adminCopyEventId(page, FILM).catch((e) => m.mark('copy-failed', { error: String(e).slice(0, 120) }));
  m.mark('event-id-copied');
  await sleep(3000);

  m.save();
  await saveVideo(page, context, '02-admin-setup');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
