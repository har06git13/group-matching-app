// Subtitle cues aligned to the recorded narration (dmeo-video-audio.wav).
// start/end come from silence analysis of the actual audio (37 speech blocks).
// label: screen-type badge shown at the left of the bottom band.
// text: 1-2 lines, based on the script but matched to what is actually said.
// {MYGROUP} is replaced with the group name testいちねんせい actually landed in.

const ADMIN = '管理者画面';
const PART = '参加者画面';

const CUES = [
  { id: 'B01', start: 1.5, end: 6.94, label: null, text: 'イベント向け組み分け支援サービス\n「もうじゅうがりAIこうよ」のデモを始めます' },
  { id: 'B02', start: 7.65, end: 15.53, label: null, text: '今回は大学サークルの新歓で、20人を分けます\n話しやすい出会い方を、AIと一緒に考えます' },
  { id: 'B03', start: 16.3, end: 19.28, label: ADMIN, text: 'ログインすると、まずホーム画面が表示されます' },
  { id: 'B04', start: 19.93, end: 23.65, label: ADMIN, text: '今回は「testAdmin」というアカウント名でログインしています' },
  { id: 'B05', start: 24.62, end: 29.5, label: ADMIN, text: '管理者画面には、管理している団体の一覧が表示されます' },
  { id: 'B06', start: 30.32, end: 34.42, label: ADMIN, text: '「団体を登録する」から、新しい団体を登録できます' },
  { id: 'B07', start: 36.78, end: 40.21, label: ADMIN, text: 'こちらが、いま登録した団体の詳細画面です' },
  { id: 'B08', start: 41.05, end: 44.6, label: ADMIN, text: '「イベントを作成」ボタンから、イベントを作成します' },
  { id: 'B09', start: 45.26, end: 50.17, label: ADMIN, text: 'イベント名と目的、補足説明を入力して、確定' },
  { id: 'B10', start: 51.25, end: 55.43, label: ADMIN, text: 'イベントを作成すると、イベントIDが自動で発行されます' },
  { id: 'B11', start: 56.69, end: 58.48, label: ADMIN, text: '次に、AIセットアップです' },
  { id: 'B12', start: 59.35, end: 66.13, label: ADMIN, text: '参加者層や、避けたい状態、重視したいことを入力します' },
  { id: 'B13', start: 67.03, end: 72.28, label: ADMIN, text: '「なんとなく良い感じに分けたい」という曖昧な希望も\n自由入力でAIに伝えられます' },
  { id: 'B14', start: 74.13, end: 80.85, label: ADMIN, text: 'AIに提案してもらうと、参加者への質問項目と\nグループ分けの基準が自動で作られます' },
  { id: 'B15', start: 82.16, end: 84.75, label: ADMIN, text: '提案の内容は、自由に編集できます' },
  { id: 'B16', start: 85.87, end: 89.85, label: ADMIN, text: '内容を確認し、問題がなければ管理者が承認します' },
  { id: 'B17', start: 90.76, end: 92.75, label: ADMIN, text: 'AIは、あくまで提案者です' },
  { id: 'B18', start: 94.82, end: 97.88, label: ADMIN, text: '承認が済んだら、回答募集を開始します' },
  { id: 'B19', start: 98.49, end: 105.28, label: ADMIN, text: 'イベントIDをコピーし、参加者に共有します' },
  { id: 'B20', start: 107.25, end: 111.73, label: PART, text: 'ユーザーが変わって、こちらは参加者側のログイン後画面です' },
  { id: 'B21', start: 112.59, end: 115.85, label: PART, text: '「testいちねんせい」という名前でログインしています' },
  { id: 'B22', start: 116.61, end: 121.81, label: PART, text: '管理者から受け取ったイベントIDを入力するだけで参加できます' },
  { id: 'B23', start: 123.13, end: 126.81, label: PART, text: '参加中のイベントリストから、質問に回答できます' },
  { id: 'B24', start: 127.69, end: 132.03, label: PART, text: '先ほど管理者が作成、公開した質問項目に回答します' },
  { id: 'B25', start: 132.8, end: 134.29, label: PART, text: '回答ができたら送信します' },
  { id: 'B26', start: 135.0, end: 137.65, label: PART, text: 'これで参加者側の操作は終了です' },
  { id: 'B27', start: 139.8, end: 146.34, label: ADMIN, text: '画面が変わって、管理者画面です\n今回はデモなので、19人分のダミーデータを追加します' },
  { id: 'B28', start: 148.43, end: 152.05, label: ADMIN, text: '参加者の回答が集まったら、グループ案を生成します' },
  { id: 'B29', start: 153.0, end: 159.48, label: ADMIN, text: 'AIが回答と基準をもとに、グループ構成と理由、\n会話のきっかけまで考えてくれます' },
  // B30 (161.18-167.26「グループEに振り分けられました」) は実際の生成結果
  // (グループA) と食い違うため、音声カット (160.3-168.3 の8秒) と共に削除。
  // 以降のブロックは -8.0 秒シフト済み。
  { id: 'B31', start: 161.31, end: 166.15, label: ADMIN, text: '構成の理由や注意点を確認し、問題がなければ管理者が確定します' },
  { id: 'B32', start: 167.4, end: 171.06, label: ADMIN, text: '最後に公開して、はじめて参加者に結果が届きます' },
  { id: 'B33', start: 173.08, end: 175.16, label: PART, text: '画面が変わって、参加者画面です' },
  { id: 'B34', start: 176.07, end: 180.21, label: PART, text: '参加中のイベントリストから、グループ分けの結果を確認できます' },
  { id: 'B35', start: 181.56, end: 190.88, label: PART, text: '自分のグループと、メンバーとの共通点、会話のきっかけが表示され\n参加者同士の交流をサポートします' },
  { id: 'B36', start: 192.59, end: 199.51, label: null, text: '団体登録からグループ公開まで、\n一通りの流れを簡単に行うことができました' },
  { id: 'B37', start: 200.79, end: 202.36, label: null, text: '以上でデモを終了します' },
];

module.exports = { CUES, ADMIN, PART };
