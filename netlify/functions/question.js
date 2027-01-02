// 회원의 물음. 읽고, 던지고, 거두고, 버리고, 신고한다.
//
// ★열려 있지 않으면 누가 불러도 없는 주소처럼 답한다. 여는 것과 연습은 _gate.mjs가 정한다.
// ★방 서버와 따로 둔다. 이것이 고장 나도 방, 담기, 짧은 글은 열려야 한다.
// ★쓴 사람에게 주는 것에는 남이 낸 신고(question_reports)를 읽지 않는다. 누가 신고했는지는 그 표에만 있다.
//   몇 명인지, 몇 시인지도 보내지 않는다. 날짜만 보낸다.
// ★서버는 미국, 데이터베이스는 서울이라 한 번 오가는 데 시간이 든다. 차례로 묻지 않고 한꺼번에 묻는다.
//   읽는 일은 두 번(로그인 확인, 회원과 딸린 것), 던지는 일은 세 번(처음 한 번은 동의를 적느라 네 번)이다.

import { createClient } from '@supabase/supabase-js';
import { whoIs } from './_room.mjs';
import { isOpen, rehearsing, mayRehearse, termsNow, versionToWrite, agreed, marked, bare, MARK, MARKED, OLD_PRACTICE } from './_gate.mjs';
import { ASK_MAX, ASK_LENGTH, QUOTE_LENGTH, REPORT_MAX, KINDS, REASONS, tidy, lengthOf, isThere, findNow } from './_asking.mjs';

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);

const json = (obj) => new Response(JSON.stringify(obj), { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const fail = (detail) => json({ status: 'error', detail });
const idOf = (v) => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : null; };
const need = (r) => { if (r.error) throw new Error(r.error.message); return r.data; };
// 한국 날짜만. 시각까지 주면 그때 들어와 있던 사람이 신고한 사람으로 짐작된다.
const dateOf = (t) => (t ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date(t)) : null);

// 회원과 딸린 것을 한 번에 읽는다. 물음과 회원은 여러 표로 이어져 있어 어느 이음인지 이름을 적어야 한다.
const WITH = 'id, nickname, status, member_roles(role), member_agreements(doc, version), member_limits(kind, until), '
  + 'questions!questions_member_id_fkey(id, body, quote, anchor_id, start_offset, end_offset, created_at, withdrawn_at, hidden_at, article_id, work_id, works!questions_work_id_fkey(id, title, slug), '
  + 'articles!questions_article_id_fkey(title, slug, status, works(id, title, slug)), question_cases(reason, source, hidden_at, papers_at, ruling, ruling_note, ruling_told_at, ended_at)), '
  + 'question_reports!question_reports_reporter_id_fkey(question_id, questions(hidden_at, withdrawn_at, work_id, articles!questions_article_id_fkey(work_id, status)), question_cases(hidden_at, ruling, ended_at))';
async function wholeOf(token) {
  if (!token) return { ok: false, reason: 'no token' };
  const { data: u, error } = await supabase.auth.getUser(token);
  if (error || !u || !u.user) return { ok: false, reason: 'invalid session' };
  const m = need(await supabase.from('members').select(WITH).eq('email', u.user.email).maybeSingle());
  if (!m) return { ok: false, reason: 'no member' };
  if (isOpen()) m.questions = m.questions.filter((q) => !marked(q));   // 연습이 남았어도 없는 것으로 친다(_gate.mjs)
  return { ok: true, member: m };
}

// 글의 본문은 고른 글자가 있는 물음에만 쓴다. 없으면 읽지 않는다.
async function bodiesFor(rows) {
  const ids = [...new Set(rows.filter((q) => q.quote).map((q) => q.article_id))];
  return new Map(ids.length ? need(await supabase.from('articles').select('id, body').in('id', ids)).map((a) => [a.id, a.body]) : []);
}
// 글에서 빠진 문장은 남에게 보이지 않는다. 물음은 그 글에 던진 것으로 남는다 [운영자, 01-02].
function spot(q, body) {
  if (!q.quote || !body) return null;
  const at = findNow(body, { anchor: q.anchor_id, start: q.start_offset, quote: q.quote });
  return at ? { quote: q.quote, anchor: at.anchor, start: at.moved ? null : q.start_offset, end: at.moved ? null : q.end_offset } : null;
}
const workOf = (q) => q.works || (q.articles && q.articles.works) || null;

// 내 물음. 가려졌으면 까닭과 날짜를 함께 준다.
async function mine(rows) {
  const bodies = await bodiesFor(rows);
  return rows.slice().sort((a, b) => b.id - a.id).map((q) => {
    const a = q.articles, w = workOf(q), at = spot(q, bodies.get(q.article_id));
    const held = q.hidden_at ? q.question_cases.filter((c) => !c.ended_at && c.hidden_at) : [];
    return { id: q.id, body: bare(q.body), at: dateOf(q.created_at), withdrawn: !!q.withdrawn_at, work: w ? { id: w.id, title: w.title, slug: w.slug } : null,
      article: a ? { title: a.title, slug: a.slug, up: a.status === 'published' } : null,
      // 내 것이므로 빠진 문장도 보여 준다. lost면 지금 글에는 없다는 뜻이다.
      quote: q.quote, lost: !!q.quote && !at, anchor: at ? at.anchor : null,
      // mail로 온 신고인지 회원이 누른 것인지는 가르지 않는다. 운영자가 스스로 가린 것만 가른다.
      hidden: held.map((c) => ({ reason: c.reason, reported: c.source !== 'operator', since: dateOf(c.hidden_at), against: c.ruling === 'against', papers: !!c.papers_at, note: c.ruling_note, told: dateOf(c.ruling_told_at) })) };
  });
}

// 이 작품에 몇 개 더 던질 수 있나. 가려진 것도 자리를 차지한다. 안 그러면 되돌렸을 때 여섯이 된다.
const leftIn = (m, work) => Math.max(0, ASK_MAX - m.questions.filter((q) => !q.withdrawn_at && (workOf(q) || {}).id === work).length);
// 던지기 전에 보일 것. terms는 아직 동의하지 않은 약관의 판, guide는 처음 던지는 사람인가.
// ★안내를 동의 기록만으로 가리지 않는다. 시행일 뒤에 가입한 사람은 가입할 때 동의해서, 그것만 보면 안내를 한 번도 못 본다.
//   건강, 믿음, 정치에 관한 줄은 던지기 전에 반드시 알려야 하는 것이다(개인정보 보호법 제23조 제3항, 캐서린).
const before = (m, rehearsal) => {
  const yes = agreed(m.member_agreements, rehearsal);
  return { terms: yes ? null : termsNow(), guide: !yes || !m.questions.length };
};
const paused = (m) => m.member_limits.some((l) => l.kind === 'write' && (!l.until || Date.parse(l.until) > Date.now()));

export default async (req, context) => {
  const none = () => new Response('Not Found', { status: 404 });
  const rehearsal = rehearsing(new URL(req.url), context);
  if ((!isOpen() && !rehearsal) || req.method !== 'POST') return none();
  let body;
  try { body = await req.json(); } catch (e) { return fail('bad body'); }
  if (!body || typeof body !== 'object') return fail('bad body');
  const shut = (who) => (!who.ok ? fail(who.reason) : who.member.status !== 'keyholder' ? fail('not keyholder') : rehearsal && !mayRehearse(who.member) ? none() : null);

  try {
    // ── 작품 페이지나 글 하나의 물음 ──
    if (body.action === 'get') {
      const work = idOf(body.work_id), article = idOf(body.article_id);
      if (!work === !article) return fail('bad place');
      // 물음과 글은 누구인지 기다리지 않고 함께 읽어 두고, 누구인지 확인된 뒤에만 내놓는다.
      const seen = supabase.from('question_board').select('id, member_id, nickname, body, article_id, anchor_id, start_offset, end_offset, quote').eq(work ? 'work_id' : 'article_id', work || article);
      const [who, board, arts] = await Promise.all([wholeOf(body.token), isOpen() ? seen.not('body', 'like', MARKED) : seen,
        supabase.from('articles').select('id, title, slug').eq(work ? 'work_id' : 'id', work || article).eq('status', 'published')]);
      const no = shut(who);
      if (no) return no;
      const me = who.member, rows = need(board), artOf = new Map(need(arts).map((a) => [a.id, a]));
      const bodies = await bodiesFor(rows), sent = new Set(me.question_reports.map((r) => r.question_id));
      const mineHere = work ? await mine(me.questions.filter((q) => (workOf(q) || {}).id === work && !q.withdrawn_at && (!q.articles || q.articles.status === 'published'))) : [];
      // 내 신고로 가려져 운영자를 기다리는 것. 남의 신고로 가려진 것은 말하지 않는다.
      const veiled = me.question_reports.filter((r) => {
        const q = r.questions, c = r.question_cases;
        return q && c && q.hidden_at && !q.withdrawn_at && c.hidden_at && !c.ruling && !c.ended_at && (!q.articles || q.articles.status === 'published')
          && (work ? (q.work_id || (q.articles && q.articles.work_id)) === work : false);
      }).map((r) => r.question_id);
      return json({ status: 'ok', nickname: me.nickname, mine: mineHere, veiled, questions: rows.map((q) => {
        const a = artOf.get(q.article_id);
        return { id: q.id, who: q.nickname, body: bare(q.body), mine: q.member_id === me.id, reported: sent.has(q.id),
          article: a ? { title: a.title, slug: a.slug } : null, spot: spot(q, bodies.get(q.article_id)) };
      }) });
    }

    // ── 글 끝의 빈 뒷장 ── 이 글의 작품과, 던지기 전에 보일 것.
    if (body.action === 'leaf') {
      const [who, art] = await Promise.all([wholeOf(body.token),
        supabase.from('articles').select('id, title, works(id, title, slug, category)').eq('id', idOf(body.article_id)).eq('status', 'published').maybeSingle()]);
      const no = shut(who);
      if (no) return no;
      const a = need(art), w = a && a.works;
      if (!w || !KINDS.includes(w.category)) return fail('no work');
      return json({ status: 'ok', article: { id: a.id, title: a.title }, work: { id: w.id, title: w.title, slug: w.slug }, left: leftIn(who.member, w.id), paused: paused(who.member), ...before(who.member, rehearsal) });
    }

    // ── 가방의 "던진 물음" ──
    if (body.action === 'mine') {
      const who = await wholeOf(body.token);
      return shut(who) || json({ status: 'ok', mine: await mine(who.member.questions) });
    }

    // ── 던진다 ──
    if (body.action === 'ask') {
      const text = tidy(body.body), quote = body.quote == null ? null : tidy(body.quote);
      const work = idOf(body.work_id), article = idOf(body.article_id);
      if (!work === !article || (quote != null && !article)) return fail('bad place');
      if (!text) return fail('empty');
      if (lengthOf(text) > ASK_LENGTH) return fail('too long');
      const [who, target] = await Promise.all([wholeOf(body.token), work
        ? supabase.from('works').select('id, category').eq('id', work).maybeSingle()
        : supabase.from('articles').select((quote != null ? 'body, ' : '') + 'works(id, category)').eq('id', article).eq('status', 'published').maybeSingle()]);
      const no = shut(who);
      if (no) return no;
      const me = who.member, on = need(target), home = on && (work ? on : on.works);
      if (!home || !KINDS.includes(home.category)) return fail('no work');
      const start = Number(body.start), end = Number(body.end), anchor = String(body.anchor || '');
      if (quote != null) {
        if (!quote || lengthOf(quote) > QUOTE_LENGTH) return fail('bad quote');
        if (!Number.isInteger(start) || !Number.isInteger(end) || end <= start || !isThere(on.body, { anchor, start, quote })) return fail('bad quote');
      }
      // 답이 오다 끊겨 한 번 더 누른 것이면 새로 걸지 않는다. 같은 자리에 같은 말이 이미 걸려 있으면 그것을 돌려준다.
      const same = me.questions.find((q) => !q.withdrawn_at && bare(q.body) === text && q.work_id === work && q.article_id === article && q.quote === quote);
      if (same) return json({ status: 'ok', id: same.id });
      if (paused(me)) return fail('paused');
      if (!leftIn(me, home.id)) return fail('full');
      // 물음이 열리기 전에 만들어진 미리보기는 연 뒤에도 주소가 남는다. 표시 없는 물음이 있으면 이미 열린 것이므로 연습을 받지 않는다.
      if (rehearsal && need(await supabase.from('questions').select('id').not('body', 'like', MARKED).not('body', 'in', '(' + OLD_PRACTICE.map((t) => '"' + t + '"').join(',') + ')').limit(1)).length) return none();
      // 안내와 동의를 거쳤는지는 화면의 말만 믿지 않고 여기서 다시 본다.
      const first = before(me, rehearsal);
      if ((first.terms && body.terms !== first.terms) || (first.guide && body.guided !== true)) return json({ status: 'before', ...first });
      if (first.terms) need(await supabase.from('member_agreements').upsert({ member_id: me.id, doc: 'terms', version: versionToWrite(rehearsal), agreed_at: new Date().toISOString() }, { onConflict: 'member_id,doc,version' }));
      const { data: id, error } = await supabase.rpc('ask_question', { p_member: me.id, p_work: work, p_article: article,
        p_anchor: quote ? anchor : null, p_start: quote ? start : null, p_end: quote ? end : null, p_quote: quote, p_body: rehearsal ? text + MARK : text, p_max: ASK_MAX });
      return error ? fail(error.message) : json({ status: 'ok', id });
    }

    // 여기부터는 딸린 것이 필요 없다. 연습에서만 누가 연습할 수 있는지 보느라 읽는다.
    const who = rehearsal ? await wholeOf(body.token) : await whoIs(supabase, body.token), no = shut(who);
    if (no) return no;
    const me = who.member.id;

    // ── 거둔다 ── 남에게서 사라지고 가방에는 남는다.
    if (body.action === 'withdraw') {
      const { data, error } = await supabase.from('questions').update({ withdrawn_at: new Date().toISOString() })
        .eq('id', idOf(body.id)).eq('member_id', me).is('withdrawn_at', null).select('id');
      return error ? fail(error.message) : json({ status: data.length ? 'ok' : 'stale' });
    }

    // ── 버린다 ── 거둔 것만.
    if (body.action === 'discard') {
      // 연습이면 처리 기록을 먼저 지운다. 물음이 없어진 뒤에는 어느 기록이 연습의 것이었는지 알 수 없다.
      const toy = rehearsal && who.member.questions.find((q) => q.id === idOf(body.id) && q.withdrawn_at && marked(q));
      if (toy) need(await supabase.from('question_cases').delete().eq('question_id', toy.id));
      const { data, error } = await supabase.rpc('discard_question', { p_member: me, p_question: idOf(body.id) });
      return error ? fail(error.message) : json({ status: data ? 'ok' : 'stale' });
    }

    // ── 신고한다 ── 먼저 신고한 사람이 있는지는 말하지 않는다.
    if (body.action === 'report') {
      if (!Object.hasOwn(REASONS, body.reason)) return fail('bad reason');
      const { data, error } = await supabase.rpc('report_question', { p_member: me, p_question: idOf(body.id), p_reason: body.reason, p_max: REPORT_MAX });
      return error ? fail(error.message) : json({ status: 'ok', result: data });
    }
  } catch (e) { return fail(e.message); }
  return fail('unknown action');
};
