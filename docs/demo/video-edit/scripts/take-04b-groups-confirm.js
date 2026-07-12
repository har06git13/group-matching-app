// Take 04b (admin): groups page already has the generated draft (第1案).
// Films: group cards reveal (scroll), linger on testいちねんせい's card,
// confirm, final check, publish. Complements the recovered take 04a footage.
const { launchProfile, sleep, slowScroll } = require('./lib');
const F = require('./flows');
const { FILM, marker, saveVideo, readState, writeState } = require('./take-utils');

(async () => {
  const { eventId } = readState();
  if (!eventId) throw new Error('no eventId in take-state.json');

  const m = marker('04b-groups-confirm');
  const context = await launchProfile('admin', { record: true, recordingName: '04b-groups-confirm', cursor: true });
  context.setDefaultTimeout(90_000);
  const page = context.pages()[0] || (await context.newPage());
  m.start();

  await page.goto(`http://localhost:5173/admin/events/${eventId}/groups`, { waitUntil: 'networkidle' });
  await page.getByText('最新のグループ案').waitFor({ timeout: 60_000 });
  m.mark('groups-page-shown');
  await sleep(800);

  // start from the draft heading so the regenerate button isn't prominent
  await page.getByText('最新のグループ案').scrollIntoViewIfNeeded();
  await sleep(2500);
  m.mark('draft-heading-shown');

  await slowScroll(page, 700, 3500);
  m.mark('cards-scroll-1');
  await sleep(2000);

  // linger on the card containing testいちねんせい
  const myCard = page.locator('[class*="groupCard"]', { hasText: 'testいちねんせい' }).first();
  const myGroup = await myCard
    .locator('[class*="groupName"]')
    .first()
    .textContent()
    .then((s) => (s || '').trim())
    .catch(() => null);
  await myCard.scrollIntoViewIfNeeded();
  await sleep(500);
  m.mark('my-group-card-shown', { myGroup });
  writeState({ myGroup });
  await sleep(3500);

  await slowScroll(page, 700, 3500);
  m.mark('cards-scroll-2');
  await sleep(2000);

  // confirm -> final check -> publish
  await F.adminConfirmGroup(page, FILM);
  m.mark('confirmed-final-check-shown');
  await sleep(3000);
  await F.adminPublish(page, FILM);
  m.mark('published-badge-shown');
  await sleep(3500);

  m.save();
  await saveVideo(page, context, '04b-groups-confirm');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
