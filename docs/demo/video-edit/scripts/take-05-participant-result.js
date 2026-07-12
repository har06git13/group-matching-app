// Take 05 (participant): home -> group result page (group, members, summary,
// conversation starters). Covers scene 11.
const { launchProfile, sleep, slowScroll } = require('./lib');
const F = require('./flows');
const { FILM, marker, saveVideo, readState } = require('./take-utils');

(async () => {
  const { eventId } = readState();
  if (!eventId) throw new Error('no eventId in take-state.json; run take-02 first');

  const m = marker('05-participant-result');
  const context = await launchProfile('participant', { record: true, recordingName: '05-participant-result', cursor: true });
  context.setDefaultTimeout(90_000);
  const page = context.pages()[0] || (await context.newPage());
  m.start();

  await page.goto('http://localhost:5173/home', { waitUntil: 'networkidle' });
  await page.locator(`a[href*="${eventId}"]`, { hasText: 'グループ結果を確認する' }).waitFor({ timeout: 30_000 });
  m.mark('home-shown');
  await sleep(2500);

  const resultText = await F.participantViewResult(page, eventId, FILM);
  m.mark('result-page-shown');
  await sleep(3500); // your group + member badges

  await slowScroll(page, 500, 3000);
  m.mark('summary-shown'); // このグループについて
  await sleep(3000);
  await slowScroll(page, 400, 2500);
  m.mark('conversation-starters-shown'); // 会話のきっかけ
  await sleep(4000);

  const groupLine = (resultText.match(/グループ[^\n]{0,20}/) || [null])[0];
  m.mark('done', { groupLine });
  m.save();
  await saveVideo(page, context, '05-participant-result');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
