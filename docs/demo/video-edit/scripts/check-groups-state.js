// Dumps the current state of the groups page for the demo event.
const { launchProfile } = require('./lib');
const { readState } = require('./take-utils');

(async () => {
  const { eventId } = readState();
  const ctx = await launchProfile('admin');
  ctx.setDefaultTimeout(60_000);
  const page = ctx.pages()[0] || (await ctx.newPage());
  await page.goto(`http://localhost:5173/admin/events/${eventId}/groups`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /グループ案を(再)?生成する/ }).waitFor({ timeout: 60_000 }).catch(() => {});
  await page.waitForTimeout(3000);
  const text = await page.evaluate(() => document.body.innerText);
  const lines = text.split('\n').filter((l) => l.trim());
  console.log(lines.slice(0, 60).join('\n'));
  await ctx.close();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
