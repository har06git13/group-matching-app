// Debug: answer the rehearsal event questions and dump the form state.
const { launchProfile } = require('./lib');
const F = require('./flows');

const EVENT_ID = process.argv[2] || 'evt-268393e4';
const FAST = { delay: 3, pause: 200 };

(async () => {
  const ctx = await launchProfile('participant');
  ctx.setDefaultTimeout(30_000);
  const page = ctx.pages()[0] || (await ctx.newPage());
  await page.goto(`http://localhost:5173/participant/events/${EVENT_ID}/questions`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);

  const cards = page.locator('[class*="questionCard"]');
  const n = await cards.count();
  console.log('question cards:', n);
  for (let i = 0; i < n; i++) {
    const card = cards.nth(i);
    const qText = (await card.locator('[class*="questionText"]').innerText()).trim();
    const required = (await card.getByText('必須').count()) > 0;
    const radios = await card.locator('input[type="radio"]').count();
    const checks = await card.locator('input[type="checkbox"]').count();
    const texts = await card.locator('input[type="text"]').count();
    const areas = await card.locator('textarea').count();
    console.log(`Q${i + 1} required=${required} radios=${radios} checks=${checks} texts=${texts} areas=${areas} :: ${qText}`);
  }

  // run the standard answering logic but don't submit; then dump state
  try {
    const cards2 = page.locator('[class*="questionCard"]');
    for (let i = 0; i < n; i++) {
      const card = cards2.nth(i);
      await card.scrollIntoViewIfNeeded();
      const qText = (await card.locator('[class*="questionText"]').innerText()).trim();
      const plan = { text: '読書と映画鑑賞が好きです' };
      const radios = card.locator('input[type="radio"]');
      const checks = card.locator('input[type="checkbox"]');
      const textInput = card.locator('input[type="text"]');
      const textArea = card.locator('textarea');
      if (await radios.count()) {
        await radios.first().click({ timeout: 5000 }).catch(async (e) => {
          console.log(`Q${i + 1} radio input click failed: ${e.message.split('\n')[0]}`);
          await card.locator('[class*="optionLabel"]').first().click();
          console.log(`Q${i + 1} clicked optionLabel instead`);
        });
      } else if (await checks.count()) {
        await checks.first().click({ timeout: 5000 }).catch(async (e) => {
          console.log(`Q${i + 1} checkbox input click failed: ${e.message.split('\n')[0]}`);
          await card.locator('[class*="optionLabel"]').first().click();
          console.log(`Q${i + 1} clicked optionLabel instead`);
        });
      } else if (await textArea.count()) {
        await textArea.first().fill(plan.text);
      } else if (await textInput.count()) {
        await textInput.first().fill(plan.text);
      } else {
        console.log(`Q${i + 1} NO INPUT FOUND`);
      }
    }
  } catch (e) {
    console.log('answering failed:', e.message.split('\n')[0]);
  }

  await page.waitForTimeout(1000);
  const progress = await page.locator('[class*="progressText"]').innerText().catch(() => 'n/a');
  console.log('progress:', progress);
  const btnDisabled = await page.getByRole('button', { name: '回答を送信する' }).isDisabled();
  console.log('submit disabled:', btnDisabled);
  const checkedCount = await page.locator('input:checked').count();
  console.log('checked inputs:', checkedCount);
  await ctx.close();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
