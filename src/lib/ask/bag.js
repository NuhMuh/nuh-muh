// 가방의 "던진 물음"과 거둔 물음.
// 거둔 물음은 나만 보는 쪽(담은 문장 위)에, 던진 물음은 선 아래에 따로 둔다. 가방의 "여기 둔 것은 남에게 보이지 않네"가
// 던진 물음까지 덮는 말로 읽히면 틀리기 때문이다 [앨리]. 누가 보는지는 여기서 말하지 않는다 [운영자, 01-02].
// ★방과 따로 부른다. 실패해도 방은 그대로 열린다.
import { el, btn, call, onReturn } from './common.js';
import { BAG as T } from './words.js';

export function mountBag(stash) {
  const private_ = el('div', 'aq-kept'), thrown = el('section', 'aq-thrown');
  stash.before(private_); stash.after(thrown);
  let mine = [];

  async function load() {
    const r = await call({ action: 'mine' });
    if (r && r.status === 'ok') { mine = r.mine; draw(); }
    else if (!r && !mine.length) thrown.replaceChildren();   // 못 읽었으면 아무 말도 하지 않는다. 없다고 하면 틀린 말이 된다
  }
  // 두 일(거두기, 버리기)이 같은 길을 간다. stale은 다른 곳에서 먼저 한 것이라 새로 읽기만 하면 된다.
  async function act(action, q, button, doing, say) {
    if (button.disabled) return;
    const label = button.textContent;
    button.disabled = true; button.textContent = doing;
    const r = await call({ action, id: q.id });
    if (r && (r.status === 'ok' || r.status === 'stale')) {
      if (action === 'withdraw') q.withdrawn = true; else mine = mine.filter((x) => x !== q);
      draw();
      if (r.status === 'stale') load();
      return;
    }
    button.disabled = false; button.textContent = label; say.textContent = r ? T.failed : T.lost;
  }
  const status = () => { const s = el('p', 'aq-why'); s.setAttribute('role', 'status'); return s; };

  function draw() {
    private_.replaceChildren(...mine.filter((q) => q.withdrawn).map((q) => {
      const say = status(), foot = el('div', 'aq-kp-foot'), name = el('small', '', T.from(q.work && q.work.title));
      const plain = () => foot.replaceChildren(name, btn('', ask, T.discard));
      // 되돌릴 수 없으니 한 번 묻는다. 두 번 연달아 눌러 버려지지 않게 처음 누른 자리에는 "그냥 둔다"가 온다.
      const ask = () => {
        const no = btn('', () => { plain(); foot.lastElementChild.focus({ preventScroll: true }); }, T.keep);
        const yes = btn('', () => act('discard', q, yes, T.discarding, say), T.discard);
        foot.replaceChildren(el('small', 'aq-sure', T.sure), no, yes);
        no.focus({ preventScroll: true });
      };
      plain();
      return el('div', 'aq-kp', el('p', '', q.body), foot, say);
    }));
    const live = mine.filter((q) => !q.withdrawn);
    thrown.replaceChildren(...(live.length ? [el('h3', '', T.title), el('div', 'aq-grid', ...live.map((q) => {
      const down = q.article && !q.article.up, say = status();
      const from = el('span', 'aq-from', q.work ? el('b', '', q.work.title) : null, q.article ? ' ' + q.article.title : null, down ? el('br') : null, down ? T.down : null);
      // 내려간 글의 물음은 작품 페이지에도 없으므로 갈 곳이 없다.
      const face = el(down || !q.work ? 'div' : 'a', 'aq-see', from, el('span', 'aq-t', q.body));
      if (face.tagName === 'A') face.href = '/work/' + encodeURIComponent(q.work.slug) + '#q-' + q.id;
      const off = btn('aq-off', () => act('withdraw', q, off, T.withdrawing, say), T.withdraw);
      return el('div', 'aq-note' + (q.hidden.length ? ' aq-auth' : ''), face, ...q.hidden.map((h) => el('p', 'aq-st', T.hidden(h))), off, say);
    }))] : []));
  }
  load();
  onReturn(load);
}
