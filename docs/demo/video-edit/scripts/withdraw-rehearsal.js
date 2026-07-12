// Unfilmed cleanup: withdraw the participant from the rehearsal event so the
// filming home screen shows only the real demo event. Reversible (再参加する).
const { launchProfile } = require('./lib');

const EVENT_ID = process.argv[2] || 'evt-268393e4';

(async () => {
  const ctx = await launchProfile('participant');
  ctx.setDefaultTimeout(30_000);
  const page = ctx.pages()[0] || (await ctx.newPage());
  await page.goto('http://localhost:5173/home', { waitUntil: 'networkidle' });
  const card = page.locator('[class*="myEventCard"]', { hasText: EVENT_ID });
  await card.first().waitFor({ timeout: 30_000 });
  const btn = card.getByRole('button', { name: '参加取り消し' });
  if (await btn.count()) {
    await btn.click();
    await page.getByText('取り消し済みのイベント').waitFor({ timeout: 15_000 });
    console.log('withdrawn from', EVENT_ID);
  } else {
    console.log('no withdraw button (already withdrawn?)');
  }
  await ctx.close();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
