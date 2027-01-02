// 내 방의 짧은 글 — 서버에서 받은 것을 선반·책상·가방에 나눠 주고, 셋 사이의 일을 잇는다.
// 선반의 모양은 shelf.js, 책상 앞에 앉아 쓰는 일은 desk.js, 규칙은 netlify/functions/_writing.mjs.
// ★방의 다른 것(액자·지도·가방의 담긴 것)과 따로 부른다. 여기가 실패해도 방은 그대로 열린다.
import { el, btn, namer, noteNodes } from './pieces.js';
import { mountShelf } from './shelf.js';
import { mountDesk } from './desk.js';

// 화면에 뜨는 말 — 하게체. 앨리의 방 문구 표 그대로다(12-29 확정). 책상 쪽 문구는 desk.js, 선반 쪽은 shelf.js에 있다.
const T = {
  raiseTitle: '무엇을 올려 보겠나?',
  // 글을 누르면 바로 올라가므로 그 전에 알린다 [운영자, 12-29]. "운영자"라는 낱말은 바뀔 수 있다 — 여기 한 곳만 고친다.
  raiseNote: '선반에 올린 글은 운영자가 읽네. 너머에 싣고 싶은 글이 있으면 먼저 자네에게 묻지.',
  raiseNone: ['가방에 올릴 글이 없네.', '책상에서 쓴 글만 올릴 수 있지.'],
  back: '물러난다',
  edit: '고친다', discard: '버린다', keep: '그냥 둔다',
  sure: '정말 버리겠나?', noUndo: '되돌릴 수 없지.',
  lowered: '가방으로 돌아갔네.', discarded: '버렸네.',
  stale: '다른 곳에서 먼저 바뀌었네. 바뀐 대로 가져왔지.',
  failed: '무언가 어긋났네.', lost: '거미가 길을 잃었군.',   // 공통 오류 세트
  paused: '지금은 새 글을 올릴 수 없네. 까닭은 편지로 보냈네.',   // 운영자가 잠시 멈춘 회원에게만 [제이크 임시]
  inBundle: (names) => names + '에 들어 있네. 그 글에서 먼저 빼게.',
  where: (name, shelf) => (shelf ? '선반' : '가방') + '의 「' + name + '」',
};

export function mountWriting({ call, primeToken, isRolling, fit, draw, root, shelfBox, bagBox, deskBtn, dk, layer, say }) {
  let data = { works: [], kept: [], shelf: [], bag: [], drafts: [], unread: true };   // unread: 한 번도 못 받았다 — "담은 것이 없소"라고 잘못 말하지 않게
  let keptMap = new Map();
  let busy = false, owed = false;        // owed: 책상에 앉아 있는 동안 밀린 선반 그리기
  const keptOf = (id) => keptMap.get(id);
  const { nameOf, rootOf } = namer(keptOf);

  let hush = 0;
  const tell = (t) => { say.textContent = t; say.classList.add('on'); clearTimeout(hush); hush = setTimeout(() => say.classList.remove('on'), 3200); };

  const shelf = mountShelf({ box: shelfBox, fit, draw, keptOf, nameOf, on: {
    raise: () => pickToRaise(),
    edit: (p) => desk.sit(p),
    lower: (p) => act('lower', p, T.lowered).then((ok) => { if (ok) shelf.focusSlot(); }),
  } });
  const desk = mountDesk({ dk, deskBtn, root, call, primeToken, isRolling, fit, draw, tell, keptOf, nameOf, rootOf,
    data: () => data, refresh, onLeave: () => { if (owed) { owed = false; shelf.set(data.shelf); } },
    focusPiece: (id) => shelf.cell(id) || bagBox.querySelector('[data-id="' + id + '"] button') });

  // 서버에서 새로 받는다. 못 받으면 지금 보이는 것을 그대로 두고 false를 준다.
  // 부름이 겹치면 늦게 떠난 것만 쓴다 — 먼저 떠난 답이 늦게 와서 새 것을 덮지 않게.
  let turn = 0;
  async function refresh(freshId) {
    const mine = ++turn, stamp = desk.stamp();
    let r = null;
    try { r = await call({ action: 'get' }); } catch (e) { r = null; }
    if (mine !== turn) return true;
    if (!r || r.status !== 'ok') { shelf.say(r ? T.failed : T.lost); return false; }
    keptMap = new Map(r.kept.map((k) => [k.item, k]));
    const works = new Map(r.works.map((w) => [w.id, w.title]));
    r.drafts = r.drafts.map((d) => ({ id: d.id, rev: d.rev, bundle: d.bundle, at: d.at, kept: d.kept, ...tidyDraft(d.live, works, r) }));
    data = r;
    await desk.recover();                // 창이 갑자기 닫혀 못 남긴 글이 있으면 먼저 옮긴다. 없으면 바로 지나간다
    if (mine !== turn) return true;
    if (desk.sitting()) owed = true; else shelf.set(r.shelf, freshId);
    drawBag();
    desk.refreshed(stamp);
    return true;
  }
  // 쓰던 글은 번호만 적어 둔다. 그 사이 가방에서 뺀 담은 것은 여기서 빠진다.
  function tidyDraft(live, works, r) {
    const old = live.work && [...r.shelf, ...r.bag].find((p) => p.work === live.work);
    const items = (live.items || []).filter((i) => keptMap.has(i));
    return { title: live.title || '', note: live.note || '', items, work: live.work || null,
      workTitle: live.work ? works.get(live.work) || (old && old.workTitle) || '' : '', missing: (live.items || []).length - items.length };
  }

  async function act(action, p, done) {
    if (busy) return false;
    busy = true;
    let r = null;
    try { r = await call({ action, bundle_id: p.id }); } catch (e) { r = null; }
    if (r && (r.status === 'ok' || r.status === 'stale')) await refresh(action === 'raise' ? p.id : undefined);
    busy = false;
    const ok = !!r && r.status === 'ok';
    if (!ok) tell(!r ? T.lost : r.status === 'stale' ? T.stale : r.status === 'paused' ? T.paused : T.failed); else if (done) tell(done);
    return ok;
  }

  // ── 올릴 글을 고르는 엽서 창 — 액자에 걸 것을 고르는 창과 같은 모양이다(「내 방 설계」 §5-A). ──
  function pickToRaise() {
    if (isRolling()) return;
    const rest = [...root.children].filter((n) => n !== layer);
    const shut = () => { layer.hidden = true; layer.replaceChildren(); layer.onclick = layer.onkeydown = null; rest.forEach((n) => { n.inert = false; }); };
    const off = () => { shut(); shelf.focusSlot(); };
    const title = el('h3', 'pc-title', T.raiseTitle); title.tabIndex = -1;
    const list = data.bag.length
      ? el('ul', 'pc-list', ...data.bag.map((p) => el('li', '', btn('pc-pick', async () => {
        shut();
        if (await act('raise', p)) { const c = shelf.cell(p.id); if (c) c.focus({ preventScroll: true }); }
      }, el('span', 'nm', nameOf(p)), el('span', 'rt', rootOf(p))))))
      : el('p', 'pc-note', T.raiseNone[0], el('small', '', T.raiseNone[1]));
    const card = el('div', 'pc pc-raise', title, data.bag.length ? el('p', 'pc-note', T.raiseNote) : null, list, el('div', 'pc-row', btn('pc-btn', off, T.back)));
    card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-label', T.raiseTitle);
    layer.replaceChildren(card); layer.hidden = false; rest.forEach((n) => { n.inert = true; });
    layer.onclick = (e) => { if (e.target === layer) off(); };
    layer.onkeydown = (e) => { if (e.key === 'Escape') off(); };
    title.focus({ preventScroll: true });
  }

  // ── 가방에 든 글 — 담은 것 목록 위에 따로 놓는다. 없으면 아무것도 안 띄운다. ──
  function drawBag() {
    bagBox.replaceChildren(...(data.bag.length ? [el('ul', 'bg', ...data.bag.map((p) => {
      const li = el('li', '');
      li.dataset.id = p.id;
      if (p.title.trim()) li.append(el('h3', '', p.title.trim()));
      p.items.map(keptOf).filter(Boolean).forEach((k) => li.append(el('p', '', k.text, el('small', '', k.from))));
      if (p.work) li.append(el('small', '', p.workTitle));
      li.append(el('div', '', ...noteNodes(p.note)));
      const line = el('div', 'do');
      const plain = () => line.replaceChildren(btn('pc-btn', () => desk.sit(p), T.edit), btn('pc-btn', ask, T.discard));
      // 버리면 되돌릴 수 없으니 한 번 묻는다. 두 번 연달아 눌러 버려지지 않게 처음 누른 자리에는 "그냥 둔다"가 온다.
      const ask = () => {
        const no = btn('pc-btn', () => { plain(); line.lastElementChild.focus({ preventScroll: true }); }, T.keep);
        line.replaceChildren(el('p', '', T.sure, el('small', '', T.noUndo)), btn('pc-btn', () => act('discard', p, T.discarded), T.discard), no);
        no.focus({ preventScroll: true });
      };
      plain();
      li.append(line);
      return li;
    }))] : []));
  }

  // 다른 기기에서 쓰고 돌아왔을 때 — 폰은 창을 안 닫고 화면만 끄므로, 다시 켜면 옛 글이 보인다.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !busy) refresh(); });

  return {
    refresh,
    // 거울 — 남에게는 쓰던 글도, 올리는 자리도 없다. 고친다·내린다는 CSS(.room.is-mirror)가 숨긴다.
    setMirror(on) { shelf.setMirror(on); desk.setMirror(on); },
    // 가방에서 담은 것을 빼려다 막혔을 때 어느 글에 들어 있는지 말해 준다.
    whereIs(ids) {
      const names = [...data.shelf, ...data.bag].filter((p) => (ids || []).includes(p.id)).map((p) => T.where(nameOf(p), p.shelf));
      return T.inBundle(names.length ? names.join(', ') : '다른 글');
    },
  };
}
