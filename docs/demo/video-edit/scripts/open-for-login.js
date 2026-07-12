// Opens a headed browser with the persistent profile for manual Google login.
// No credentials are typed or stored by this script; login state lives only
// inside the profile directory. The script waits until the browser window
// is closed by the user, then exits.
//
// Usage: node open-for-login.js <admin|participant>
const { launchProfile, APP_URL } = require('./lib');

const role = process.argv[2];
if (!['admin', 'participant'].includes(role)) {
  console.error('Usage: node open-for-login.js <admin|participant>');
  process.exit(1);
}

(async () => {
  const context = await launchProfile(role);
  const page = context.pages()[0] || (await context.newPage());
  await page.goto(APP_URL, { waitUntil: 'domcontentloaded' });
  console.log(`[${role}] browser is open at ${APP_URL}.`);
  console.log('Please complete Google login manually, then close the browser window.');
  await new Promise((resolve) => context.on('close', resolve));
  console.log(`[${role}] browser closed. Login state saved in the profile.`);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
