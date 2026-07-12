// Take 04 (admin): event detail -> seed 19 demo participants -> participants
// table -> group generation -> review cards -> confirm -> publish.
// Covers scenes 8-10.
const { launchProfile, sleep, slowScroll } = require('./lib');
const F = require('./flows');
const { FILM, marker, saveVideo, readState, writeState } = require('./take-utils');

(async () => {
  const { eventId } = readState();
  if (!eventId) throw new Error('no eventId in take-state.json; run take-02 first');

  const m = marker('04-admin-groups');
  const context = await launchProfile('admin', { record: true, recordingName: '04-admin-groups', cursor: true });
  context.setDefaultTimeout(90_000);
  const page = context.pages()[0] || (await context.newPage());
  m.start();

  // Scene 8: seed demo participants
  await page.goto(`http://localhost:5173/admin/events/${eventId}`, { waitUntil: 'networkidle' });
  await page.getByText('デモ用参加者を追加').waitFor({ timeout: 30_000 });
  m.mark('event-detail-shown');
  await sleep(2000);
  await page.getByText('デモ用参加者を追加').scrollIntoViewIfNeeded();
  await sleep(1200);
  m.mark('seed-panel-shown');
  await F.adminSeedDemo(page, 19, FILM);
  m.mark('seed-done');
  await sleep(1200);

  // participants table
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  await sleep(1500);
  const rows = await F.adminOpenParticipants(page, FILM);
  m.mark('participants-table-shown', { rows });
  await sleep(2000);
  await slowScroll(page, 500, 2800);
  m.mark('participants-table-scrolled');
  await sleep(1500);

  // Scene 9: group generation
  await page.goBack({ waitUntil: 'networkidle' }).catch(() => {});
  await page.goto(`http://localhost:5173/admin/events/${eventId}`, { waitUntil: 'networkidle' });
  await page.getByRole('link', { name: 'グループ生成・管理' }).waitFor({ timeout: 30_000 });
  await sleep(1200);
  const F2 = require('./flows');
  await F2.click(page, page.getByRole('link', { name: 'グループ生成・管理' }), FILM);
  await page.waitForURL('**/groups', { timeout: 30_000 });
  await page.getByRole('button', { name: /グループ案を(再)?生成する/ }).waitFor({ timeout: 30_000 });
  m.mark('groups-page-shown');
  await sleep(2000);
  const t0 = Date.now();
  await F2.click(page, page.getByRole('button', { name: /グループ案を(再)?生成する/ }), FILM);
  m.mark('generate-clicked');
  await page.getByRole('button', { name: 'このグループ案を確定する' }).waitFor({ timeout: 420_000 });
  m.mark('groups-generated', { seconds: (Date.now() - t0) / 1000 });
  await sleep(2500);

  // find the group containing testいちねんせい and record its name
  const myGroup = await page.evaluate(() => {
    const cards = document.querySelectorAll('[class*="groupCard"]');
    for (const c of cards) {
      if (c.innerText.includes('testいちねんせい')) {
        const nameEl = c.querySelector('[class*="groupName"]');
        return nameEl ? nameEl.textContent.trim() : null;
      }
    }
    return null;
  });
  m.mark('my-group-found', { myGroup });
  writeState({ myGroup });

  // review group cards slowly
  await slowScroll(page, 700, 3500);
  m.mark('group-cards-scroll-1');
  await sleep(2000);
  await slowScroll(page, 700, 3500);
  m.mark('group-cards-scroll-2');
  await sleep(2000);

  // linger on the card that includes testいちねんせい
  const myCard = page.locator('[class*="groupCard"]', { hasText: 'testいちねんせい' }).first();
  if (await myCard.count()) {
    await myCard.scrollIntoViewIfNeeded();
    await sleep(3500);
    m.mark('my-group-card-lingered');
  }

  // Scene 10: confirm -> publish
  await F.adminConfirmGroup(page, FILM);
  m.mark('confirmed-final-check-shown');
  await sleep(2500);
  await F.adminPublish(page, FILM);
  m.mark('published-badge-shown');
  await sleep(3000);

  m.save();
  await saveVideo(page, context, '04-admin-groups');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
