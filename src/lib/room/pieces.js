// 내 방의 짧은 글 — 선반·책상·가방이 함께 쓰는 작은 것들.
// 글의 모양과 글자 수는 서버와 한 파일을 쓴다(netlify/functions/_writing.mjs). 여기에 규칙을 또 적지 않는다.
import { readNote, blockText, noteText } from '../../../netlify/functions/_writing.mjs';

export const el = (tag, cls, ...kids) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...kids.filter((k) => k != null));
  return e;
};
export const btn = (cls, fn, ...kids) => {
  const b = el('button', cls, ...kids);
  b.type = 'button';
  b.addEventListener('click', fn);
  return b;
};
export const still = matchMedia('(prefers-reduced-motion: reduce)');

const NUMS = ['', '하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
export const many = (n) => NUMS[n] || n + '개';
const ORDER = ['', '첫째', '둘째', '셋째', '넷째', '다섯째', '여섯째', '일곱째', '여덟째', '아홉째', '열째'];
export const nth = (n) => ORDER[n] || n + '번째';

// 저장된 글을 요소로 짓는다. ★HTML로 꽂지 않는다 — 까닭은 _writing.mjs의 readNote에 있다.
export function noteNodes(note) {
  return (readNote(note) || []).map((block) => el(block.q ? 'blockquote' : 'p', '', ...block.runs.map((r) => {
    if (r.br) return el('br');
    let n = document.createTextNode(r.t);
    if (r.i) n = el('i', '', n);
    if (r.b) n = el('b', '', n);
    return n;
  })));
}

// 글 하나(piece)의 모양: { title, note, items: [담은 것의 번호], work: 작품 번호 또는 null, workTitle }
// 담은 것의 번호는 방의 물건(room_items) 번호다. 문장은 keptOf로 찾는다.
export const bodyOf = (p) => ({ title: p.title, note: p.note, items: p.work ? [] : p.items.slice(), work: p.work || null });
export const same = (a, b) => JSON.stringify(bodyOf(a)) === JSON.stringify(bodyOf(b));
export const wrote = (p) => !!(p.title.trim() || noteText(p.note));

export function namer(keptOf) {
  const firstKept = (p) => { const k = p.items.length ? keptOf(p.items[0]) : null; return k ? k.text : ''; };
  return {
    // 부르는 이름 — 제목, 없으면 글의 첫 줄, 글도 없으면 담은 문장.
    nameOf: (p) => p.title.trim() || ((readNote(p.note) || []).map(blockText).find((t) => t.trim()) || '').trim() || firstKept(p) || p.workTitle || '이름 없는 글',
    // 어디서 온 글인가 — 작품 이름.
    rootOf: (p) => {
      if (p.work) return p.workTitle;
      const k = p.items.length ? keptOf(p.items[0]) : null;
      return (k ? k.from : '') + (p.items.length > 1 ? ' 외 ' + many(p.items.length - 1) : '');
    },
  };
}
