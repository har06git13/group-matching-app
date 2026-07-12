// Reusable app operations shared by rehearsal and filming scripts.
// Every function takes a Playwright page. `o` controls pacing:
//   o.delay  : per-keystroke delay ms (filming: 50-70, rehearsal: 3)
//   o.pause  : ms to linger after meaningful UI states (filming: 1500-2500, rehearsal: 200)
//   o.human  : true = smooth cursor movement + visible clicks (filming)
const { sleep, humanClick, slowScroll } = require('./lib');

const AI_SETUP_TIMEOUT = 240_000; // proposal generation, observed ~20s
const AI_GROUPS_TIMEOUT = 420_000; // group generation incl. answer analysis

const DEFAULTS = { delay: 55, pause: 1800, human: true };

async function click(page, locator, o) {
  if (o.human) {
    await humanClick(page, locator);
  } else {
    await locator.click();
  }
}

async function fill(page, locator, text, o) {
  await click(page, locator, o);
  await locator.pressSequentially(text, { delay: o.delay });
}

// --- admin flows -----------------------------------------------------------

async function adminGoToAdminTop(page, o = DEFAULTS) {
  await page.goto('http://localhost:5173/home', { waitUntil: 'networkidle' });
  await sleep(o.pause);
  await click(page, page.getByRole('link', { name: '管理者画面へ' }), o);
  await page.waitForURL('**/admin', { timeout: 30_000 });
  await page.waitForLoadState('networkidle');
  await sleep(o.pause);
}

async function adminRegisterOrg(page, name, o = DEFAULTS) {
  // from /admin (top-right button)
  await click(page, page.getByRole('link', { name: '団体を登録する' }).first(), o);
  await page.waitForURL('**/organizations/new', { timeout: 30_000 });
  await sleep(o.pause);
  await fill(page, page.getByLabel(/団体名/), name, o);
  await sleep(Math.min(o.pause, 800));
  await click(page, page.getByRole('button', { name: '団体を登録する' }), o);
  await page.waitForURL('**/admin/organizations/**', { timeout: 30_000 });
  await page.waitForLoadState('networkidle');
  await sleep(o.pause);
  return page.url();
}

async function adminOpenOrgDetail(page, orgName, o = DEFAULTS) {
  await page.goto('http://localhost:5173/admin', { waitUntil: 'networkidle' });
  await sleep(o.pause);
  await click(
    page,
    page.locator('[class*="orgCard"]', { hasText: orgName }).getByRole('link', { name: '詳細を見る' }),
    o,
  );
  await page.waitForURL('**/admin/organizations/**', { timeout: 30_000 });
  await page.waitForLoadState('networkidle');
  await sleep(o.pause);
}

async function adminCreateEvent(page, { title, purpose, description }, o = DEFAULTS) {
  // from organization detail page
  await click(page, page.getByRole('link', { name: '+ イベントを作成' }), o);
  await page.waitForURL('**/events/new', { timeout: 30_000 });
  await sleep(o.pause);
  await fill(page, page.locator('#title'), title, o);
  await fill(page, page.locator('#purpose'), purpose, o);
  if (description) await fill(page, page.locator('#description'), description, o);
  await sleep(Math.min(o.pause, 800));
  await click(page, page.getByRole('button', { name: 'イベントを作成する' }), o);
  await page.waitForURL(/\/admin\/events\/[^/]+$/, { timeout: 30_000 });
  await page.waitForLoadState('networkidle');
  await sleep(o.pause);
  const eventId = page.url().split('/').pop();
  return eventId;
}

async function adminRunAiSetup(page, { participants, avoidances, priorities, freeText }, o = DEFAULTS) {
  // from event detail page -> nav card
  await click(page, page.getByRole('link', { name: 'AIセットアップ' }), o);
  await page.waitForURL('**/setup', { timeout: 30_000 });
  await page.waitForLoadState('networkidle');
  await sleep(o.pause);
  await fill(page, page.locator('#participants'), participants, o);
  await fill(page, page.locator('#avoidances'), avoidances, o);
  await fill(page, page.locator('#priorities'), priorities, o);
  if (freeText) await fill(page, page.locator('#freeText'), freeText, o);
  await sleep(Math.min(o.pause, 1000));
  const t0 = Date.now();
  await click(page, page.getByRole('button', { name: 'AIに質問・基準を提案してもらう' }), o);
  await page.getByRole('button', { name: 'この内容で承認する' }).waitFor({ timeout: AI_SETUP_TIMEOUT });
  const elapsed = (Date.now() - t0) / 1000;
  await sleep(o.pause);
  return elapsed;
}

async function readProposal(page) {
  // On Step2. Returns visible text of the proposal card for logging.
  return page.evaluate(() => document.body.innerText);
}

async function adminEditFirstCriterion(page, appendText, o = DEFAULTS) {
  await click(page, page.getByRole('button', { name: '内容を編集する' }), o);
  await page.getByText('質問・基準の編集').waitFor({ timeout: 15_000 });
  await sleep(o.pause);
  // First criterion's 説明 textarea inside the criteria section
  const section = page.locator('[class*="editSection"]', { hasText: 'グループ分け基準' });
  const desc = section.locator('textarea').first();
  await desc.scrollIntoViewIfNeeded();
  await sleep(300);
  await click(page, desc, o);
  await desc.press('End');
  await desc.pressSequentially(appendText, { delay: o.delay });
  await sleep(Math.min(o.pause, 800));
  await click(page, page.getByRole('button', { name: '保存して確認へ戻る' }), o);
  await page.getByRole('button', { name: 'この内容で承認する' }).waitFor({ timeout: 30_000 });
  await sleep(o.pause);
}

async function adminApprove(page, o = DEFAULTS) {
  await click(page, page.getByRole('button', { name: 'この内容で承認する' }), o);
  await page.getByText('承認が完了しました').waitFor({ timeout: 60_000 });
  await sleep(o.pause);
}

async function adminStartCollecting(page, o = DEFAULTS) {
  await click(page, page.getByRole('button', { name: '回答募集を開始する' }), o);
  await page.waitForURL(/\/admin\/events\/[^/]+$/, { timeout: 60_000 });
  await page.getByText('回答受付中').first().waitFor({ timeout: 30_000 });
  await sleep(o.pause);
}

async function adminCopyEventId(page, o = DEFAULTS) {
  await click(page, page.getByRole('button', { name: 'コピー' }), o);
  await page.getByText('コピーしました').waitFor({ timeout: 10_000 });
  await sleep(o.pause);
}

async function adminSeedDemo(page, count, o = DEFAULTS) {
  const input = page.locator('[class*="demoNumberInput"]');
  await input.scrollIntoViewIfNeeded();
  await sleep(500);
  await input.click({ clickCount: 3 });
  await input.pressSequentially(String(count), { delay: o.delay });
  await sleep(Math.min(o.pause, 800));
  await click(page, page.getByRole('button', { name: 'シード実行' }), o);
  await page.getByText('生成されたユーザー').waitFor({ timeout: 180_000 });
  await sleep(o.pause);
}

async function adminOpenParticipants(page, o = DEFAULTS) {
  await click(page, page.getByRole('link', { name: '参加者管理' }), o);
  await page.waitForURL('**/participants', { timeout: 30_000 });
  await page.locator('table tbody tr').first().waitFor({ timeout: 30_000 });
  await sleep(o.pause);
  const rows = await page.locator('table tbody tr').count();
  return rows;
}

async function adminGenerateGroups(page, eventId, o = DEFAULTS) {
  await page.goto(`http://localhost:5173/admin/events/${eventId}/groups`, { waitUntil: 'networkidle' });
  await sleep(o.pause);
  const t0 = Date.now();
  await click(page, page.getByRole('button', { name: /グループ案を(再)?生成する/ }), o);
  await page.getByRole('button', { name: 'このグループ案を確定する' }).waitFor({ timeout: AI_GROUPS_TIMEOUT });
  const elapsed = (Date.now() - t0) / 1000;
  await sleep(o.pause);
  return elapsed;
}

async function adminConfirmGroup(page, o = DEFAULTS) {
  await click(page, page.getByRole('button', { name: 'このグループ案を確定する' }), o);
  await page.getByRole('button', { name: '参加者に結果を公開する' }).waitFor({ timeout: 60_000 });
  await sleep(o.pause);
}

async function adminPublish(page, o = DEFAULTS) {
  await click(page, page.getByRole('button', { name: '参加者に結果を公開する' }), o);
  await page.getByText('公開中').first().waitFor({ timeout: 60_000 });
  await sleep(o.pause);
}

// --- participant flows -----------------------------------------------------

async function participantJoin(page, eventId, o = DEFAULTS) {
  await page.goto('http://localhost:5173/home', { waitUntil: 'networkidle' });
  await sleep(o.pause);
  await fill(page, page.locator('#eventId'), eventId, o);
  await sleep(Math.min(o.pause, 600));
  await click(page, page.getByRole('button', { name: '参加する', exact: true }), o);
  await page
    .locator(`a[href*="${eventId}"]`, { hasText: /質問に回答する|回答を確認・変更する/ })
    .waitFor({ timeout: 30_000 });
  await sleep(o.pause);
}

// Heuristic answers for AI-generated questions.
function pickAnswerFor(text) {
  if (/学部|学年|所属/.test(text)) return { text: '文学部1年', prefer: ['1年', '文学'] };
  if (/テーマ|話してみたい|話題/.test(text))
    return { text: '最近見た映画や好きな本の話をしたいです', prefer: ['映画', '読書', 'どちらでも'] };
  if (/趣味|興味|好き|休日/.test(text))
    return { text: '読書や映画鑑賞が好きです。休日は静かなカフェで過ごすことが多いです', prefer: ['読書', '映画', 'アート', '音楽', 'インドア'] };
  if (/役割|話す際|会話/.test(text))
    return { text: '聞き役に回ることが多いです', prefer: ['聞く', '聞き役', 'じっくり', 'どちらでも'] };
  return { text: '読書と映画鑑賞が好きです。落ち着いて話せる場が好きです', prefer: [] };
}

async function isCardAnswered(card) {
  return card.evaluate((el) => {
    if (el.querySelector('input:checked')) return true;
    const fields = el.querySelectorAll('input[type="text"], textarea');
    for (const f of fields) if (f.value && f.value.trim()) return true;
    return false;
  });
}

async function answerOneCard(page, card, o) {
  const qText = (await card.locator('[class*="questionText"]').innerText()).trim();
  const plan = pickAnswerFor(qText);
  const optionLabels = card.locator('[class*="optionLabel"]');
  const radios = card.locator('input[type="radio"]');
  const checks = card.locator('input[type="checkbox"]');
  const textInput = card.locator('input[type="text"]');
  const textArea = card.locator('textarea');
  let answer = null;
  if (await radios.count()) {
    const labels = await card.locator('[class*="optionText"]').allInnerTexts();
    let idx = labels.findIndex((l) => (plan.prefer || []).some((p) => l.includes(p)));
    if (idx < 0) idx = 0;
    await click(page, optionLabels.nth(idx), o);
    answer = { q: qText, a: labels[idx], type: 'single' };
  } else if (await checks.count()) {
    const labels = await card.locator('[class*="optionText"]').allInnerTexts();
    const idxs = [];
    labels.forEach((l, j) => {
      if ((plan.prefer || []).some((p) => l.includes(p))) idxs.push(j);
    });
    if (idxs.length === 0) {
      idxs.push(0);
      if (labels.length > 1) idxs.push(1);
    }
    for (const j of idxs.slice(0, 2)) {
      await click(page, optionLabels.nth(j), o);
      await sleep(Math.min(o.pause / 3, 500));
    }
    answer = { q: qText, a: idxs.slice(0, 2).map((j) => labels[j]).join('、'), type: 'multi' };
  } else if (await textArea.count()) {
    await fill(page, textArea.first(), plan.text, o);
    answer = { q: qText, a: plan.text, type: 'textarea' };
  } else if (await textInput.count()) {
    await fill(page, textInput.first(), plan.text, o);
    answer = { q: qText, a: plan.text, type: 'text' };
  }
  return answer;
}

async function participantAnswerQuestions(page, eventId, o = DEFAULTS) {
  const link = eventId
    ? page.locator(`a[href*="${eventId}"]`, { hasText: '質問に回答する' })
    : page.getByRole('link', { name: '質問に回答する' });
  await click(page, link, o);
  await page.waitForURL('**/questions', { timeout: 30_000 });
  // networkidle is unreliable here: Firebase auth restores first, the
  // questions fetch happens afterwards. Wait for the cards themselves.
  await page.locator('[class*="questionCard"]').first().waitFor({ timeout: 30_000 });
  await sleep(o.pause);
  const cards = page.locator('[class*="questionCard"]');
  const n = await cards.count();
  if (n === 0) throw new Error('no question cards rendered');
  const answered = [];
  for (let i = 0; i < n; i++) {
    const card = cards.nth(i);
    await card.scrollIntoViewIfNeeded();
    await sleep(300);
    const a = await answerOneCard(page, card, o);
    if (a) answered.push(a);
    await sleep(Math.min(o.pause / 2, 800));
  }
  // Verification pass: make sure every card actually registered an answer.
  for (let round = 0; round < 3; round++) {
    let allDone = true;
    for (let i = 0; i < n; i++) {
      const card = cards.nth(i);
      if (!(await isCardAnswered(card))) {
        allDone = false;
        await card.scrollIntoViewIfNeeded();
        await sleep(300);
        await answerOneCard(page, card, { ...o, delay: Math.min(o.delay, 20) });
      }
    }
    if (allDone) break;
    await sleep(500);
  }
  const submit = page.getByRole('button', { name: '回答を送信する' });
  await submit.scrollIntoViewIfNeeded();
  // wait until enabled (state settles after last answer)
  for (let i = 0; i < 40; i++) {
    if (await submit.isEnabled()) break;
    await sleep(250);
  }
  if (!(await submit.isEnabled())) {
    const progress = await page.locator('[class*="progressText"]').innerText().catch(() => 'n/a');
    throw new Error(`submit still disabled, progress=${progress}`);
  }
  await sleep(Math.min(o.pause, 800));
  await click(page, submit, o);
  await page.getByText('回答を送信しました').waitFor({ timeout: 30_000 });
  await sleep(o.pause);
  return answered;
}

async function participantViewResult(page, eventId, o = DEFAULTS) {
  await page.goto('http://localhost:5173/home', { waitUntil: 'networkidle' });
  await sleep(o.pause);
  const link = eventId
    ? page.locator(`a[href*="${eventId}"]`, { hasText: 'グループ結果を確認する' })
    : page.getByRole('link', { name: 'グループ結果を確認する' });
  await click(page, link, o);
  await page.waitForURL('**/result', { timeout: 30_000 });
  await page.waitForLoadState('networkidle');
  await sleep(o.pause);
  return page.evaluate(() => document.body.innerText);
}

module.exports = {
  DEFAULTS,
  click,
  fill,
  slowScroll,
  adminGoToAdminTop,
  adminRegisterOrg,
  adminOpenOrgDetail,
  adminCreateEvent,
  adminRunAiSetup,
  readProposal,
  adminEditFirstCriterion,
  adminApprove,
  adminStartCollecting,
  adminCopyEventId,
  adminSeedDemo,
  adminOpenParticipants,
  adminGenerateGroups,
  adminConfirmGroup,
  adminPublish,
  participantJoin,
  participantAnswerQuestions,
  participantViewResult,
};
