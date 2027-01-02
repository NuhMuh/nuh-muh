// 발행소에서 운영자에게만 보이는 자리 — 신고된 물음을 보고 정한다("신고함"은 제이크가 지은 임시 이름이다).
//
// ★운영자가 아니면 없는 주소처럼 404로 답한다. "권한이 없다"고 하면 있다는 것을 알려 주는 셈이다.
// ★화면의 글자와 모양을 모두 여기서 만들어 보낸다. 발행소 페이지는 누구나 열어 볼 수 있는 정적 파일이라,
//   거기 적으면 운영자가 아닌 사람도 페이지의 속을 열어 이런 자리가 있다는 것을 안다.
// ★회원이 쓴 글자는 반드시 esc()를 거친다. 물음에 숨긴 코드가 운영자의 화면에서 돌면 운영자의 힘을 빼앗긴다.

import { createClient } from '@supabase/supabase-js';
import { getRolesByToken, hasRole } from './_roles.mjs';
import { REASONS } from './_asking.mjs';
import { isOpen, marked, bare, MARK, OLD_PRACTICE, addRehearser, clearPractice } from './_gate.mjs';
import { sendDue, sendSamples, keepTitle, stopLetter, post, esc, day, DROPPED, SUED, disputed, sued, backOn, reached, ymd } from './_notices.mjs';

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);
const DAY = 86400000;

const json = (obj) => new Response(JSON.stringify(obj), { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const idOf = (v) => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : null; };
const need = (r) => { if (r.error) throw new Error(r.error.message); return r.data; };
const ago = (t) => (Date.now() - Date.parse(t)) / DAY;

// 글자를 16px보다 작게 하면 아이폰이 칸을 누를 때 화면을 키운다. 버튼은 손가락 너비(44px)보다 낮지 않게.
const CSS = `<style>
#desk-more{font-family:'Noto Serif KR',serif;color:var(--ink);line-height:1.7;word-break:keep-all;overflow-wrap:anywhere}
#desk-more .m-card{border:1px solid var(--rule);border-radius:4px;padding:1rem;margin:0 0 .9rem;background:rgba(255,255,255,.35)}
#desk-more .m-card.m-first{border-color:var(--mark)}
#desk-more h2{font-size:1.25rem;font-weight:600;margin:1.6rem 0 .7rem}#desk-more h3{font-size:1rem;font-weight:600;margin:0 0 .5rem}
#desk-more p{margin:0 0 .5rem}#desk-more .m-q{font-size:1.15rem;margin:.2rem 0 .6rem}#desk-more .m-s{font-size:.88rem;color:var(--ink-soft)}#desk-more .m-r{color:var(--mark)}
#desk-more blockquote{margin:0 0 .6rem;padding-left:.8rem;border-left:2px solid var(--rule-strong);color:var(--ink-soft)}
#desk-more button{font:inherit;font-size:1rem;min-height:46px;width:100%;padding:.5rem .9rem;margin:.3rem 0;border:1px solid var(--rule-strong);border-radius:4px;background:none;color:var(--ink);cursor:pointer;text-align:center}
#desk-more button.m-main{background:var(--ink);color:var(--paper-letter);border-color:var(--ink)}#desk-more button.m-red{color:var(--mark);border-color:var(--mark)}
#desk-more button:disabled{opacity:.45;cursor:default}
#desk-more label{display:block;font-size:.92rem;margin:.5rem 0 .2rem}
#desk-more input:not([type=checkbox]),#desk-more select,#desk-more textarea{font:inherit;font-size:16px;width:100%;min-height:46px;padding:.5rem .7rem;border:1px solid var(--rule-strong);border-radius:4px;background:rgba(255,255,255,.5);color:var(--ink)}
#desk-more textarea{min-height:6rem}#desk-more [data-say]{color:var(--mark);min-height:1.4rem}
#desk-more details{margin:0 0 .9rem}#desk-more summary{min-height:44px;padding:.5rem 0;cursor:pointer}
</style>`;
const btn = (label, ask, kind = '') => '<button type="button" class="' + kind + '" data-ask="' + esc(JSON.stringify(ask)) + '">' + esc(label) + '</button>';
const page = (title, inner, back) => CSS + btn(back ? '목록으로' : '닫고 글쓰기로', back ? { action: 'list' } : { action: 'door', close: 1 }) + '<h2>' + esc(title) + '</h2><p data-say role="status"></p>' + inner;
const options = (list, now) => list.map(([v, t]) => '<option value="' + esc(v) + '"' + (v === now ? ' selected' : '') + '>' + esc(t) + '</option>').join('');

const FULL = 'id, body, quote, created_at, withdrawn_at, hidden_at, member_id, members!questions_member_id_fkey(nickname), works!questions_work_id_fkey(title, slug), '
  + 'articles!questions_article_id_fkey(title, slug, works(title)), question_cases(*), question_reports(reason, created_at, told_at, tries, reporter_id, members!question_reports_reporter_id_fkey(nickname))';
const live = (q) => q.question_cases.filter((c) => !c.ended_at);
// 저작권 이의를 아직 되돌리면 안 되는 까닭. 되돌려도 되면 빈 글자다.
const notYet = (c) => (sued(c) ? '소송을 냈다고 알려 온 것이라 되돌리지 않습니다.' : !reached(backOn(c)) ? day(backOn(c)) + '부터 되돌릴 수 있습니다.' : c.warned_at ? '' : '신고한 사람에게 먼저 알려야 되돌릴 수 있습니다.');
// 이의는 가렸다는 편지를 받은 뒤에 온다. 그 편지가 간 날부터 오늘까지 고른다.
const sinceOf = (c) => ymd(c.ruling_told_at || c.ruled_at);
// 회원이 누른 신고가 아니라 메일로만 온 신고. 누구인지 적어 두지 않으므로 편지가 저절로 가지 않는다.
const byMail = (q) => live(q).some((c) => (c.source === 'mail' || c.papers_at) && !q.question_reports.some((r) => r.reason === c.reason && r.reporter_id));
const ruledOf = (q) => live(q).find((c) => c.ruling === 'against');
const where = (q) => (q.articles ? (q.articles.works ? '「' + q.articles.works.title + '」의 글 「' : '글 「') + q.articles.title + '」' : q.works ? '「' + q.works.title + '」' : '') + (q.quote ? '의 문장' : '');

// 지금 운영자가 해야 할 것을 한 줄씩. first면 맨 위로 온다.
function todo(q) {
  const out = [], add = (first, text) => out.push({ first, text });
  const ruled = ruledOf(q);
  for (const c of live(q)) {
    if (c.ruling) {
      // 편지를 먼저 보냈어도 신고서를 안 보냈으면 일이 남는다. 둘은 3일 안에 함께 가야 한다(저작권법 시행령 제41조) [캐서린].
      if (c.reason === 'copyright' && c.papers_at && !c.papers_sent_at) add(true, '신고서를 쓴 사람에게 ' + day(c.papers_at, 3) + '까지 보내야 합니다.');
      if (disputed(c)) {
        if (sued(c)) add(false, '신고한 사람이 소송을 냈다고 알려 왔습니다. 되돌리지 않고 계속 가려 둡니다.');
        else {
          const last = Date.parse(c.objected_at) + 14 * DAY, over = ymd(Date.now()) > ymd(last);
          if (!c.warned_at) add(true, ymd(Date.now()) > ymd(Date.parse(c.objected_at) + 3 * DAY) ? '늦었습니다. 오늘 신고한 사람에게 알려 주세요.' : '신고한 사람에게 되돌릴 날을 ' + day(c.objected_at, 3) + '까지 알려야 합니다.');
          if (over) add(true, '되돌릴 날(' + day(last) + ')이 지났습니다. 신고한 사람에게 알리고 바로 되돌려 주세요. 소송을 냈다고 알려 왔으면 되돌리지 않습니다.');
          else if (!reached(backOn(c))) add(false, day(backOn(c)) + '부터 ' + day(c.objected_at, 14) + ' 사이에 되돌립니다.');
          else add(true, day(c.objected_at, 14) + '까지 되돌려야 합니다. 신고한 사람이 소송을 냈다고 알려 왔으면 되돌리지 않습니다.');
        }
      } else if (c.objected_at) add(true, '이의가 왔습니다. 다시 보고 정해 주세요.');
      else if (c.ruling_told_at && c.reason === 'copyright') add(false, '편지가 갔습니다. 계속 가려 둡니다.');
      else if (c.ruling_told_at) { const ok = ago(c.ruling_told_at) >= 30; add(ok, ok ? '30일 동안 말이 없었습니다. 지울 수 있습니다.' : day(c.ruling_told_at, 30) + '까지 이의를 기다립니다.'); }
      else if (c.tries >= 5) add(true, '쓴 사람에게 편지가 가지 않았습니다. 30일을 아직 세지 않습니다.');
      else add(c.reason === 'copyright', '쓴 사람에게 편지가 아직 가지 않았습니다. 한 시간 안에 다시 보냅니다.');
    } else if (ruled) continue;
    else if (c.reason === 'minor') add(true, '아동과 청소년에 관한 신고입니다. 먼저 봐 주세요.');
    else if (c.reason === 'person' && c.hidden_at) add(ago(c.hidden_at) >= 25, day(c.hidden_at, 30) + '에 저절로 되돌아갑니다.');
    else if (c.reason === 'copyright' && c.hidden_at) {
      if (c.papers_at && !c.papers_sent_at) add(true, '신고서를 쓴 사람에게 ' + day(c.papers_at, 3) + '까지 보내야 합니다.');
      // 신고서를 보냈어도 30일 안에 말할 수 있다는 편지는 정해야 간다. 여기서 할 일이 사라지면 그 편지를 잊는다.
      else if (c.papers_at) add(true, '쓴 사람에게 가렸다는 편지가 ' + day(c.papers_at, 3) + '까지 가야 합니다. 아래 "어긋났다고 정한다"에서 저작권을 고르고 까닭을 적으면 갑니다.');
      else if (!c.papers_at) add(ago(c.hidden_at) >= 7, ago(c.hidden_at) >= 7 ? '7일이 지났습니다. 신고서가 안 왔으면 되돌려 주세요.' : day(c.hidden_at, 7) + '까지 신고서를 기다립니다.');
    } else if (!c.hidden_at) add(false, '아직 보입니다. 보고 정해 주세요.');
    if (!c.ruling && c.tries >= 5 && !c.told_at) add(true, '쓴 사람에게 가렸다는 편지가 가지 않았습니다.');
  }
  return out;
}

async function openOnes() {
  const cases = need(await supabase.from('question_cases').select('question_id').is('ended_at', null).not('question_id', 'is', null));
  const ids = [...new Set(cases.map((c) => c.question_id))];
  return ids.length ? need(await supabase.from('questions').select(FULL).in('id', ids).order('id', { ascending: false })) : [];
}

const names = (q) => [...new Set(live(q).map((c) => REASONS[c.reason]))].join(' / ');
function card(q) {
  const t = todo(q), first = t.some((x) => x.first);
  return '<div class="m-card' + (first ? ' m-first' : '') + '"><p class="m-s">' + esc(where(q)) + '</p><p class="m-q">' + esc(bare(q.body)) + '</p><p class="m-s">' + esc(names(q)) + '</p>'
    + t.map((x) => '<p class="' + (x.first ? 'm-r' : 'm-s') + '">' + esc(x.text) + '</p>').join('') + btn('열어 본다', { action: 'see', id: q.id }) + '</div>';
}

async function list(say) {
  const all = await openOnes(), rank = (q) => (live(q).some((c) => c.reason === 'minor' && !c.ruling) ? 0 : todo(q).some((x) => x.first) ? 1 : 2);
  const wait = all.filter((q) => !ruledOf(q)), done = all.filter(ruledOf);
  const holds = need(await supabase.from('question_holds').select('*').order('delete_at'));
  const stops = need(await supabase.from('member_limits').select('kind, until, note, members(id, nickname)').order('since'));
  const sort = (l) => l.slice().sort((a, b) => rank(a) - rank(b) || b.id - a.id).map(card).join('');
  let h = '<h3>정해야 할 것 ' + wait.length + '</h3>' + (sort(wait) || '<p class="m-s">없습니다.</p>');
  h += '<h3>어긋났다고 정한 것 ' + done.length + '</h3>' + (sort(done) || '<p class="m-s">없습니다.</p>');
  h += '<details><summary>따로 보관하는 것 ' + holds.length + '</summary><p class="m-s">신고된 뒤에 쓴 사람이 버렸거나 탈퇴한 물음입니다. 날이 되면 저절로 지워집니다.</p>'
    + holds.map((x) => '<div class="m-card"><p class="m-s">' + esc(x.nickname) + ' · ' + esc(x.target) + '</p>' + (x.quote ? '<blockquote>' + esc(x.quote) + '</blockquote>' : '') + '<p class="m-q">' + esc(x.body) + '</p><p class="m-s">' + esc(REASONS[x.reason]) + ' · ' + day(x.delete_at) + '에 지워집니다</p></div>').join('') + '</details>';
  h += '<details><summary>멈춰 둔 회원 ' + stops.length + '</summary>' + stops.map((s) => '<div class="m-card"><p>' + esc(s.members.nickname) + '</p><p class="m-s">' + (s.kind === 'write' ? '새 글과 물음을 멈춤' : '신고해도 바로 가려지지 않음') + ' · ' + (s.until ? day(s.until) + '까지' : '풀 때까지') + (s.note ? ' · ' + esc(s.note) : '') + '</p>'
    + btn('푼다', { action: 'free', member: s.members.id, kind: s.kind }) + '</div>').join('') + '</details>';
  h += '<div class="m-card" data-box><h3>물음을 찾아서 가리기</h3><p class="m-s">메일로 온 신고나, 신고가 없어도 가려야 할 때 씁니다.</p><label>물음에 든 말이나 쓴 사람의 닉네임<input name="find" maxlength="60" autocomplete="off"></label>' + btn('찾는다', { action: 'find' }) + '</div>';
  // 물음이 열리기 전에는 볼 것이 없어서 화면을 시험할 수 없다. 열린 뒤에는 이 자리가 사라진다.
  const others = isOpen() ? [] : need(await supabase.from('member_agreements').select('members(nickname)').eq('doc', addRehearser.doc));
  if (!isOpen()) h += '<div class="m-card"><h3>연습</h3><p class="m-s">물음은 아직 닫혀 있습니다. 미리보기 주소에서는 작품 페이지와 글 끝에서 물음을 던져 볼 수 있습니다. 연습한 물음은 진짜 사이트에 보이지 않습니다.</p>'
    + btn('연습 물음 넷을 만든다', { action: 'practice' }) + btn('연습을 모두 치운다', { action: 'unpractice' }) + '</div>'
    + '<div class="m-card" data-box><h3>연습할 계정</h3><p class="m-s">내 물음은 내가 신고할 수 없어서, 신고를 해 보려면 내 계정이 하나 더 있어야 합니다. 지금은 운영자' + others.map((o) => ', ' + esc(o.members.nickname)).join('') + '만 연습할 수 있습니다.</p><label>더할 계정의 닉네임<input name="nick" maxlength="40" autocomplete="off" autocapitalize="off"></label>' + btn('더한다', { action: 'rehearser' }) + '</div>'
    + '<div class="m-card"><h3>편지 견본</h3><p class="m-s">물음 때문에 회원에게 가게 될 편지를 종류마다 한 통씩 운영자의 메일로만 보냅니다. 회원에게는 가지 않습니다.</p>' + btn('편지 견본을 내 메일로 보낸다', { action: 'samples' }) + '</div>';
  return json({ html: page('신고함', h), open: true, say });
}

async function one(id) { return need(await supabase.from('questions').select(FULL).eq('id', id).maybeSingle()); }

async function see(id, say) {
  const q = await one(id);
  if (!q) return list('그 물음은 이제 없습니다. 쓴 사람이 버렸을 수 있습니다.');
  const open = live(q), ruled = ruledOf(q), who = q.members.nickname;
  const past = need(await supabase.from('question_cases').select('reason, ruled_at, ended_how').eq('member_id', q.member_id).eq('ruling', 'against').neq('question_id', id))
    .concat(need(await supabase.from('question_cases').select('reason, ruled_at, ended_how').eq('member_id', q.member_id).eq('ruling', 'against').is('question_id', null)));
  const copy = open.find((c) => c.reason === 'copyright'), now = Date.now();
  let h = '<div class="m-card"><p class="m-s">' + esc(where(q)) + '</p>' + (q.quote ? '<blockquote>' + esc(q.quote) + '</blockquote>' : '') + '<p class="m-q">' + esc(bare(q.body)) + '</p><p class="m-s">' + esc(who) + ' · ' + day(q.created_at) + '에 던짐</p>'
    + '<p>' + (q.withdrawn_at ? '쓴 사람이 거둔 물음입니다.' : q.hidden_at ? '지금 가려져 있습니다.' : '지금 다른 회원에게 보입니다.') + '</p>' + todo(q).map((t) => '<p class="' + (t.first ? 'm-r' : 'm-s') + '">' + esc(t.text) + '</p>').join('')
    + (byMail(q) ? '<p class="m-r">메일로 온 신고입니다. 신고한 사람에게는 편지가 저절로 가지 않으니, 어떻게 되었는지 메일로 직접 답해 주세요.</p>' : '') + '</div>';

  h += '<div class="m-card"><h3>들어온 까닭</h3>' + (q.question_cases.map((c) => '<p>' + esc(REASONS[c.reason]) + '<br><span class="m-s">' + day(c.opened_at) + ' · ' + ({ report: '회원의 신고', mail: '메일로 온 신고', operator: '운영자' })[c.source]
      + (c.ruling === 'kept' ? ' · 괜찮다고 봄' : c.ended_how === 'timeout' ? ' · 30일이 지나 되돌림' : c.ruling ? ' · 어긋났다고 정함' : '') + '</span></p>' + (c.ruling_note ? '<blockquote>' + esc(c.ruling_note) + '</blockquote>' : '')).join('') || '<p class="m-s">없습니다.</p>')
    + (q.question_reports.length ? '<details><summary>신고한 사람 (나만 봅니다)</summary>' + q.question_reports.map((r) => '<p>' + esc(r.members ? r.members.nickname : '떠난 회원') + '<br><span class="m-s">' + esc(REASONS[r.reason]) + ' · ' + day(r.created_at) + '</span></p>'
      + (r.reporter_id ? btn('이 회원의 신고는 보고 나서 가린다', { action: 'stop', kind: 'report', member: r.reporter_id, id }) : '')).join('') + '</details>' : '') + '</div>';

  const fight = open.find(disputed), early = fight && !!notYet(fight);
  if (fight) {
    // 보기 글은 캐서린이 썼다(01-02). 메일로 온 신고일 수도 있어서 운영자가 메일에서 직접 보낸다.
    const title = q.works ? q.works.title : q.articles ? (q.articles.works || q.articles).title : '';
    h += '<div class="m-card' + (fight.warned_at ? '' : ' m-first') + '"><h3>신고한 사람에게 알린다</h3>' + (sued(fight) ? '<p>소송을 냈다고 알려 왔습니다. 쓴 사람에게는 저절로 알려지지 않으니 메일로 답해 주세요.</p>' + btn('소송이 아니었다', { action: 'sued', id, off: 1 })
      : (fight.warned_at ? '<p>' + day(fight.warned_at) + '에 알렸습니다.</p>' : '<p class="m-s">아래 글을 메일로 보낸 뒤에 누릅니다. 신고서에 적힌 주소로 보냅니다.</p><textarea readonly rows="7">' + esc((title ? '「' + title + '」에 던져진 물음' : '신고하신 물음') + '을 쓴 분이, 정당하게 썼다는 자료와 함께 다시 보이게 해 달라고 했습니다. ' + day(Math.max(Date.now(), backOn(fight))) + '에 되돌리겠습니다. 그 전에 소송을 냈다고 알려 주시면 되돌리지 않습니다.') + '</textarea>' + btn('신고한 사람에게 알렸다', { action: 'told', id }, 'm-main'))
        + btn('신고한 사람이 소송을 냈다고 한다', { action: 'sued', id })) + '</div>';
  }
  if (open.length) h += '<div class="m-card"><h3>' + (q.hidden_at ? '되돌린다' : '괜찮다고 본다') + '</h3><p class="m-s">' + (q.hidden_at ? '다시 보이게 하고 쓴 사람과 신고한 사람에게 알립니다.' : '그대로 두고 신고한 사람에게 알립니다.') + ' 같은 까닭의 신고로는 다시 저절로 가려지지 않습니다.</p>'
    + (early ? '<p>' + notYet(fight) + '</p>' : btn(q.hidden_at ? '되돌린다' : '괜찮다고 본다', { action: 'keep', id }, 'm-main'))
    + (copy && q.hidden_at && copy.source !== 'operator' || fight ? '<details><summary>신고한 사람이 저작권 신고를 거두었으면</summary><p class="m-s">날을 기다리지 않고 되돌립니다. 신고를 거두었다는 메일을 받은 뒤에만 누릅니다.</p>' + btn('신고를 거두어 되돌린다', { action: 'keep', id, dropped: 1 }) + '</details>' : '') + '</div>';

  const main = open.find((c) => c.hidden_at) || open[0];
  h += '<div class="m-card" data-box><h3>' + (ruled ? '까닭을 고쳐 다시 알린다' : '어긋났다고 정한다') + '</h3><p class="m-s">가리고, 적은 까닭을 쓴 사람에게 편지로 보냅니다.</p><label>약속의 어디에 어긋나나<select name="reason">' + options(Object.entries(REASONS), ruled ? ruled.reason : main ? main.reason : 'offtopic') + '</select></label>'
    + '<label>왜 그런지 (쓴 사람이 읽습니다)<textarea name="note" maxlength="500"></textarea></label><p class="m-r">물음을 옮겨 적지 않습니다. 신고한 사람을 알 수 있는 말도 적지 않습니다.</p>' + btn('가리고 알린다', { action: 'against', id }, 'm-red') + '</div>';

  if (copy && !(copy.ruling && copy.papers_sent_at)) h += '<div class="m-card"><h3>신고서</h3><p class="m-s">신고서와 자료는 여기 저장하지 않습니다. 메일에서 쓴 사람에게 직접 보내고, 왔다는 것과 보냈다는 것만 적습니다.</p>'
    + (copy.papers_at ? '<p>' + day(copy.papers_at) + '에 왔습니다.</p>' + (copy.papers_sent_at ? '<p>' + day(copy.papers_sent_at) + '에 쓴 사람에게 보냈습니다.</p>' : btn('쓴 사람에게 보냈다', { action: 'papers_sent', id })) : (q.hidden_at ? '' : '<p class="m-r">아직 보이는 물음입니다. 누르면 바로 가려집니다.</p>') + btn('신고서가 왔다', { action: 'papers', id })) + '</div>';
  if (ruled) {
    const can = ruled.reason !== 'copyright' && ((ruled.ruling_told_at && ago(ruled.ruling_told_at) >= 30) || (ruled.objected_at && ruled.ruling_told_at));
    h += '<div class="m-card"><h3>그다음</h3>' + (ruled.objected_at ? '<p>' + day(ruled.objected_at) + '에 이의가 왔습니다.</p>'
      // 법의 3일, 7일, 14일은 메일을 연 날이 아니라 받은 날부터 센다(저작권법 시행령 제43조) [캐서린].
      : ruled.reason === 'copyright' && ruled.papers_at ? '<div data-box><p class="m-s">정당하게 썼다는 자료가 함께 왔고, 맞다고 보일 때 누릅니다.</p><label>메일이 온 날 (연 날이 아닙니다)<input type="date" name="came" value="' + ymd(now) + '" min="' + sinceOf(ruled) + '" max="' + ymd(now) + '"></label>' + btn('이의가 왔다', { action: 'objected', id }) + '</div>' : btn('이의가 왔다', { action: 'objected', id }))
      + (ruled.reason === 'copyright' ? '<p class="m-s">저작권으로 가린 것은 지우지 않고 계속 가려 둡니다.</p>' : can ? btn('지운다', { action: 'erase', id }, 'm-red') : '<p class="m-s">' + (ruled.ruling_told_at ? day(ruled.ruling_told_at, 30) + '부터 지울 수 있습니다.' : '편지가 간 날부터 30일이 지나야 지울 수 있습니다.') + '</p>')
      + '<details><summary>법이 바로 지우라고 한 것이면</summary>' + btn('지금 지운다', { action: 'erase', id, law: 1 }, 'm-red') + '</details></div>';
  }
  h += '<div class="m-card" data-box><h3>' + esc(who) + '</h3><p class="m-s">지난 1년 동안 다른 물음이 어긋난 일 ' + past.length + '번' + past.map((c) => '<br>' + day(c.ruled_at) + ' · ' + esc(REASONS[c.reason])).join('') + '</p>'
    + '<details><summary>새 글과 물음을 잠시 멈춘다</summary><p class="m-s">까닭을 편지로 알립니다. 쓰던 글과 있던 글은 그대로 있습니다.</p><label>얼마나<select name="days">' + options([['7', '7일'], ['30', '30일'], ['', '풀 때까지']]) + '</select></label><label>까닭 (이 회원이 읽습니다)<textarea name="note" maxlength="500"></textarea></label>' + btn('멈춘다', { action: 'stop', kind: 'write', member: q.member_id, id }, 'm-red') + '</details></div>';
  return json({ html: page('물음 하나', h, true), open: true, say });
}

// 바뀐 것을 먼저 적고 편지를 보낸다. 편지가 실패해도 정한 것은 남고, 한 시간마다 다시 보낸다.
async function mail(ok) {
  try { await sendDue(supabase, false); } catch (e) { return ok + ' 편지는 아직 가지 않았습니다(' + e.message + '). 한 시간 안에 다시 보냅니다.'; }
  return ok;
}
const WHY = { gone: '그 물음은 이제 없습니다.', 'say why': '왜 그런지 적어야 합니다.', 'too early': '아직 지울 수 없습니다.' };

export default async (req) => {
  const none = () => new Response('Not Found', { status: 404 });
  if (req.method !== 'POST') return none();
  let b;
  try { b = await req.json(); } catch (e) { return none(); }
  let me;
  try { me = await getRolesByToken(supabase, b && b.token); } catch (e) { return none(); }
  if (!me.ok || !hasRole(me.roles, 'operator')) return none();

  const id = idOf(b.id), run = async (name, args) => { const { error } = await supabase.rpc(name, args); return error ? WHY[error.message] || error.message : null; };
  const open = (patch) => supabase.from('question_cases').update(patch).eq('question_id', id).is('ended_at', null);
  const now = new Date().toISOString();
  try {
    // 발행소에 들어왔을 때 보이는 문 하나. 표가 아직 없으면(SQL을 실행하기 전) 아무것도 안 보인다.
    if (b.action === 'door') {
      let all;
      try { await supabase.rpc('sweep_questions'); all = await openOnes(); } catch (e) { return json({ html: '', open: false }); }
      const wait = all.filter((q) => !ruledOf(q)).length, first = all.filter((q) => todo(q).some((t) => t.first)).length;
      return json({ html: CSS + btn('신고함' + (wait ? ' · 정할 것 ' + wait : '') + (first ? ' · 먼저 볼 것 ' + first : ''), { action: 'list' }, first ? 'm-red' : ''), open: false });
    }
    if (b.action === 'list') return await list();
    if (b.action === 'see') return await see(id);

    if (b.action === 'find') {
      // 고르는 말의 %와 _는 찾기에서 "아무 글자"로 읽히므로 그대로의 글자로 바꾼다.
      const word = String(b.find || '').trim().slice(0, 60);
      if (!word) return json({ say: '찾을 말을 적어 주세요.' });
      const like = '%' + word.replace(/[\\%_]/g, '\\$&') + '%';
      const byName = need(await supabase.from('members').select('id').ilike('nickname', like).limit(50)).map((m) => m.id);
      const found = [].concat(need(await supabase.from('questions').select(FULL).ilike('body', like).order('id', { ascending: false }).limit(30)),
        byName.length ? need(await supabase.from('questions').select(FULL).in('member_id', byName).order('id', { ascending: false }).limit(30)) : []);
      const seen = new Map(found.map((q) => [q.id, q]));
      return json({ html: page('찾은 물음 ' + seen.size, [...seen.values()].map((q) => '<div class="m-card" data-box><p class="m-s">' + esc(q.members.nickname) + ' · ' + esc(where(q)) + '</p><p class="m-q">' + esc(bare(q.body)) + '</p><p class="m-s">' + (q.withdrawn_at ? '거둔 물음' : q.hidden_at ? '가려져 있음' : '보이고 있음') + '</p>' + btn('열어 본다', { action: 'see', id: q.id })
        + (q.hidden_at ? '' : '<details><summary>지금 가린다</summary><label>까닭<select name="reason">' + options(Object.entries(REASONS)) + '</select></label><label>어떻게 알았나<select name="source">' + options([['mail', '메일로 온 신고'], ['operator', '내가 봄']]) + '</select></label><label><input type="checkbox" name="papers"> 저작권 신고서와 자료가 함께 왔다</label>' + btn('가린다', { action: 'hide', id: q.id }, 'm-red') + '</details>') + '</div>').join('') || '<p class="m-s">없습니다.</p>', true), open: true });
    }
    if (b.action === 'hide') {
      if (!Object.hasOwn(REASONS, b.reason)) return json({ say: '까닭을 골라 주세요.' });
      const no = await run('hide_question', { p_question: id, p_reason: b.reason, p_source: b.source === 'mail' ? 'mail' : 'operator', p_papers: b.reason === 'copyright' && b.papers === true });
      return no ? json({ say: no }) : await see(id, '가렸습니다. 쓴 사람에게 한 시간 안에 편지가 갑니다. 이제 정해 주세요.');
    }
    if (b.action === 'keep') {
      const q = await one(id);
      if (!q) return await list(WHY.gone);
      // ★화면에서 단추를 감춰도 열어 둔 옛 화면으로 누를 수 있다. 이른 되돌리기는 여기서도 막는다.
      const fight = live(q).find(disputed), copy = live(q).some((c) => c.reason === 'copyright'), drop = !!b.dropped && copy, mailed = byMail(q);
      if (fight && !drop && notYet(fight)) return json({ say: notYet(fight) });
      const no = await run('rule_question', { p_question: id, p_ruling: 'kept', p_reason: null, p_note: null });
      if (no) return json({ say: no });
      // 편지보다 먼저 적는다. 편지가 이것을 보고 말을 고른다.
      if (drop) need(await supabase.from('question_cases').update({ ruling_note: DROPPED }).eq('question_id', id).eq('reason', 'copyright').eq('ended_how', 'restored').is('ruling_told_at', null).select('id'));
      return await list(await mail(drop ? '되돌렸습니다.' : '괜찮다고 정했습니다.') + (mailed ? ' 메일로 신고한 사람에게는 직접 알려 주세요.' : ''));
    }
    if (b.action === 'against') {
      if (!Object.hasOwn(REASONS, b.reason)) return json({ say: '까닭을 골라 주세요.' });
      // 신고서 없이도 정할 수 있다. 남의 글을 옮긴 것이 분명하면 알게 된 때 바로 가려야 한다(저작권법 제102조) [캐서린]. 대신 한 번 묻는다.
      if (b.reason === 'copyright' && !b.sure && String(b.note || '').trim()) {
        const q = await one(id);
        if (!q) return await list(WHY.gone);
        if (!live(q).some((c) => c.reason === 'copyright' && c.papers_at)) return json({ html: page('저작권으로 정할까요', '<div class="m-card m-first" data-box><p class="m-q">' + esc(bare(q.body)) + '</p><p class="m-r">신고서가 오지 않았습니다. 남의 글을 옮긴 것이 분명할 때만 정해 주세요.</p>'
          + '<label>왜 그런지 (쓴 사람이 읽습니다)<textarea name="note" maxlength="500">' + esc(b.note) + '</textarea></label>' + btn('가리고 알린다', { action: 'against', id, reason: 'copyright', sure: 1 }, 'm-red') + btn('그만둔다', { action: 'see', id }) + '</div>', true), open: true });
      }
      const no = await run('rule_question', { p_question: id, p_ruling: 'against', p_reason: b.reason, p_note: String(b.note || '').trim().slice(0, 500) });
      return no ? json({ say: no }) : await see(id, await mail('어긋났다고 정했습니다.'));
    }
    if (b.action === 'papers') {
      // ★신고서와 자료가 오면 예외 없이 바로 가린다(약관 7번 저작권 1). 여럿 쌓여 안 가려졌던 물음도 여기서 가려진다.
      const no = await run('hide_question', { p_question: id, p_reason: 'copyright', p_source: 'mail', p_papers: true });
      return await see(id, no || '신고서가 온 날을 적었습니다. 물음은 가려져 있습니다.');
    }
    if (b.action === 'papers_sent') { need(await open({ papers_sent_at: now }).eq('reason', 'copyright').is('papers_sent_at', null)); return await see(id, '적었습니다.'); }
    if (b.action === 'told') { need(await open({ warned_at: now }).eq('reason', 'copyright').eq('ruling', 'against').not('objected_at', 'is', null).is('warned_at', null)); return await see(id, '적었습니다.'); }
    if (b.action === 'sued') { need(await open({ warned_at: b.off ? null : SUED }).eq('reason', 'copyright').eq('ruling', 'against').not('objected_at', 'is', null)); return await see(id, '적었습니다.'); }
    if (b.action === 'objected') {
      let at = now;
      if (b.came !== undefined) {
        const q = await one(id), c = q && ruledOf(q), today = ymd(Date.now());
        if (!c) return await list(WHY.gone);
        if (!/^\d{4}-\d\d-\d\d$/.test(b.came) || b.came > today || b.came < sinceOf(c)) return json({ say: '메일이 온 날은 가렸다는 편지가 간 ' + day(c.ruling_told_at || c.ruled_at) + '부터 오늘 사이에서 골라 주세요.' });
        if (b.came !== today) at = new Date(b.came + 'T12:00:00+09:00').toISOString();
      }
      need(await open({ objected_at: at, warned_at: null, alerted_at: null }).eq('ruling', 'against').is('objected_at', null));
      return await see(id, '적었습니다. 그다음 할 일을 위에서 봐 주세요.');
    }
    if (b.action === 'erase') {
      if (!b.sure) {
        const q = await one(id);
        if (!q) return await list(WHY.gone);
        return json({ html: page('정말 지울까요', '<div class="m-card m-first"><p class="m-q">' + esc(bare(q.body)) + '</p><p>지우면 되돌릴 수 없습니다. 까닭과 날짜만 남습니다.</p>' + btn('지운다', { action: 'erase', id, law: b.law ? 1 : 0, sure: 1 }, 'm-red') + btn('그만둔다', { action: 'see', id }) + '</div>', true), open: true });
      }
      // 연습이면 편지까지 보낸 뒤 처리 기록도 지운다. 물음이 없어지면 어느 기록이 연습의 것이었는지 알 수 없다.
      const q = await one(id), toy = q && (marked(q) || (q.member_id === me.memberId && OLD_PRACTICE.includes(q.body))) ? q.question_cases.map((c) => c.id) : [];
      const no = await run('erase_question', { p_question: id, p_law: !!b.law });
      if (no) return await see(id, no);
      if (b.law) await keepTitle(supabase, q);
      const said = await mail('지웠습니다.');
      if (toy.length) need(await supabase.from('question_cases').delete().in('id', toy));
      return await list(said);
    }
    if (b.action === 'stop') {
      const member = idOf(b.member), write = b.kind === 'write', days = Number(b.days), note = String(b.note || '').trim().slice(0, 500);
      if (write && !note) return json({ say: '까닭을 적어야 합니다.' });
      const until = write && days > 0 && days <= 365 ? new Date(Date.now() + days * DAY).toISOString() : null;
      need(await supabase.from('member_limits').upsert({ member_id: member, kind: write ? 'write' : 'report', since: now, until, note: write ? note : null }));
      if (!write) return await see(id, '이 회원의 신고는 이제 보고 나서 가립니다.');
      const m = need(await supabase.from('members').select('email').eq('id', member).single());
      const sent = await post(supabase, { to: m.email, ...stopLetter(until, note) });
      return await see(id, '멈췄습니다.' + (sent ? '' : ' 그런데 편지가 가지 않았습니다. 메일로 직접 알려 주세요.'));
    }
    if (b.action === 'free') { need(await supabase.from('member_limits').delete().eq('member_id', idOf(b.member)).eq('kind', b.kind === 'write' ? 'write' : 'report')); return await list('풀었습니다.'); }

    // ── 연습 ── 물음이 닫혀 있는 동안만. 만드는 것마다 표시를 붙이고, 표시가 있는 것만 치운다(_gate.mjs).
    if (b.action === 'practice' && !isOpen()) {
      const w = need(await supabase.from('works').select('id').order('id').limit(1))[0];
      if (!w) return json({ say: '작품이 하나도 없어서 만들 수 없습니다.' });
      const back = (d) => new Date(Date.now() - d * DAY).toISOString();
      for (const [text, reason, days] of [['offtopic', 0], ['minor', 1], ['person', 27], ['copyright', 8]].map((x, i) => [OLD_PRACTICE[i] + MARK, ...x])) {
        const hidden = days ? back(days) : null;
        const q = need(await supabase.from('questions').insert({ member_id: me.memberId, work_id: w.id, body: text, created_at: back(days + 1), hidden_at: hidden }).select('id').single());
        const c = need(await supabase.from('question_cases').insert({ question_id: q.id, member_id: me.memberId, reason, source: 'report', opened_at: back(days), hidden_at: hidden, told_at: hidden, alerted_at: now, warned_at: now }).select('id').single());
        need(await supabase.from('question_reports').insert({ question_id: q.id, case_id: c.id, reporter_id: me.memberId, reason, created_at: back(days) }));
      }
      return await list('만들었습니다. 여기서 정하면 가는 편지도 모두 운영자의 메일로 옵니다.');
    }
    if (b.action === 'unpractice' && !isOpen()) {
      await clearPractice(supabase, { operator: me.memberId });
      return await list('치웠습니다. 안내와 약관 동의도 처음부터 다시 나옵니다.');
    }
    if (b.action === 'samples' && !isOpen()) {
      const { sent, all } = await sendSamples(supabase);
      return json({ say: sent === all ? '견본 ' + all + '통을 보냈습니다. 메일함을 보세요.' : '견본 ' + all + '통 가운데 ' + sent + '통만 갔습니다. 제이크에게 알려 주세요.' });
    }
    if (b.action === 'rehearser' && !isOpen()) {
      const m = need(await supabase.from('members').select('id').eq('nickname', String(b.nick || '').trim()).eq('status', 'keyholder').maybeSingle());
      if (!m) return json({ say: '그런 닉네임의 회원이 없습니다.' });
      need(await supabase.from('member_agreements').upsert({ member_id: m.id, ...addRehearser }, { onConflict: 'member_id,doc,version' }));
      return await list('더했습니다. 미리보기 주소에서 그 계정으로 로그인하면 됩니다.');
    }
  } catch (e) { return json({ say: '무언가 어긋났습니다: ' + e.message }); }
  return none();
};
