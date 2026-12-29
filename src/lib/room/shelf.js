// 내 방 — 만드는 벽의 선반. 카드가 널빤지에 서 있고, 누르면 널 아래로 종이가 내려와 글이 펼쳐진다.
// ★모양과 움직임은 운영자가 눌러 보고 받은 선반 모형 그대로다(「화면 설계」 §3-1, 12-27).
//   한 번에 한 칸만 펼친다. 맨 앞은 빈자리이고, 거기서 가방의 글을 불러 올린다.
// ★벽 높이는 방의 fit()만 정한다(함정 §38-1). 펼치는 동안 매 순간 fit()을 부르고 여기서 높이를 따로 주지 않는다.
import { el, btn, noteNodes, still } from './pieces.js';
import { noteText } from '../../../netlify/functions/_writing.mjs';

const T = {
  slot: '올린다',
  slotLabel: '빈자리. 올릴 글을 고르게',
  edit: '고친다',
  lower: '내린다',
  gone: '담은 것이 사라졌네. 원래 글이 지워진 모양이네.',
};
const CLOSED = 15;   // 접힌 자리 높이 — 까치발이 내려온 만큼(CSS .sh-drop과 같은 값)

export function mountShelf({ box, fit, draw, keptOf, nameOf, on }) {
  let pieces = [], cols = 0, mirror = false, ready = false;
  let open = null;      // 펼친 칸의 번호. 글 자료는 서버에서 새로 받을 때마다 바뀌므로 번호로 기억한다.
  let settle = null;    // 움직이는 중이면 그 움직임을 바로 끝내는 함수

  const kindOf = (p) => (p.work ? 'free' : noteText(p.note) ? 'both' : 'keep');
  const btnOf = (id) => [...box.querySelectorAll('.cell')].find((b) => b.piece.id === id);
  const dropOf = (b) => b.closest('.sh-row').lastElementChild;

  function sheetOf(p, cut) {
    const s = el('div', 'sheet');
    // 카드에서 다 보인 제목은 되풀이하지 않는다. 잘렸을 때만 종이 맨 위에 처음부터 끝까지 적는다.
    if (p.title && cut) s.append(el('h3', '', p.title));
    const kept = p.items.map(keptOf).filter(Boolean);
    kept.forEach((k) => s.append(el('div', 'kept', k.text, el('span', 'src', k.from))));
    if (!p.work && !kept.length) s.append(el('p', 'about', T.gone));   // 너머의 글이 지워지면 담은 것도 지워진다
    if (p.work) s.append(el('p', 'about', p.workTitle));
    noteNodes(p.note).forEach((n) => { if (n.nodeName === 'P') n.className = 'note'; s.append(n); });
    s.append(el('div', 'do', btn('pc-btn', () => on.edit(p), T.edit), btn('pc-btn', () => on.lower(p), T.lower)));
    return s;
  }
  function fill(b) {
    const line = b.querySelector('.line');
    const sheet = sheetOf(b.piece, line.scrollHeight > line.clientHeight + 1);
    sheet.id = 'sheet';
    dropOf(b).replaceChildren(sheet);
    return sheet;
  }
  function mark() {
    box.querySelectorAll('.cell').forEach((b) => {
      const mine = b.piece.id === open;
      b.setAttribute('aria-expanded', mine);
      if (mine) b.setAttribute('aria-controls', 'sheet'); else b.removeAttribute('aria-controls');
    });
  }

  function render(freshId) {
    if (settle) settle();
    if (!ready || !cols) return;
    // 거울에 비친 방에는 빈자리가 없다 — 올리는 것은 주인만 한다.
    const list = mirror ? pieces.slice() : [null, ...pieces];
    if (!pieces.some((p) => p.id === open)) open = null;
    box.style.setProperty('--cols', cols);
    const rows = [];
    for (let i = 0; i < Math.max(list.length, 1); i += cols) {
      const cards = el('div', 'sh-cards');
      list.slice(i, i + cols).forEach((p) => {
        if (!p) {
          const s = btn('slot', () => on.raise(), T.slot);
          s.setAttribute('aria-label', T.slotLabel);
          cards.append(s);
          return;
        }
        const kind = kindOf(p);
        const b = btn('cell ' + kind + (kind === 'keep' ? '' : ' stand'), () => toggle(b));
        b.piece = p;
        // 기울기는 글에 붙인다 — 자리에 붙이면 새 칸이 올라올 때마다 있던 쪽지가 고개를 바꾼다.
        if (p.id % 4 === 0) b.classList.add('alt');
        if (p.id === freshId) b.classList.add('fresh');
        if (kind === 'both') b.append(el('span', 'tuck'));
        b.append(el('span', 'face', el('span', 'line', nameOf(p))));
        cards.append(b);
      });
      rows.push(el('div', 'sh-row', cards, el('div', 'sh-board'), el('div', 'sh-drop')));
    }
    box.replaceChildren(...rows);
    if (open) { const b = btnOf(open); fill(b); dropOf(b).style.height = 'auto'; }
    mark();
  }

  function toggle(b) {
    if (settle) settle();
    const was = open && btnOf(open);
    const opening = was !== b;
    const oldDrop = was && dropOf(was), newDrop = dropOf(b);
    const top0 = b.getBoundingClientRect().top;
    const oldFrom = oldDrop ? oldDrop.offsetHeight : 0;

    open = opening ? b.piece.id : null;
    const moves = [];                      // 높이가 바뀌는 자리들
    let top1 = top0;
    if (opening) {
      const sheet = fill(b);
      newDrop.style.height = 'auto';
      moves.push({ drop: newDrop, sheet, from: oldDrop === newDrop ? oldFrom : CLOSED, to: newDrop.offsetHeight });
      // 종이가 화면 아래로 잘리면 보이는 데까지 끌어올린다. 단 누른 카드는 화면 밖으로 안 나간다.
      const need = newDrop.getBoundingClientRect().bottom - b.getBoundingClientRect().top;
      top1 = Math.min(top0, Math.max(30, innerHeight - 64 - need));
    }
    if (oldDrop && !(opening && oldDrop === newDrop)) {
      moves.push({ drop: oldDrop, sheet: oldDrop.firstElementChild, from: oldFrom, to: CLOSED });
    }
    mark();

    const at = (e) => {
      moves.forEach((m) => {
        const h = m.from + (m.to - m.from) * e;
        m.drop.style.height = h + 'px';
        // 종이 아랫자락이 먼저 나온다 — 널 뒤에 있던 종이를 끌어내리는 모양.
        // 같은 널의 옆 칸으로 바꿀 때는 이미 나와 있는 종이라 길이만 바뀐다.
        const slide = m.from === CLOSED || m.to === CLOSED;
        m.sheet.style.transform = slide ? 'translateY(' + (h - Math.max(m.from, m.to)) + 'px)' : '';
      });
      // 위쪽 종이가 접히면 아래 것이 전부 딸려 올라간다. 누른 카드가 손가락 밑에서 달아나지 않게 스크롤로 되돌린다.
      fit();
      const slip = b.getBoundingClientRect().top - (top0 + (top1 - top0) * e);
      if (Math.abs(slip) > 0.5) scrollBy({ top: slip, behavior: 'instant' });
    };
    let raf = 0;
    settle = () => {
      cancelAnimationFrame(raf); settle = null;
      at(1);
      moves.forEach((m) => {
        if (m.to === CLOSED) { m.drop.replaceChildren(); m.drop.style.height = ''; }
        else { m.drop.style.height = 'auto'; m.sheet.style.transform = ''; }
      });
      fit(); draw();
    };
    if (still.matches) { settle(); return; }
    const DUR = 420, t0 = performance.now();
    at(0);
    (function step(now) {
      if (!settle) return;
      const k = Math.max(0, Math.min(1, (now - t0) / DUR));
      if (k >= 1) { settle(); return; }
      at(k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);   // 벽 굴림과 같은 곡선
      raf = requestAnimationFrame(step);
    })(t0);
  }

  // 널 하나에 서는 카드 수 — 넓으면 셋, 좁으면 둘(앨리 그림 그대로).
  new ResizeObserver(() => {
    const n = box.clientWidth >= 480 ? 3 : 2;
    if (n !== cols) { cols = n; render(); }
  }).observe(box);

  return {
    set(list, freshId) { pieces = list; ready = true; if (freshId) open = null; render(freshId); },
    setMirror(v) { mirror = v; render(); },
    close() { open = null; },
    say(text) { if (!ready) box.replaceChildren(el('p', 'blank', text)); },
    focusSlot() { const s = box.querySelector('.slot'); if (s) s.focus({ preventScroll: true }); },
    cell: (id) => btnOf(id),
  };
}
