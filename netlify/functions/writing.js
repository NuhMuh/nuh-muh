// 회원의 짧은 글 — 쓰던 글을 남기고, 다 쓴 글을 가방에 넣고, 선반에 올리고 내린다.
//
// ★방 서버(room.js)와 따로 둔다. 이 함수가 죽거나 표가 아직 없어도 액자·지도·가방은 열려야 한다.
// ★이름: 코드의 bundle은 "선반 칸"이다 — 표 이름(room_bundles)을 따랐다. 글 하나가 한 줄이다.
// ★글이 가방에 있는지 선반에 있는지는 room_items의 자리(face)가 말한다 — bottom이면 가방, back이면 만드는 벽의 선반.
//   담기와 같은 방식이다(「내 방 설계」 §2-3 "공개는 스위치가 아니라 자리다").
// ★발행소(save-article.js)와 아무것도 나누지 않는다(「내 방 설계」 §5-B-1).

import { createClient } from '@supabase/supabase-js';
import { whoIs, ensureRoom, place } from './_room.mjs';
import { readNote, noteText, whyNot, DRAFT_MAX } from './_writing.mjs';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY
);

const json = (obj) => new Response(JSON.stringify(obj), {
  status: 200, headers: { 'Content-Type': 'application/json' },
});
const fail = (detail) => json({ status: 'error', detail: detail });

const idOf = (v) => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : null; };

// 화면이 보낸 글을 정한 모양으로만 추린다. 모르는 칸은 버린다.
// ★넘치는 글도 여기서는 받는다 — 쓰던 글은 최대를 넘겨도 남아야 한다. 가방에 넣을 때 whyNot이 막는다.
function pieceOf(raw) {
  const p = raw && typeof raw === 'object' ? raw : {};
  const title = String(p.title || ''), note = String(p.note || '');
  if (title.length > DRAFT_MAX || note.length > DRAFT_MAX || !readNote(note)) return null;
  const work = p.work == null ? null : idOf(p.work);
  const items = Array.isArray(p.items) ? p.items.map(idOf) : [];
  if (p.work != null && !work) return null;
  if (items.includes(null) || new Set(items).size !== items.length) return null;
  if ((work != null) === (items.length > 0)) return null;
  return { title: title, note: note, work: work, items: items };
}

// 너머가 다룬 작품 — 소설 너머·영상 너머만(인물·소식은 작품이 아니다 — 「내 방 설계」 §5-B-1).
// 발행된 글이 붙은 것만 준다. 카드는 글을 임시 저장할 때 먼저 생기므로, 안 가리면 아직 안 낸 작품이 뜬다 [제이크 잠정].
async function worksToChoose() {
  const { data, error } = await supabase.from('works')
    .select('id, title, category, week, articles!inner(id)')
    .in('category', ['소설 너머', '영상 너머']).eq('articles.status', 'published')
    .order('week', { ascending: false });
  if (error) throw error;
  return (data || []).map((w) => ({ id: w.id, title: w.title, kind: w.category.replace(' 너머', '') }));
}

async function myBundle(room, id) {
  if (!id) return null;
  const { data } = await supabase.from('room_items').select('*')
    .eq('room_id', room.id).eq('kind', 'bundle').eq('target_id', id).maybeSingle();
  return data;
}

export default async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405, headers: { 'Content-Type': 'application/json' },
    });
  }
  let body;
  try { body = await req.json(); } catch (e) { return fail('bad body'); }

  const who = await whoIs(supabase, body.token);
  if (!who.ok) return fail(who.reason);
  // 담기(keep.js)와 같은 문턱이다.
  if (who.member.status !== 'keyholder') return fail('not keyholder');
  const r = await ensureRoom(supabase, who.member.id);
  if (r.error) return fail(r.error);
  const room = r.room;
  const now = new Date().toISOString();

  // ── 책상과 선반에 필요한 것을 한 번에 읽는다 ──
  if (!body.action || body.action === 'get') {
    let works;
    const [items, bundles, keeps, drafts] = await Promise.all([
      supabase.from('room_items').select('id, kind, target_id, face, payload').eq('room_id', room.id).in('kind', ['keep', 'bundle']),
      supabase.from('room_bundles').select('id, title, note, work_id, created_at, works(title), room_bundle_items(item_id, position)').eq('room_id', room.id),
      supabase.from('keeps').select('id, snapshot_text, created_at, works(title, week), articles(title)').eq('member_id', who.member.id),
      supabase.from('room_drafts').select('id, bundle_id, live, kept, rev, updated_at').eq('room_id', room.id).order('updated_at', { ascending: false }),
    ]);
    for (const q of [items, bundles, keeps, drafts]) if (q.error) return fail(q.error.message);
    try { works = await worksToChoose(); } catch (e) { return fail(e.message); }

    const keepOf = new Map(keeps.data.map((k) => [String(k.id), k]));
    const bundleOf = new Map(bundles.data.map((b) => [String(b.id), b]));
    const kept = [], pieces = [];
    items.data.forEach((i) => {
      if (i.kind === 'keep') {
        const k = keepOf.get(String(i.target_id));
        if (!k) return;
        // 이름은 작품 이름이다. 넘기에 안 붙은 글에서 담은 것은 작품이 없으므로 글 제목을 쓴다.
        kept.push({ item: i.id, text: k.snapshot_text, from: (k.works && k.works.title) || (k.articles && k.articles.title) || '',
          week: k.works ? k.works.week : null, at: k.created_at, hung: i.face !== 'bottom' });
      } else {
        const b = bundleOf.get(String(i.target_id));
        if (!b) return;
        pieces.push({ id: b.id, title: b.title || '', note: b.note || '', work: b.work_id, workTitle: b.works ? b.works.title : '',
          items: b.room_bundle_items.slice().sort((x, y) => x.position - y.position).map((x) => x.item_id),
          shelf: i.face === 'back', raised: (i.payload && i.payload.raised) || '', at: b.created_at });
      }
    });
    kept.sort((a, b) => (a.at < b.at ? 1 : -1));
    // 선반은 새로 올린 것이 맨 앞(§5-7), 가방은 새로 쓴 것이 맨 앞이다.
    const newest = (key) => (a, b) => (a[key] === b[key] ? b.id - a.id : (a[key] < b[key] ? 1 : -1));
    return json({ status: 'ok', room: room.id, works: works, kept: kept,
      shelf: pieces.filter((p) => p.shelf).sort(newest('raised')),
      bag: pieces.filter((p) => !p.shelf).sort(newest('at')),
      drafts: drafts.data.map((d) => ({ id: d.id, bundle: d.bundle_id, live: d.live, kept: d.kept, rev: d.rev, at: d.updated_at })) });
  }

  // ── 쓰던 글을 남긴다 ──
  // 저절로 저장될 때는 live만, "책상에 둔다"를 누르면(put) kept까지 적는다. 둘을 따로 두는 까닭은 표를 만든 SQL에 있다.
  // ★rev가 다르면 다른 기기에서 더 쓴 것이다. 덮지 않고 stale로 답한다 — 화면이 여기서 쓴 것을 따로 둔다.
  if (body.action === 'draft') {
    const p = pieceOf(body.piece);
    if (!p) return fail('bad piece');
    const row = { live: p, updated_at: now };
    if (body.put) row.kept = p;
    if (body.draft_id) {
      const { data, error } = await supabase.from('room_drafts')
        .update(Object.assign(row, { rev: Number(body.rev) + 1 }))
        .eq('id', idOf(body.draft_id)).eq('room_id', room.id).eq('rev', Number(body.rev)).select('id, rev').maybeSingle();
      if (error) return fail(error.message);
      return data ? json({ status: 'ok', id: data.id, rev: data.rev }) : json({ status: 'stale' });
    }
    if (body.bundle_id && !(await myBundle(room, idOf(body.bundle_id)))) return json({ status: 'stale' });
    const { data, error } = await supabase.from('room_drafts')
      .insert(Object.assign(row, { room_id: room.id, bundle_id: idOf(body.bundle_id) })).select('id, rev').maybeSingle();
    if (error && error.code === '23505') return json({ status: 'stale' });   // 다른 기기에서 이미 이 글을 고치고 있다
    if (error) return fail(error.message);
    return json({ status: 'ok', id: data.id, rev: data.rev });
  }

  // ── 쓰던 글을 버린다 ── rev가 다르면 이 화면이 못 본 글이므로 버리지 않는다.
  if (body.action === 'undraft') {
    const { data, error } = await supabase.from('room_drafts').delete()
      .eq('id', idOf(body.draft_id)).eq('room_id', room.id).eq('rev', Number(body.rev)).select('id');
    if (error) return fail(error.message);
    return json({ status: data.length ? 'ok' : 'stale' });
  }

  // ── 잠시 멈춘 회원 ── 새 글을 넣는 것과 선반에 올리는 것만 막는다(이용약관 9번). 쓰던 글은 남고, 있던 글은 고치고 내리고 버릴 수 있다.
  // ★표를 못 읽으면 멈추지 않은 것으로 본다. 이 표 하나 때문에 모두의 글쓰기가 서면 안 된다.
  if ((body.action === 'save' && !body.bundle_id) || body.action === 'raise') {
    const { data: stop } = await supabase.from('member_limits').select('until').eq('member_id', who.member.id).eq('kind', 'write').maybeSingle();
    if (stop && (!stop.until || Date.parse(stop.until) > Date.now())) return json({ status: 'paused' });
  }

  // ── 가방에 넣는다 / 고친 글로 바꾼다 ──
  // 자리는 안 건드린다. 선반에 있던 글이면 선반에서 그대로 바뀐다. 네 표를 한꺼번에 쓰는 일은 DB 함수가 한다.
  if (body.action === 'save') {
    const p = pieceOf(body.piece);
    if (!p) return fail('bad piece');
    const no = whyNot(p);
    if (no) return fail(no);
    const bundleId = idOf(body.bundle_id);
    if (body.bundle_id && !(await myBundle(room, bundleId))) return json({ status: 'stale' });
    if (p.work) {
      const { data: was } = bundleId ? await supabase.from('room_bundles').select('work_id').eq('id', bundleId).maybeSingle() : { data: null };
      // 전부터 붙어 있던 작품이면 그 뒤에 목록에서 빠졌어도 고칠 수 있어야 한다.
      if (!was || was.work_id !== p.work) {
        let works;
        try { works = await worksToChoose(); } catch (e) { return fail(e.message); }
        if (!works.some((w) => w.id === p.work)) return fail('not a work');
      }
    }
    const { data, error } = await supabase.rpc('save_bundle', {
      p_room: room.id, p_bundle: bundleId, p_title: p.title.trim() || null, p_note: noteText(p.note) ? p.note : null,
      p_work: p.work, p_items: p.items, p_draft: idOf(body.draft_id), p_rev: body.draft_id ? Number(body.rev) : null,
    });
    if (error) return error.message === 'stale draft' ? json({ status: 'stale' }) : fail(error.message);
    return json({ status: 'ok', id: data });
  }

  // ── 올린다 / 내린다 / 버린다 ──
  if (body.action === 'raise' || body.action === 'lower' || body.action === 'discard') {
    const item = await myBundle(room, idOf(body.bundle_id));
    if (!item) return json({ status: 'stale' });
    // 다른 기기에서 이미 옮겼으면 다시 옮기지 않는다 — 이력이 두 번 적힌다.
    if ((item.face === 'bottom') !== (body.action !== 'lower')) return json({ status: 'stale' });
    if (body.action === 'discard') {
      // 글을 먼저 지운다. 거꾸로 하다 끊기면 아무 데도 안 보이는 글이 담은 것을 붙잡고 있게 된다.
      const { error } = await supabase.from('room_bundles').delete().eq('id', item.target_id).eq('room_id', room.id);
      if (error) return fail(error.message);
      const { error: e2 } = await supabase.from('room_items').delete().eq('id', item.id);
      if (e2) return fail(e2.message);
      return json({ status: 'ok' });
    }
    // 올린 때를 적어 둔다 — 선반의 차례가 이것이다. 내리면 지운다.
    const done = body.action === 'raise'
      ? await place(supabase, room, item, 'back', null, { raised: now })
      : await place(supabase, room, item, 'bottom', null, null);
    if (done.error) return fail(done.error);
    return json({ status: 'ok' });
  }

  return fail('unknown action');
};
