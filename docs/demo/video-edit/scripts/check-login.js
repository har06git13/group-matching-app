// Verifies that the saved profile is logged in to the app.
// Opens /home headless; if auth is missing the app redirects to the top page.
// Prints the header nickname if available. Never touches credentials.
//
// Usage: node check-login.js <admin|participant>
const { launchProfile, APP_URL } = require('./lib');

const role = process.argv[2];
if (!['admin', 'participant'].includes(role)) {
  console.error('Usage: node check-login.js <admin|participant>');
  process.exit(1);
}

(async () => {
  const context = await launchProfile(role);
  const page = context.pages()[0] || (await context.newPage());
  await page.goto(`${APP_URL}/home`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(4000); // allow Firebase auth to restore + redirects
  const url = page.url();
  const bodyText = await page.evaluate(() => document.body.innerText.slice(0, 400));
  console.log(`[${role}] final URL: ${url}`);
  if (url.includes('/home')) {
    console.log(`[${role}] LOGGED IN`);
    console.log('--- page text head ---');
    console.log(bodyText);
  } else {
    console.log(`[${role}] NOT LOGGED IN (redirected away from /home)`);
  }
  await context.close();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
