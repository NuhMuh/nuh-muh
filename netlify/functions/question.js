// 회원의 물음. 읽고, 던지고, 거두고, 버리고, 신고한다.
//
// ★아직 닫혀 있다. 이용약관과 화면이 올라갈 때까지 누가 불러도 없는 주소처럼 답한다.
//   여는 스위치는 Netlify의 환경변수 QUESTIONS_OPEN 하나다. 적어 두지 않으면 닫힌 것이다.
// ★방 서버와 따로 둔다. 이것이 고장 나도 방, 담기, 짧은 글은 열려야 한다.
// ★쓴 사람에게 주는 것에는 question_reports를 읽지 않는다. 누가 신고했는지는 그 표에만 있다.
//   몇 명인지, 몇 시인지도 보내지 않는다. 날짜만 보낸다.

import { createClient } from '@supabase/supabase-js';
import { whoIs } from './_room.mjs';
import { ASK_MAX, ASK_LENGTH, QUOTE_LENGTH, REPORT_MAX, KINDS, REASONS, tidy, lengthOf, isThere, findNow } from './_asking.mjs';

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);

const json = (obj) => new Response(JSON.stringify(obj), { status: 200, headers: { 'Content-Type': 'application/json' } });
const fail = (detail) => json({ status: 'error', detail });
const idOf = (v) => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : null; };
// 한국 날짜만. 시각까지 주면 그때 들어와 있던 사람이 신고한 사람으로 짐작된다.
const dateOf = (t) => (t ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date(t)) : null);

const ARTICLE = 'articles!questions_article_id_fkey(title, slug, status, body, works(id, title, slug))';

// 글에서 빠진 문장은 남에게 보이지 않는다. 물음은 그 글에 던진 것으로 남는다 [운영자, 01-02].
function spot(q, body) {
  if (!q.quote || !body) return null;
  const at = findNow(body, { anchor: q.anchor_id, start: q.start_offset, quote: q.quote });
  return at ? { quote: q.quote, anchor: at.anchor, start: at.moved ? null : q.start_offset, end: at.moved ? null : q.end_offset } : null;
}

// 내 물음. 가려졌으면 까닭과 날짜를 함께 준다.
async function mine(memberId, workId) {
  const { data, error } = await supabase.from('questions')
    .select('id, body, quote, anchor_id, start_offset, end_offset, created_at, withdrawn_at, hidden_at, article_id, work_id, works!questions_work_id_fkey(id, title, slug), ' + ARTICLE
      + ', question_cases(reason, hidden_at, ruling, ruling_note, ruling_told_at, ended_at)')
    .eq('member_id', memberId).order('id', { ascending: false });
  if (error) throw new Error(error.message);
  return data.map((q) => {
    const a = q.articles, w = q.works || (a && a.works), at = spot(q, a && a.body);
    const held = q.hidden_at ? q.question_cases.filter((c) => !c.ended_at && c.hidden_at) : [];
    return { id: q.id, body: q.body, at: dateOf(q.created_at), withdrawn: !!q.withdrawn_at, work: w ? { id: w.id, title: w.title, slug: w.slug } : null,
      article: a ? { title: a.title, slug: a.slug, up: a.status === 'published' } : null,
      // 내 것이므로 빠진 문장도 보여 준다. lost면 지금 글에는 없다는 뜻이다.
      quote: q.quote, lost: !!q.quote && !at, anchor: at ? at.anchor : null,
      hidden: held.map((c) => ({ reason: c.reason, since: dateOf(c.hidden_at), against: c.ruling === 'against', note: c.ruling_note, told: dateOf(c.ruling_told_at) })) };
  }).filter((q) => !workId || (q.work && q.work.id === workId));
}

export default async (req) => {
  if (process.env.QUESTIONS_OPEN !== 'yes' || req.method !== 'POST') return new Response('Not Found', { status: 404 });
  let body;
  try { body = await req.json(); } catch (e) { return fail('bad body'); }
  const who = await whoIs(supabase, body && body.token);
  if (!who.ok) return fail(who.reason);
  if (who.member.status !== 'keyholder') return fail('not keyholder');
  const me = who.member.id;

  try {
    // ── 작품 페이지나 글 하나의 물음 ──
    if (body.action === 'get') {
      const work = idOf(body.work_id), article = idOf(body.article_id);
      if (!work === !article) return fail('bad place');
      const [board, sent, my] = await Promise.all([
        supabase.from('question_board').select('id, member_id, nickname, body, work_id, article_id, anchor_id, start_offset, end_offset, quote').eq(work ? 'work_id' : 'article_id', work || article),
        supabase.from('question_reports').select('question_id').eq('reporter_id', me),
        work ? mine(me, work) : [],
      ]);
      for (const r of [board, sent]) if (r.error) return fail(r.error.message);
      const ids = [...new Set(board.data.map((q) => q.article_id).filter(Boolean))];
      const arts = ids.length ? await supabase.from('articles').select('id, title, slug, body').in('id', ids) : { data: [] };
      if (arts.error) return fail(arts.error.message);
      const artOf = new Map(arts.data.map((a) => [a.id, a])), reported = new Set(sent.data.map((r) => r.question_id));
      return json({ status: 'ok', mine: my, questions: board.data.map((q) => {
        const a = artOf.get(q.article_id);
        return { id: q.id, who: q.nickname, body: q.body, mine: q.member_id === me, reported: reported.has(q.id),
          article: a ? { id: a.id, title: a.title, slug: a.slug } : null, spot: spot(q, a && a.body) };
      }) });
    }

    // ── 가방의 "던진 물음" ──
    if (body.action === 'mine') return json({ status: 'ok', mine: await mine(me) });

    // ── 던진다 ──
    if (body.action === 'ask') {
      const text = tidy(body.body), quote = body.quote == null ? null : tidy(body.quote);
      const work = idOf(body.work_id), article = idOf(body.article_id);
      if (!work === !article || (quote != null && !article)) return fail('bad place');
      if (!text) return fail('empty');
      if (lengthOf(text) > ASK_LENGTH) return fail('too long');
      const { data: on, error } = work
        ? await supabase.from('works').select('category').eq('id', work).maybeSingle()
        : await supabase.from('articles').select('body, works(category)').eq('id', article).eq('status', 'published').maybeSingle();
      if (error) return fail(error.message);
      const kind = on && (work ? on.category : on.works && on.works.category);
      if (!KINDS.includes(kind)) return fail('no work');
      const start = Number(body.start), end = Number(body.end), anchor = String(body.anchor || '');
      if (quote != null) {
        if (!quote || lengthOf(quote) > QUOTE_LENGTH) return fail('bad quote');
        if (!Number.isInteger(start) || !Number.isInteger(end) || end <= start || !isThere(on.body, { anchor, start, quote })) return fail('bad quote');
      }
      const { data: id, error: no } = await supabase.rpc('ask_question', { p_member: me, p_work: work, p_article: article,
        p_anchor: quote ? anchor : null, p_start: quote ? start : null, p_end: quote ? end : null, p_quote: quote, p_body: text, p_max: ASK_MAX });
      return no ? fail(no.message) : json({ status: 'ok', id });
    }

    // ── 거둔다 ── 남에게서 사라지고 가방에는 남는다.
    if (body.action === 'withdraw') {
      const { data, error } = await supabase.from('questions').update({ withdrawn_at: new Date().toISOString() })
        .eq('id', idOf(body.id)).eq('member_id', me).is('withdrawn_at', null).select('id');
      return error ? fail(error.message) : json({ status: data.length ? 'ok' : 'stale' });
    }

    // ── 버린다 ── 거둔 것만.
    if (body.action === 'discard') {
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
