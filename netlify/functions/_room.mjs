// 방 서버(room.js)와 글 서버(writing.js)가 함께 쓰는 받침 — 회원 확인, 방 얻기, 자리 옮기기.
// ★12-27에 room.js에서 글자 그대로 떼어 왔다. 바뀐 것은 supabase를 받아 쓴다는 것뿐이다.
//   베껴 두지 않은 까닭: 자리를 옮기면 가방 출입(room_stash)과 이력(room_history)이 함께 적혀야 하는데,
//   두 벌이면 한쪽만 고치는 날 기록이 갈라진다.

// 토큰 → 회원. keyholder만 방을 갖는다.
export async function whoIs(supabase, token) {
  if (!token) return { ok: false, reason: 'no token' };
  const { data: u, error: uErr } = await supabase.auth.getUser(token);
  if (uErr || !u || !u.user) return { ok: false, reason: 'invalid session' };
  const { data: m } = await supabase
    .from('members').select('id, nickname, status, created_at').eq('email', u.user.email).maybeSingle();
  if (!m) return { ok: false, reason: 'no member' };
  return { ok: true, member: m };
}

// 방을 얻는다. 없으면 만든다.
export async function ensureRoom(supabase, memberId) {
  const { data: got } = await supabase
    .from('rooms').select('*').eq('member_id', memberId).maybeSingle();
  if (got) return { room: got, created: false };

  const { data: made, error } = await supabase
    .from('rooms').insert({ member_id: memberId }).select().maybeSingle();
  if (error) return { error: error.message };
  return { room: made, created: true };
}

// ★자리 옮기기 — 지금 자리(room_items)와 가방 출입(room_stash)·이력(room_history)을 함께 적는다.
//   move와 액자(걸기·내리기)가 이 한 길을 쓴다 — 기록 방식이 둘로 갈라지지 않게.
//   payload를 undefined로 넘기면 건드리지 않는다(move는 딸린 값을 모른다).
export async function place(supabase, room, item, face, slot, payload) {
  const patch = { face: face, slot: (slot == null ? null : slot), updated_at: new Date().toISOString() };
  if (payload !== undefined) patch.payload = payload;
  const { error } = await supabase.from('room_items').update(patch).eq('id', item.id);
  if (error) return { error: error.message };

  // 짐 가방 출입 기록 — room_items가 '지금 어디', room_stash가 '언제 들고 났나'.
  if (item.face !== 'bottom' && face === 'bottom') {
    await supabase.from('room_stash').insert({
      room_id: room.id, item_id: item.id, kind: item.kind, target_id: item.target_id,
    });
  } else if (item.face === 'bottom' && face !== 'bottom') {
    const { data: open } = await supabase.from('room_stash')
      .select('id').eq('item_id', item.id).is('left_at', null)
      .order('id', { ascending: false }).limit(1).maybeSingle();
    if (open) {
      await supabase.from('room_stash')
        .update({ left_at: new Date().toISOString() }).eq('id', open.id);
    }
  }

  // 이력 — 지금 상태와 따로 둔다. 사용자에게 보이지 않는다.
  // ※누르고 취소한 것은 적지 않는다 — 그것은 로그가 아니라 감시다(마틴).
  await supabase.from('room_history').insert({
    room_id: room.id, item_kind: item.kind, target_id: item.target_id,
    face: face, slot: (slot == null ? null : slot), action: 'moved',
  });
  return { ok: true };
}
