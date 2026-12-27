// 회원의 짧은 글 — 글자 수와 글의 모양. ★화면과 서버가 이 파일 하나를 함께 읽는다.
//   화면: src/lib/room/desk.js·shelf.js / 서버: writing.js
//   숫자나 규칙을 바꿀 때는 여기만 고친다. 두 곳에 적으면 화면은 되는데 서버가 거절하는 날이 온다.
// ★서버 폴더에 둔 까닭: 방 서버가 한 번 부품을 못 불러와 방 전체가 멈춘 적이 있다(함정 D-11).
//   서버는 옆 파일을 부르는 이미 되는 길로 두고, 화면 쪽이 여기로 찾아온다.

// 글자 수의 최대 — 담은 것에 대한 글 / 담지 않고 쓰는 글(「내 방 설계」 §5-B-1). 숫자는 나중에 바뀐다 [운영자, 12-26].
export const MAX = { keep: 400, free: 200 };
// 제목 [제이크 잠정] — 정한 적이 없는데, 막지 않으면 본문을 제목에 쓰는 것으로 글자 수를 피할 수 있다.
export const TITLE_MAX = 100;
// 쓰던 글은 최대를 넘겨도 저장한다. 이것은 화면을 거치지 않고 책 한 권을 밀어 넣는 것만 막는 벽이다.
export const DRAFT_MAX = 20000;

// 글의 모양 — 문단(p)과 인용(blockquote), 그 안에 굵기(b)·기울기(i)·줄바꿈(br). 이것 말고는 없다.
// 읽어서 [{ q: 인용인가, runs: [{ t, b, i } 또는 { br: true }] }]로 돌려준다. 하나라도 벗어나면 null이다.
// ★서버는 null이면 거절하고, 화면은 이 결과로 요소를 하나씩 만든다. 저장된 글을 그대로 HTML로 꽂는 곳이 없어야
//   나중에 남의 방에서 볼 때 글에 숨은 코드가 돌지 않는다.
const UN = { '&amp;': '&', '&lt;': '<', '&gt;': '>' };
export function readNote(html) {
  const s = String(html == null ? '' : html), out = [];
  const token = /<(\/?)(p|blockquote|b|i)>|<br>|&(?:amp|lt|gt);|[^<>&]+/y;
  const stack = [];
  let at = 0, block = null;
  while (at < s.length) {
    token.lastIndex = at;
    const m = token.exec(s);
    if (!m) return null;
    at = token.lastIndex;
    const tag = m[2];
    if (tag === 'p' || tag === 'blockquote') {
      if (m[1] ? (stack.length !== 1 || stack[0] !== tag) : stack.length) return null;
      if (m[1]) { stack.pop(); block = null; } else { stack.push(tag); block = { q: tag === 'blockquote', runs: [] }; out.push(block); }
      continue;
    }
    if (!block) return null;
    if (tag) {
      if (m[1]) { if (stack.pop() !== tag) return null; } else if (stack.includes(tag)) return null; else stack.push(tag);
      continue;
    }
    if (m[0] === '<br>') { block.runs.push({ br: true }); continue; }
    const t = UN[m[0]] || m[0], b = stack.includes('b'), i = stack.includes('i');
    const last = block.runs[block.runs.length - 1];
    if (last && !last.br && last.b === b && last.i === i) last.t += t; else block.runs.push({ t: t, b: b, i: i });
  }
  return stack.length ? null : out;
}

export const blockText = (block) => block.runs.map((r) => (r.br ? ' ' : r.t)).join('');
export const noteText = (html) => (readNote(html) || []).map(blockText).join(' ').trim();
// 빈칸은 세고 줄바꿈은 안 센다 [제이크 잠정 — 책상 모형에서 이렇게 셌다].
export const noteLength = (html) => (readNote(html) || [])
  .reduce((n, b) => n + b.runs.reduce((k, r) => k + (r.br ? 0 : [...r.t].length), 0), 0);
export const titleLength = (title) => [...String(title || '').trim()].length;

// 가방에 넣어도 되는 글인가. 되면 null, 안 되면 까닭. 화면의 단추와 서버의 거절이 같은 답을 낸다.
export function whyNot(piece) {
  const free = piece.work != null;
  if (free === !!(piece.items && piece.items.length)) return 'no root';
  if (!readNote(piece.note)) return 'bad note';
  if (titleLength(piece.title) > TITLE_MAX) return 'title too long';
  if (noteLength(piece.note) > (free ? MAX.free : MAX.keep)) return 'note too long';
  if (free && !noteText(piece.note)) return 'empty note';
  return null;
}
