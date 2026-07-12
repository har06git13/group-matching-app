// Take 01: TopPage (not logged in). Hero, slow scroll through the page.
// Covers scene 1 (intro) and provides spare footage for the ending.
const { launchGuest, sleep, slowScroll } = require('./lib');
const { marker, saveVideo } = require('./take-utils');

(async () => {
  const m = marker('01-top');
  const { browser, context } = await launchGuest({ record: true, recordingName: '01-top', cursor: false });
  const page = await context.newPage();
  m.start();

  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  m.mark('top-loaded');
  await sleep(5000); // hero: logo, catch copy
  m.mark('hero-still-done');

  await slowScroll(page, 700, 3500);
  m.mark('scrolled-mid');
  await sleep(2500);
  await slowScroll(page, 900, 4000);
  m.mark('scrolled-lower');
  await sleep(2500);
  await slowScroll(page, 900, 4000);
  m.mark('scrolled-bottom');
  await sleep(2500);

  // back to hero for a clean still (usable for the ending too)
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'auto' }));
  await sleep(4000);
  m.mark('hero-final-still');

  m.save();
  await saveVideo(page, context, '01-top', browser);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
