// Take 03 (participant): home -> join by event ID -> answer questions -> submit.
// Covers scene 7.
const { launchProfile, sleep } = require('./lib');
const F = require('./flows');
const { FILM, marker, saveVideo, readState } = require('./take-utils');

(async () => {
  const { eventId } = readState();
  if (!eventId) throw new Error('no eventId in take-state.json; run take-02 first');

  const m = marker('03-participant-join');
  const context = await launchProfile('participant', { record: true, recordingName: '03-participant-join', cursor: true });
  context.setDefaultTimeout(90_000);
  const page = context.pages()[0] || (await context.newPage());
  m.start();

  await page.goto('http://localhost:5173/home', { waitUntil: 'networkidle' });
  await page.locator('#eventId').waitFor({ timeout: 30_000 });
  m.mark('home-shown');
  await sleep(3000);

  await F.participantJoin(page, eventId, FILM);
  m.mark('joined-card-shown', { eventId });
  await sleep(2000);

  // answers should be readable: slightly slower typing
  const answers = await F.participantAnswerQuestions(page, eventId, { ...FILM, delay: 70 });
  m.mark('answers-submitted', { answers });
  await sleep(3500); // "回答を送信しました" screen

  m.save();
  await saveVideo(page, context, '03-participant-join');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
