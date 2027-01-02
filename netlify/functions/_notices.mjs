// 물음의 신고에 관한 편지. 쓴 사람, 신고한 사람, 운영자에게 간다.
//
// ★편지에 물음 글을 넣지 않는다. 남의 메일함에 들어간 것은 지워 줄 수 없다.
// ★신고한 사람이 누구인지, 몇 명인지, 몇 시였는지 쓴 사람에게 가는 편지에 넣지 않는다.
//   "가렸다"는 편지를 신고 즉시 보내지 않고 한 시간마다 도는 장치에 맡기는 것도 같은 까닭이다.
//   편지가 온 분이 곧 신고한 분이 되면 회원이 적은 지금은 누구인지 짐작할 수 있다.
// 문구는 앨리가 다듬고 운영자가 승인했다(01-02, 앨리의 「물음 문구, 전과 후」). 되돌릴 때의 사과는 운영자가 넣기로 했다.
// ★저작권은 말이 따로다. 신고서가 와서 가리는 것이지 너머가 어긋났다고 판정한 것이 아니다 [캐서린].
//   신고서 없이 운영자가 저작권으로 정했으면 너머가 정한 것이라 다른 까닭과 같은 말을 쓴다. 둘은 papers_at으로 가른다.

import { Resend } from 'resend';
import { REASONS, reasonForWriter } from './_asking.mjs';

const FROM = 'Nuh-Muh <desk@nuh-muh.com>';
const TRIES = 5;
const DAY = 86400000;

export const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// 날짜는 한국 날로 적는다. 서버는 세계 표준시라 그대로 쓰면 밤 아홉 시 전후로 하루가 어긋난다.
export const day = (t, plus = 0) => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric' })
  .format(new Date(new Date(t).getTime() + plus * DAY));

// 색은 global.css의 복제본이다(--ink, --mark, --paper-letter, --paper, --edge). 메일은 CSS 변수를 못 쓴다.
const serif = "'Noto Serif KR', 'Nanum Myeongjo', 'AppleMyungjo', 'Batang', serif";
function card(lines) {
  return '<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>'
    + '<body style="margin:0;padding:0;background:#ece4cf;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ece4cf;padding:32px 16px;"><tr><td align="center">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#f4eedd;border:1px solid #b8ab86;"><tr><td style="padding:44px 32px;">'
    + lines.map((l) => '<p style="margin:0 0 20px;font-family:' + serif + ';font-size:16px;line-height:1.85;color:#1c2340;word-break:keep-all;">' + esc(l) + '</p>').join('')
    + '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 0;"><tr><td style="width:44px;border-top:2px solid #8b3a2e;font-size:0;line-height:0;">&nbsp;</td></tr></table>'
    + '<div style="height:24px;">&nbsp;</div><img src="https://nuh-muh.com/images/emblem.png" width="56" alt="너머 드림." style="display:block;border:0;">'
    + '</td></tr></table></td></tr></table></body></html>';
}

// 편지 한 통. 보냈으면 true. 실패는 mail_failures에 적는다(다른 편지들과 같은 자리).
// key는 같은 편지가 두 번 가지 않게 하는 이름표다. 두 곳이 동시에 보내도 Resend가 하나만 보낸다.
export async function post(supabase, { to, subject, lines, key }) {
  let why;
  try {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const { error } = await resend.emails.send({ from: FROM, to, subject, html: card(lines), text: lines.join('\n\n') + '\n\n너머 드림.' },
      key ? { idempotencyKey: key } : undefined);
    if (!error) return true;
    why = error.message || 'send error';
  } catch (e) { why = e.message; }
  try { await supabase.from('mail_failures').insert({ email: to, kind: 'question', error: why }); } catch (e) { console.log('mail_failures:', e.message); }
  return false;
}

const titleOf = (q) => { const w = q && (q.works || (q.articles && (q.articles.works || q.articles))); return w ? w.title : ''; };
const place = (c) => { const t = titleOf(c.questions) || c.was; return t ? '「' + t + '」에 던지신 물음' : '던지신 물음'; };

// ★법 때문에 바로 지운 것은 물음이 없어진 뒤에 편지를 쓴다. 그래서 지울 때 작품 이름과 던진 날을 까닭글 앞에 잠깐 붙여 두었다가,
//   편지가 가면 뗀다. 어느 글인지는 꼭 알려야 하고(약관 8번), 편지가 늦어져 다시 보낼 때도 알아야 한다.
export async function keepTitle(supabase, q) {
  for (const c of q.question_cases) if (c.ruling === 'against' && !c.ended_at) {
    const { error } = await supabase.from('question_cases').update({ ruling_note: '「' + titleOf(q) + '」 ' + q.created_at + '\n' + c.ruling_note }).eq('id', c.id).eq('ended_how', 'erased').is('ruling_told_at', null);
    if (error) console.log('title:', error.message);   // 이름만 빠지고 편지는 간다
  }
}
const split = (c) => {
  const m = c.ended_how === 'erased' && !c.questions && /^「(.*)」 (\S+)\n([^]*)$/.exec(c.ruling_note || '');
  return m ? { ...c, was: m[1], asked: m[2], ruling_note: m[3] } : c;
};
const FIND = ' 어느 물음인지는 방의 가방에서 보실 수 있습니다.';   // 편지에 물음을 옮겨 적지 않으므로 볼 자리를 말해 준다
const SAY = '하실 말씀이 있으면 desk@nuh-muh.com으로 보내 주십시오.';

// 저작권을 되돌린 까닭. 신고서가 안 온 것과 살펴보고 괜찮다고 본 것은 다르다. 섞으면 너머가 권리 다툼을 판정한 말이 된다 [캐서린, 01-02].
// 7일 전이거나 운영자가 스스로 가린 것이거나 쓴 사람이 이의를 낸 것이면 기다리다 되돌린 것이 아니다.
const noPapers = (c) => c.reason === 'copyright' && c.ended_how === 'restored' && c.source !== 'operator' && !c.papers_at && !c.objected_at
  && Date.parse(c.ended_at) - Date.parse(c.hidden_at || c.opened_at) >= 7 * DAY;
// 쓴 사람이 정당하게 썼다는 자료를 보내와 되돌린 때. 자료를 받았다는 사실만 적는다. 판정한 말이 아니다 [앨리, 캐서린 확인 01-02].
const answered = (c) => c.reason === 'copyright' && c.ended_how === 'restored' && !!c.papers_at && !!c.objected_at;
// 신고한 사람이 신고를 거둬서 되돌린 때. 되돌린 까닭을 적을 칸이 표에 따로 없어 까닭글 자리에 적는다. 되돌린 것의 까닭글은 쓴 사람에게 보이지 않는다.
export const DROPPED = '신고한 분이 신고를 거둠';
const dropped = (c) => c.reason === 'copyright' && c.ended_how === 'restored' && c.ruling_note === DROPPED;
const DROPPED_SAY = '신고한 분이 신고를 거두어 되돌렸습니다.';

// ── 저작권 신고에 쓴 사람이 정당하게 썼다는 자료를 보내왔을 때의 날짜 ──
// 법의 차례(저작권법 제103조 제3항, 시행령 제43조, 약관 7번 저작권 4) [캐서린, 01-02]:
//   받은 날부터 3일 안에 신고한 사람에게 되돌릴 날을 알리고, 7일에서 14일 사이에 되돌린다. 그 전에 소송을 냈다고 알려 오면 되돌리지 않는다.
// ★표에 새 칸을 만들면 운영자가 SQL을 또 실행해야 해서, 정한 뒤에는 쓰이지 않는 칸 둘을 이어 쓴다. "이의가 왔다"를 적을 때 둘 다 비운다.
//   warned_at = 신고한 사람에게 되돌릴 날을 알린 때(SUED면 소송을 냈다고 알려 온 것), alerted_at = 되돌릴 날이 왔다고 운영자에게 알린 때.
export const SUED = new Date(0).toISOString();
export const disputed = (c) => c.reason === 'copyright' && c.ruling === 'against' && !c.ended_at && !!c.papers_at && !!c.objected_at;
export const sued = (c) => !!c.warned_at && Date.parse(c.warned_at) === 0;
// 되돌릴 날. 7일째가 기본이다. 늦게 알렸으면 신고한 사람이 답할 나흘을 남긴다(제때 알렸을 때 남는 날과 같다). ★14일이 나흘보다 먼저다 [캐서린 확인, 01-02].
export const backOn = (c) => { const from = Date.parse(c.objected_at), told = c.warned_at && !sued(c) ? Date.parse(c.warned_at) : Date.now();
  return new Date(Math.min(from + 14 * DAY, Math.max(from + 7 * DAY, told + 4 * DAY))); };
// 한국 날로 견준다. 시각까지 견주면 그날 아침에는 아직 안 된다고 한다.
export const ymd = (t) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date(t));
export const reached = (t) => ymd(Date.now()) >= ymd(t);

function hiddenLetter(c) {
  const lines = [place(c) + ' 하나를 잠시 가렸습니다.' + FIND, (c.source === 'operator' ? '가린' : '신고한') + ' 까닭은 "' + reasonForWriter(c.reason) + '"입니다.',
    '아직 잘못이 있다고 정한 것이 아닙니다. 운영자가 살펴볼 때까지 다른 회원에게만 보이지 않습니다.'];
  if (c.reason === 'person') lines.push(day(c.hidden_at, 30) + '까지 정하지 못하면 되돌립니다.');
  return { subject: '물음 하나를 잠시 가렸습니다', lines: lines.concat(SAY) };
}
function againstLetter(c) {
  const gone = c.ended_how === 'erased';
  const copy = c.reason === 'copyright' && !gone, filed = copy && c.papers_at;
  const lines = [(gone && c.asked ? day(c.asked) + '에 ' : '') + place(c) + (gone ? ' 하나를 지웠습니다.' : filed ? ' 하나에 저작권 신고서와 자료가 들어와 가려 두었습니다.' + FIND + ' 신고서는 따로 보내 드립니다.' : ' 하나가 이용약관에 어긋난다고 보아 가렸습니다.' + FIND),
    (filed ? '신고한 ' : '') + '까닭은 "' + reasonForWriter(c.reason) + '"입니다.', c.ruling_note];
  if (gone) lines.push('법이 바로 지우라고 한 것이라 먼저 지우고 알려 드립니다.', SAY);
  else if (copy) lines.push('정당하게 쓰신 것이면, 이 편지를 받으신 날부터 30일 안에 정당하게 썼다는 자료를 desk@nuh-muh.com으로 보내, 다시 보이게 해 달라고 하실 수 있습니다.', '30일 안에 말씀이 없으면 지우지 않고 계속 가려 둡니다. 언제든 가방에서 거둔 뒤 버리실 수 있습니다.');
  else lines.push('잘못 가렸다고 보시면, 이 편지를 받으신 날부터 30일 안에 desk@nuh-muh.com으로 말씀해 주십시오. 다시 살펴보겠습니다.', '30일 안에 말씀이 없거나, 다시 살펴보아도 어긋난 것이 맞으면 지웁니다.');
  return { subject: gone ? '물음 하나를 지웠습니다' : '물음을 가린 까닭을 알려 드립니다', lines };
}
function backLetter(c) {
  return { subject: '가려 두었던 물음을 되돌렸습니다', lines: [place(c) + ' 하나를 되돌렸습니다. 이제 가려져 있지 않습니다.',
    c.ended_how === 'timeout' ? '가려 둘 수 있는 것은 30일까지인데, 그 안에 어긋났다고 정하지 못했습니다.'
      : (dropped(c) ? DROPPED_SAY + ' ' : noPapers(c) ? '7일 안에 신고서가 오지 않아 되돌렸습니다. 나중에 신고서와 자료가 오면 다시 가릴 수 있습니다. '
        : answered(c) ? '정당하게 쓰셨다는 자료를 받아 되돌렸습니다. ' : '운영자가 살펴보니 어긋난 것이 없었습니다. ') + '잠시 가려 두어 미안합니다.'] };
}
function resultLetter(r) {
  const c = r.result, where = place(r).replace('던지신', '던져진');
  const what = c.ended_how === 'timeout' ? '가려 둘 수 있는 30일 안에 어긋났다고 정하지 못해 되돌렸습니다.'
    // 처음부터 안 가려졌던 물음에 "되돌렸습니다"라고 하면 틀린 말이 된다.
    : c.ruling === 'kept' ? (dropped(c) ? DROPPED_SAY : noPapers(c) ? '7일 안에 신고서와 자료가 오지 않아 ' + (c.hidden_at ? '되돌렸습니다. 보내 주시면 그때 다시 가리겠습니다.' : '가리지 않았습니다. 보내 주시면 그때 가리겠습니다.')
      : answered(c) ? '쓴 분이 정당하게 썼다는 자료를 보내와 되돌렸습니다.' : '살펴보니 어긋난 것이 없어 가리지 않기로 했습니다.')
    // 신고서는 다른 사람이 낸 것일 수 있다. 저작권으로 신고하지 않은 사람에게 "받아"라고 하면 자기가 낸 줄 안다.
    : !r.ruled ? '살펴보고 가렸습니다.' : r.ruled.reason === 'copyright' && r.ruled.papers_at ? (r.reason === 'copyright' ? '신고서와 자료를 받아 가렸습니다.' : '살펴보고 가렸습니다.')
    : '살펴보고, 이용약관에 어긋난다고 보아 가렸습니다.';
  return { subject: '신고하신 물음이 어떻게 되었는지 알려 드립니다', lines: ['알려 주셔서 고맙습니다.', where + '을 신고하셨습니다.', what,
    // ★저작권 신고서는 법에 따라 쓴 사람에게 전해진다. 그때 이 말을 하면 거짓이 된다.
    ...(r.reason === 'copyright' ? [] : ['누가 신고했는지는 쓴 분께 말하지 않습니다.'])] };
}
// 운영자가 멈춘 회원에게.
export function stopLetter(until, note) {
  return { subject: '새 글과 물음을 잠시 올리실 수 없습니다', lines: [(until ? day(until) + '까지' : '운영자가 다시 열어 드릴 때까지') + ' 새 글을 올리거나 물음을 던지실 수 없습니다.', '까닭은 이렇습니다.', note,
    '쓰던 글과 이미 있는 글은 그대로 있습니다. 이미 있는 글은 고치거나 버리실 수 있습니다.', SAY] };
}

// 편지 견본. 물음을 열기 전에 문구와 모양과 도착을 운영자가 자기 메일함에서 한 번에 본다.
// ★위의 편지를 그대로 불러 쓴다. 따로 적으면 견본은 맞는데 진짜 편지가 틀릴 수 있다.
// ★받는 곳은 부르는 쪽에서 정하지 못한다. 견본이 회원에게 가면 안 된다.
export async function sendSamples(supabase) {
  const now = new Date().toISOString(), questions = { works: { title: '작품 이름' } }, note = '(이 자리에 운영자가 적은 까닭이 들어갑니다.)';
  const c = (x) => ({ questions, hidden_at: now, ruling_note: note, ...x });
  const all = [hiddenLetter(c({ reason: 'person' })), againstLetter(c({ reason: 'offtopic' })), againstLetter(c({ reason: 'copyright', papers_at: now })), againstLetter(c({ reason: 'illegal', ended_how: 'erased', asked: now })),
    backLetter(c({ ended_how: 'restored' })), resultLetter({ questions, reason: 'abuse', ruled: { reason: 'abuse' }, result: { ruling: 'against' } }), stopLetter(new Date(Date.now() + 7 * DAY), note)];
  let sent = 0;
  for (const [i, l] of all.entries()) {
    if (await post(supabase, { to: process.env.ADMIN_EMAIL, subject: '[견본 ' + (i + 1) + '/' + all.length + '] ' + l.subject, lines: ['견본입니다. 회원에게는 가지 않았습니다. 아래부터가 회원이 받을 편지입니다.', ...l.lines] })) sent++;
  }
  return { sent, all: all.length };
}

const WHERE = 'questions(hidden_at, works!questions_work_id_fkey(title), articles!questions_article_id_fkey(title, works(title)), question_cases!question_cases_question_id_fkey(reason, ruling, ended_at, papers_at))';
const MEMBER = 'members!question_cases_member_id_fkey(email)';

// 밀린 편지를 보낸다. hourly면 "가렸다"는 편지와 운영자에게 가는 알림까지, 아니면 방금 정한 것만.
export async function sendDue(supabase, hourly) {
  const need = (r) => { if (r.error) throw new Error(r.error.message); return r.data || []; };
  // 먼저 한 번 보내 봤다고 적고 나서 보낸다. 거꾸로 하면 적다가 끊겼을 때 같은 편지가 한 시간마다 간다.
  const claim = async (table, row) => need(await supabase.from(table).update({ tries: row.tries + 1 }).eq('id', row.id).eq('tries', row.tries).select('id')).length > 0;
  const cases = () => supabase.from('question_cases').select('*, ' + MEMBER + ', ' + WHERE).lt('tries', TRIES).order('id');
  const now = () => new Date().toISOString();

  const writer = async (c, letter, column, name, more) => {
    if (!c.members || !(await claim('question_cases', c))) return false;
    const sent = await post(supabase, { to: c.members.email, ...letter, key: 'case-' + c.id + '-' + name });
    if (sent) need(await supabase.from('question_cases').update({ [column]: now(), ...more }).eq('id', c.id).select('id'));
    return sent;
  };
  if (hourly) for (const c of need(await cases().not('hidden_at', 'is', null).is('told_at', null).is('ruling', null).is('ended_at', null))) await writer(c, hiddenLetter(c), 'told_at', 'hidden');
  for (const row of need(await cases().eq('ruling', 'against').is('ruling_told_at', null))) {
    const c = split(row);
    // 한 시간이 되기 전에 정하면 "잠시 가렸다"는 편지 없이 이것이 첫 편지다. 가려진 줄 안 것이므로 told_at도 적는다.
    // 안 적으면 나중에 되돌려도 되돌렸다는 편지가 안 간다.
    await writer(c, againstLetter(c), 'ruling_told_at', 'against-' + (c.ended_how || 'open') + '-' + Date.parse(c.ruled_at), { ...(c === row ? null : { ruling_note: c.ruling_note }), told_at: c.told_at || now() });
  }
  // 되돌렸다는 말은 가렸다는 편지를 받은 사람에게만. 가려진 줄도 몰랐던 사람을 놀라게 하지 않는다.
  // ★까닭 둘로 가려진 물음은 하나가 풀려도 아직 가려져 있다. 정말 다시 보이게 된 뒤에 한 통만 보낸다.
  const back = new Map();
  for (const c of need(await cases().in('ended_how', ['restored', 'timeout']).is('ruling_told_at', null))) if (c.questions && !c.questions.hidden_at) back.set(c.question_id, [...(back.get(c.question_id) || []), c]);
  for (const group of back.values()) {
    const c = group.find((x) => x.told_at);
    if (!c) continue;
    // 편지의 까닭은 마지막에 풀린 것을 따른다. 그것이 물음을 다시 보이게 했다.
    // 함께 풀렸으면 자료나 신고를 거둔 일이 먼저고, 그다음이 운영자가 살펴본 다른 까닭이다. 신고서가 안 왔다는 말은 그것뿐일 때만 맞다.
    const weight = (x) => (answered(x) || dropped(x) ? 2 : x.reason === 'copyright' ? 0 : 1);
    const last = group.reduce((a, b) => { const d = Date.parse(b.ended_at) - Date.parse(a.ended_at); return d > 0 || (d === 0 && weight(b) > weight(a)) ? b : a; });
    if (!(await writer(c, backLetter(last), 'ruling_told_at', last.ended_how))) continue;
    const rest = group.filter((x) => x !== c).map((x) => x.id);
    if (rest.length) need(await supabase.from('question_cases').update({ ruling_told_at: now() }).in('id', rest).select('id'));
  }
  const reports = need(await supabase.from('question_reports').select('id, reason, tries, members!question_reports_reporter_id_fkey(email), question_cases!inner(reason, source, ruling, ended_how, ruled_at, ruling_note, opened_at, ended_at, hidden_at, papers_at, objected_at), ' + WHERE)
    .is('told_at', null).lt('tries', TRIES).not('reporter_id', 'is', null).order('id'));
  for (const r of reports) {
    const c = r.question_cases;
    if (!c.ruling && !['timeout', 'joined'].includes(c.ended_how)) continue;
    // 30일이 찼는데 다른 까닭으로 아직 가려져 있으면 되돌린 것이 아니다. 그 까닭이 정해질 때까지 기다렸다가 그 결과를 알린다.
    const others = r.questions.question_cases, hidden = r.questions.hidden_at, against = others.find((x) => x.ruling === 'against' && !x.ended_at);
    const waited = c.ended_how === 'timeout' && (hidden ? against : others.find((x) => x.ruling === 'kept' && Date.parse(x.ended_at) > Date.parse(c.ended_at)));
    if (c.ended_how === 'timeout' && hidden && !against) continue;
    r.result = waited ? { ruling: waited.ruling } : c;
    // 무엇으로 가렸는지. 신고한 까닭과 다를 수 있다.
    r.ruled = against;
    if (!r.members || !(await claim('question_reports', r))) continue;
    if (await post(supabase, { to: r.members.email, ...resultLetter(r), key: 'report-' + r.id + '-' + c.ended_how + '-' + Date.parse(c.ruled_at || 0) })) need(await supabase.from('question_reports').update({ told_at: now() }).eq('id', r.id).select('id'));
  }
  if (!hourly) return;

  // 운영자에게. 한 시간에 많아야 한 통으로 묶는다. 안 그러면 누가 몰아치는 날 메일함이 막힌다.
  const open = need(await supabase.from('question_cases').select('id, reason, hidden_at, papers_at, alerted_at, warned_at').is('ended_at', null).is('ruling', null).order('id'));
  const fresh = open.filter((c) => !c.alerted_at);
  const old = (c, days) => c.hidden_at && Date.now() - Date.parse(c.hidden_at) >= days * DAY;
  const soon = open.filter((c) => !c.warned_at && ((c.reason === 'person' && old(c, 25)) || (c.reason === 'copyright' && !c.papers_at && old(c, 7))));
  // 저작권을 되돌릴 날이 되었을 때. 14일을 넘기면 안 되는데 운영자가 그날을 기억하고 있기 어렵다.
  const due = need(await supabase.from('question_cases').select('id, reason, ruling, ended_at, papers_at, objected_at, warned_at').is('ended_at', null).eq('ruling', 'against').eq('reason', 'copyright').not('objected_at', 'is', null).is('alerted_at', null))
    .filter((c) => disputed(c) && !sued(c) && reached(backOn(c)));
  if (!fresh.length && !soon.length && !due.length) return;
  const first = fresh.some((c) => c.reason === 'minor');
  const lines = [];
  if (fresh.length) lines.push('새로 살펴볼 것이 ' + fresh.length + '개 있습니다.', ...[...new Set(fresh.map((c) => c.reason))].map((r) => REASONS[r] + ' ' + fresh.filter((c) => c.reason === r).length + '개'));
  for (const c of soon) lines.push(c.reason === 'person' ? REASONS.person + ' 하나는 ' + day(c.hidden_at, 30) + '에 저절로 되돌아갑니다. 그 전에 정해 주십시오.' : REASONS.copyright + ' 하나는 7일이 지났는데 신고서가 왔다고 적히지 않았습니다.');
  for (const c of due) lines.push(REASONS.copyright + ' 하나를 ' + day(c.objected_at, 14) + '까지 되돌려야 합니다. 신고한 사람이 소송을 냈다고 알려 왔으면 되돌리지 않습니다.');
  lines.push('발행소에서 볼 수 있습니다. nuh-muh.com/desk');
  if (await post(supabase, { to: process.env.ADMIN_EMAIL, subject: first ? '너머: 먼저 볼 신고가 있습니다' : soon.length || due.length ? '너머: 날이 가까운 신고가 있습니다' : '너머: 새 신고가 있습니다', lines })) {
    if (fresh.length) need(await supabase.from('question_cases').update({ alerted_at: now() }).in('id', fresh.map((c) => c.id)).select('id'));
    if (due.length) need(await supabase.from('question_cases').update({ alerted_at: now() }).in('id', due.map((c) => c.id)).select('id'));
    if (soon.length) need(await supabase.from('question_cases').update({ warned_at: now() }).in('id', soon.map((c) => c.id)).select('id'));
  }
}
