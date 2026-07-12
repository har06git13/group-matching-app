// Take 05b (participant, retake): result page viewing.
// Fix over take-05: no double page load, and wait until the header shows the
// app nickname (testいちねんせい) so the Google account display name never
// appears in any captured frame.
const { launchProfile, sleep, slowScroll, humanClick } = require('./lib');
const { FILM, marker, saveVideo, readState } = require('./take-utils');

(async () => {
  const { eventId } = readState();
  if (!eventId) throw new Error('no eventId in take-state.json');

  const m = marker('05b-participant-result');
  const context = await launchProfile('participant', { record: true, recordingName: '05b-participant-result', cursor: true });
  context.setDefaultTimeout(90_000);
  const page = context.pages()[0] || (await context.newPage());
  m.start();

  await page.goto('http://localhost:5173/home', { waitUntil: 'networkidle' });
  const resultLink = page.locator(`a[href*="${eventId}"]`, { hasText: 'グループ結果を確認する' });
  await resultLink.waitFor({ timeout: 30_000 });
  // never film the transient Google display name: wait for the app nickname
  await page.getByText('testいちねんせい').first().waitFor({ timeout: 30_000 });
  await sleep(1500);
  m.mark('home-shown-nickname-ok');
  await sleep(2500);

  await humanClick(page, resultLink);
  await page.waitForURL('**/result', { timeout: 30_000 });
  await page.getByText('あなたのグループ').waitFor({ timeout: 30_000 });
  m.mark('result-page-shown');
  await sleep(3500);

  await slowScroll(page, 500, 3000);
  m.mark('summary-shown');
  await sleep(3000);
  await slowScroll(page, 400, 2500);
  m.mark('conversation-starters-shown');
  await sleep(4000);

  m.save();
  await saveVideo(page, context, '05b-participant-result');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
