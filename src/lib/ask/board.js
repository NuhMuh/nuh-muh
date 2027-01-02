// 작품 페이지의 "이 이야기에 던진 물음".
// ★차례: 열 때마다 섞는다 [운영자 승인, 01-02]. 너머가 골라 앞세우지 않는다. 방금 던진 내 물음만 그때 맨 앞이다.
//   글에 다녀오는 동안에는 그대로 둔다. 보던 쪽지가 사라지면 길을 잃는다. 차례는 방문 기록(history)의 이 자리에
//   적어 둔다. 브라우저 저장소에는 두지 않는다(함정 §21).
// ★다른 회원에게 가려진 물음은 자리도 없다. 서버가 처음부터 보내지 않는다.
import { el, btn, call, onReturn, still } from './common.js';
import { BOARD as T, FAILED, LOST } from './words.js';
import { report } from './report.js';

const FIRST = 6;   // 처음 보이는 쪽지 [앨리 잠정]
const dots = () => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 20 4'); s.setAttribute('width', '16'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(s.namespaceURI, 'path');
  for (const [k, v] of Object.entries({ d: 'M2 2h.01M10 2h.01M18 2h.01', stroke: 'currentColor', 'stroke-width': '2.6', 'stroke-linecap': 'round' })) p.setAttribute(k, v);
  s.append(p);
  return s;
};
const shuffled = (list) => {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; }
  return a;
};

export async function mountBoard(box, workId) {
  // 주소 끝의 #new-12는 방금 던진 것, #q-12는 가방에서 찾아온 것.
  const hash = location.hash.match(/^#(new|q)-(\d+)$/), target = hash ? Number(hash[2]) : null;
  const back = !hash && history.state?.asks;
  let order = back ? back.order : null, open = back ? back.open : false, items = new Map(), nickname = '';
  let seek = hash && hash[1] === 'q' ? target : null, fresh = hash && hash[1] === 'new' ? target : null;

  const notes = el('div', 'aq-cols'), say = el('p', 'aq-say');
  const head = el('h2', '', T.title), more = btn('aq-more', () => { open = true; draw(); }, T.more);
  say.setAttribute('role', 'status'); head.tabIndex = -1;

  async function load() {
    const r = await call({ action: 'get', work_id: workId });
    if (r && (r.status === 'closed' || r.detail === 'not keyholder')) { box.hidden = true; return false; }
    if (!r || r.status !== 'ok') {
      if (items.size) return false;   // 보이던 것이 있으면 그대로 둔다
      box.replaceChildren(head, el('p', 'aq-none', r ? FAILED : LOST), btn('aq-more', () => load(), T.again));
      box.hidden = false;
      return false;
    }
    nickname = r.nickname;
    items = new Map([...r.mine.map((q) => [q.id, { ...q, who: nickname, kind: 'mine' }]),
      ...r.questions.filter((q) => !q.mine).map((q) => [q.id, { ...q, kind: 'other' }]), ...r.veiled.map((id) => [id, { id, kind: 'veil' }])]);
    // 있던 차례는 지키고, 처음 보는 것은 내 것이면 앞에 남의 것이면 뒤에 놓는다.
    const known = (order || []).filter((id) => items.has(id)), rest = shuffled([...items.keys()].filter((id) => !known.includes(id)));
    order = order ? [...rest.filter((id) => items.get(id).kind === 'mine'), ...known, ...rest.filter((id) => items.get(id).kind !== 'mine')] : rest;
    if (fresh && items.has(fresh)) order = [fresh, ...order.filter((id) => id !== fresh)];
    box.replaceChildren(head, notes, more, say);
    box.hidden = false;
    draw();
    return true;
  }

  function note(q) {
    if (q.kind === 'veil') return el('div', 'aq-note aq-veil', T.veil);
    const n = el('div', 'aq-note' + (q.hidden?.length ? ' aq-auth' : '') + (q.id === fresh ? ' aq-new' : '') + (q.id === seek ? ' aq-here' : ''));
    n.dataset.id = q.id;
    if (q.article) { const a = el('a', '', q.article.title); a.href = '/' + q.article.slug; n.append(el('p', 'aq-from', a)); }
    n.append(el('p', 'aq-t', q.body), el('p', 'aq-n', q.who));
    if (q.kind === 'other') {
      if (q.reported) n.append(el('span', 'aq-told', T.reported));
      else {
        const b = btn('aq-dots', () => report(q, (result) => {
          if (result === 'hidden') items.set(q.id, { id: q.id, kind: 'veil' });
          else if (result === 'gone') items.delete(q.id);
          else q.reported = true;
          draw();
        }), dots());
        b.setAttribute('aria-label', T.reportThis);
        n.append(b);
      }
      return n;
    }
    for (const h of q.hidden) n.append(el('p', 'aq-st', ...T.hidden(h).filter(Boolean).flatMap((line, i) => (i ? [el('br'), line] : [line]))));
    if (q.hidden.length) n.append(el('p', 'aq-st', T.sayTo[0], el('span', 'aq-nb', T.sayTo[1]), T.sayTo[2]));
    const off = btn('aq-off', async () => {
      if (off.disabled) return;
      off.disabled = true; off.textContent = T.withdrawing;
      const r = await call({ action: 'withdraw', id: q.id });
      if (!r || r.status === 'error' || r.status === 'closed') { off.disabled = false; off.textContent = T.withdraw; say.textContent = r ? FAILED : LOST; return; }
      items.delete(q.id); draw(); say.textContent = T.withdrawn;
      head.focus({ preventScroll: true });
    }, T.withdraw);
    n.append(off);
    return n;
  }

  function draw() {
    const all = order.filter((id) => items.has(id)).map((id) => items.get(id));
    if (!all.length) { notes.replaceChildren(el('p', 'aq-none', T.none, el('br'), T.noneHow)); more.hidden = true; return; }
    if (seek && all.findIndex((q) => q.id === seek) >= FIRST) open = true;
    // 두 줄에 나눠 꽂는다. 글자 수로 높이를 어림해 낮은 쪽에 놓는다.
    const high = [0, 1], cols = [el('ul'), el('ul')];
    (open ? all : all.slice(0, FIRST)).forEach((q) => {
      const c = high[0] <= high[1] ? 0 : 1;
      high[c] += 3 + Math.ceil((q.body || T.veil).length / 10) + (q.article ? 2 : 0) + (q.kind === 'mine' ? 2 + 8 * q.hidden.length : 0);
      cols[c].append(el('li', '', note(q)));
    });
    notes.replaceChildren(...cols);
    more.hidden = open || all.length <= FIRST;
  }

  if (!(await load())) { onReturn(load); return; }
  if (hash) {
    const n = fresh ? box : notes.querySelector('.aq-here');
    if (n) n.scrollIntoView({ block: fresh ? 'start' : 'center', behavior: still.matches ? 'auto' : 'smooth' });
    history.replaceState(history.state, '', location.pathname + location.search);   // 새로 고칠 때 또 찾아가지 않게
    fresh = null;   // 이미 그린 쪽지는 그대로 두고, 다음에 그릴 때부터 보통 쪽지다
  } else if (back && scrollY < back.y) scrollTo(0, back.y);   // 물음이 늦게 와서 브라우저가 보던 자리까지 못 내려갔을 때
  addEventListener('pagehide', () => history.replaceState({ ...history.state, asks: { order, open, y: scrollY } }, ''));
  onReturn(load);
}
