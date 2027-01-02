// 물음의 숫자와 규칙. ★화면과 서버가 이 파일 하나를 함께 읽는다(_writing.mjs와 같은 까닭).
//   그래서 서버에서만 되는 부품이나 환경변수를 여기 넣지 않는다.

export const ASK_MAX = 5;        // 작품 하나에 한 사람이. 작품, 글, 글자에 던진 것을 합쳐 센다 [운영자]
export const ASK_LENGTH = 120;   // 띄어쓰기까지 [운영자]
export const QUOTE_LENGTH = 200; // 고를 수 있는 글자 [마틴 잠정, 01-02]
export const REPORT_MAX = 5;     // 한 사람의 신고로 가려진 채 운영자를 기다리는 것 [운영자, 01-02]
export const KINDS = ['소설 너머', '영상 너머'];   // 여기 작품에만 먼저 연다 [마틴 잠정, 01-02]

// 신고 까닭. 차례와 말은 앨리의 그림(임시 문구)을 따랐다.
export const REASONS = {
  copyright: '내 작품을 허락 없이 옮김',
  person: '실제 사람의 명예나 사생활',
  abuse: '괴롭힘, 협박, 차별, 욕설',
  minor: '아동과 청소년을 성적으로 다룸',
  explicit: '노골적이거나 잔인함, 해치라고 부추김',
  illegal: '광고, 남인 척하기, 그 밖의 불법',
  offtopic: '물음이 아니거나 작품과 상관없음',
};
// 쓴 사람에게 말할 때. "내 작품"이라고 그대로 적으면 누구의 작품인지 헷갈린다 [앨리].
export const reasonForWriter = (r) => (r === 'copyright' ? '남의 작품을 허락 없이 옮김' : REASONS[r]);

// 물음을 한 줄로 고른다. 눈에 안 보이는 글자와 글의 방향을 뒤집는 글자는 뺀다.
// 빼지 않으면 빈 물음이 걸리거나, 옆에 있는 남의 닉네임까지 거꾸로 보이게 만들 수 있다.
export const tidy = (v) => String(v == null ? '' : v).normalize('NFC')
  .replace(/[\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '').replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim();
export const lengthOf = (s) => [...s].length;

// ── 고른 글자 찾기 ──
// 담기는 화면이 보낸 글자를 그대로 믿지만, 물음의 글자는 모두에게 너머의 문장으로 보인다.
// 확인하지 않으면 누가 너머가 쓰지 않은 말을 너머의 말처럼 걸 수 있다.
// ★HTML을 읽는 부품을 쓰지 않는다. 그것을 들였다가 방 서버가 통째로 멈춘 적이 있다(함정 D-11).
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const plain = (h) => h.replace(/<[^>]*>/g, '').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (m, e) => {
  const k = e.toLowerCase();
  if (ENT[k]) return ENT[k];
  const n = k[1] === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
  return n <= 0x10ffff ? String.fromCodePoint(n) : m;
});
// 빈칸은 견주지 않는다. 브라우저마다 줄이 바뀌는 자리의 빈칸을 다르게 준다.
const bare = (s) => s.replace(/\s+/g, '');

// 표시(data-anchor)가 붙은 문단 하나의 글자와, 거기서 글 끝까지의 글자.
function blockAt(html, anchor) {
  const re = /<([a-z][a-z0-9]*)\b[^>]*\bdata-anchor="([^"]*)"[^>]*>/gi;
  let m;
  while ((m = re.exec(html))) {
    if (m[2] !== anchor) continue;
    const scan = new RegExp('<(/?)' + m[1] + '\\b[^>]*>', 'gi');
    scan.lastIndex = re.lastIndex;
    let depth = 1, s;
    while ((s = scan.exec(html))) {
      depth += s[1] ? -1 : 1;
      if (!depth) return { text: plain(html.slice(re.lastIndex, s.index)), rest: plain(html.slice(re.lastIndex)) };
    }
    return null;
  }
  return null;
}

// 던질 때: 그 자리에 정말 그 글자가 있나.
export function isThere(html, { anchor, start, quote }) {
  const b = blockAt(html, anchor), want = bare(quote);
  return !!(b && want && start >= 0 && start < b.text.length && bare(b.rest.slice(start)).startsWith(want));
}

// 보여 줄 때: 글이 고쳐진 뒤에도 있나. 있으면 어느 문단인지, 없으면 null.
export function findNow(html, { anchor, start, quote }) {
  const want = bare(quote), b = blockAt(html, anchor);
  if (isThere(html, { anchor, start, quote })) return { anchor, moved: false };
  if (b && bare(b.text).includes(want)) return { anchor, moved: true };
  // 다른 문단에서 찾는 것은 길고 하나뿐일 때만. "왕" 같은 낱말은 아무 데나 있어서 엉뚱한 자리에 붙는다.
  if ([...want].length < 10) return null;
  const hit = [];
  for (const m of html.matchAll(/\bdata-anchor="([^"]*)"/g)) {
    const x = blockAt(html, m[1]);
    if (x && bare(x.text).includes(want)) hit.push({ a: m[1], n: x.text.length });
  }
  // 목록처럼 문단 속에 문단이 있으면 둘 다 걸린다. 가장 안쪽을 쓰고, 글 전체에서 두 번 나오면 포기한다.
  if (!hit.length || bare(plain(html)).split(want).length !== 2) return null;
  return { anchor: hit.sort((x, y) => x.n - y.n)[0].a, moved: true };
}
