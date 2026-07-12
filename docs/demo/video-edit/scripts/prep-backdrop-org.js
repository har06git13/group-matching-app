// Pre-registers the backdrop organization "△△大学吹奏楽部" for the admin
// account (not filmed). Required so that /admin does not redirect to /home
// when the org list is empty (see script section 8.4).
const { launchProfile } = require('./lib');

(async () => {
  const context = await launchProfile('admin');
  const page = context.pages()[0] || (await context.newPage());
  context.setDefaultTimeout(60_000);

  // Check if it already exists
  await page.goto('http://localhost:5173/admin', { waitUntil: 'networkidle' });
  await page.waitForTimeout(3000);
  const text = await page.evaluate(() => document.body.innerText);
  if (text.includes('△△大学吹奏楽部')) {
    console.log('backdrop org already exists, nothing to do');
    await context.close();
    return;
  }

  // /admin redirects to /home when the admin has no orgs; go directly.
  await page.goto('http://localhost:5173/organizations/new', { waitUntil: 'networkidle' });
  await page.getByLabel(/団体名/).fill('△△大学吹奏楽部');
  await page.getByRole('button', { name: '団体を登録する' }).click();
  await page.waitForURL('**/admin/organizations/**', { timeout: 30_000 });
  console.log('backdrop org created:', page.url());
  await context.close();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
