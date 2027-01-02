// 내 방 — 만드는 벽의 책상. 누르면 책상 앞에 앉고(화면 전체), 담은 것이나 작품을 골라 짧은 글을 쓴다.
// ★모양과 쓰는 법은 운영자가 눌러 보고 받은 책상 모형 그대로다(「화면 설계」 §3-1, 12-27).
// ★발행소 편집기(lib/editor)와 아무것도 나누지 않는다(「내 방 설계」 §5-B-1). 서식이 셋뿐이라 편집기를 들이지 않고
//   브라우저의 편집칸을 쓰고, 나온 것은 tidy()가 정한 모양으로 다시 적는다.
//
// 쓰던 글이 남는 방식 — 서버에 두 벌이 있다.
//   live: 쓰는 대로 저절로 저장된 것 / kept: 마지막으로 "책상에 둔다"를 누른 것.
//   "뒤로"는 kept로 돌아간다. kept가 없으면 고치던 원래 글로, 그것도 없으면(처음 쓰던 글) 통째로 버린다.
//   ★처음 쓰던 글이라도 전에 저절로 저장된 것을 다시 연 것이면, 이번에 바꾼 것만 버린다 [제이크 잠정] —
//     창이 닫혀 살아남은 글을 열어 보고 "뒤로"를 눌렀다고 그 글까지 버리면 안 된다.
//   ★서버가 답하기까지 2~4초 걸린다(12-27 미리보기 실측). 그 사이 창이 닫히면 보내던 것이 끊겨 마지막 글이 사라졌다
//     [운영자 실물, 아이폰]. 그래서 아직 서버에 못 남긴 글만 이 브라우저에도 적어 두고, 서버에 남으면 바로 지운다.
//     브라우저 저장소를 쓰는 까닭과 경계는 함정 §21 — 작성 중 원고만, 판정에 쓰는 것은 넣지 않는다.
//   ★다른 기기에서 더 쓴 글은 덮지 않는다(서버가 stale로 답한다). 여기서 쓴 것을 따로 둔 글로 남긴다.
import { el, btn, still, many, nth, noteNodes, bodyOf, same, wrote } from './pieces.js';
import { MAX, TITLE_MAX, noteLength, noteText, titleLength, whyNot } from '../../../netlify/functions/_writing.mjs';

// 화면에 뜨는 말 — 하게체. 앨리의 방 문구 표 그대로다(12-29 확정). 배열은 둘째 줄이 작은 글씨다.
const T = {
  desk: '책상', deskWith: (n) => '책상. 쓰던 글 ' + many(n),
  leave: '물러난다', back: '뒤로', first: '무엇을 써 보겠나?', short: '짧게', shortSub: '선반에 올릴 글',
  from: '어디서 시작하겠나?', fromKept: '담은 것에서 시작한다', fromKeptSub: '가방에 담아 둔 문장을 골라 보게',
  fromWork: '담지 않고 쓴다', fromWorkSub: '너머가 다룬 작품을 골라 보게',
  pick: '담은 것 가운데 무엇을 꺼내 보겠나?', all: '전부', byWork: '한 작품에서', byWeek: '한 넘기에서', week: (n) => n + '번째 넘기', noWeek: '넘기에 들지 않은 것',
  noKept: ['아직 담은 것이 없네.', '글을 읽다가 마음에 드는 문장을 담으면 여기에 놓이지.'],
  allHung: ['담은 것이 다 액자에 걸려 있네.', '여기서는 가방에 있는 것만 고를 수 있지.'], noWork: '아직 고를 작품이 없네.',
  toWrite: '제목과 글을 붙인다', backToWrite: '쓰던 글로 돌아간다', asIs: '이대로 가방에 넣는다', which: '어느 작품인가?',
  writing: '쓰던 글 · ', fixing: '고치던 글 · ', discard: '버린다', keep: '그냥 둔다', sure: '정말 버리겠나?',
  noUndo: '되돌릴 수 없지.', onlyFix: '고친 내용은 사라지고, 원래 글은 그대로 남네.',
  more: (n) => '아래에 ' + many(n) + ' 더 있네', fold: '다시 겹쳐 둔다', again: '다시 고른다',
  put: '책상에 둔다', toBag: '가방에 넣는다', toShelf: '선반에 놓는다',
  title: '제목 (없어도 되네)', note: '글', noteOpt: '글 (없어도 되네)', bold: '굵게', italic: '기울게', quote: '인용',
  left: (n) => '남은 글자 ' + n, over: (n) => n + '자 넘쳤네', titleOver: (n) => '제목이 ' + n + '자 넘쳤네',
  tooLong: '넘친 글자를 덜어야 넣을 수 있네.', needNote: '글을 적어야 넣을 수 있네.',
  swap: (a, b) => nth(a) + '와 ' + nth(b) + '의 순서를 바꾼다', unfold: '담은 것을 다시 펼친다',
  dropFix: '이번에 바꾼 것만 버려지네.', dropWork: '고른 작품', dropPick: '고른 것', dropBoth: '과 쓴 글이 모두 버려지네.', dropOnly: '이 버려지네.', dropKept: ' 담은 것은 가방에 그대로 있네.',
  keptStays: '전에 책상에 둔 글은 그대로 있네.', beforeStays: '전에 쓴 데까지는 그대로 있네.', pieceStays: (shelf) => (shelf ? '선반' : '가방') + '의 글은 그대로 있네.',
  doDrop: '버리고 돌아간다', stay: '계속 쓴다',
  bagged: '가방에 들어갔네.', baggedSub: '가방 속은 자네만 볼 수 있네.', bagChanged: '가방의 글이 바뀌었네.', shelfChanged: '선반의 글이 바뀌었네.', shelfSub: '있던 자리에 그대로 놓여 있지.',
  offline: '지금은 저장이 안 되네. 잠시 뒤에 다시 해 보겠네.',
  forked: '다른 곳에서도 이 글을 썼더군. 여기서 쓴 것은 따로 두겠네.', newer: '다른 곳에서 더 쓴 글을 가져왔네.', elsewhere: '이 글은 이제 책상에 없네. 다른 곳에서 넣었거나 버린 모양이네.',
  missing: '가방에서 없어진 것은 이 글에서도 빠졌네.', failed: '무언가 어긋났네.', lost: '거미가 길을 잃었군.',
  paused: '지금은 새 글을 넣을 수 없네. 쓰던 글은 책상에 그대로 있네. 까닭은 편지로 보냈네.',   // [제이크 임시]
};
const SAVE_AFTER = 700;      // 손을 멈춘 뒤 저절로 저장하기까지
const RETRY_AFTER = 5000;    // 끊겼을 때 다시 해 보기까지

// ── 글의 모양 ──
// 편집칸 안의 HTML은 브라우저마다 다르게 어질러진다. 정한 서식(굵기·기울기·인용·줄바꿈)만 골라 다시 적는다.
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
function tidy(root) {
  const out = []; let line = null;
  const put = (s, q) => { if (!line || line.q !== q) { line = { q, h: '' }; out.push(line); } line.h += s; };
  (function walk(node, q, b, i) {
    node.childNodes.forEach((n) => {
      if (n.nodeType === 3) {
        const t = n.data.replace(/[\n\u200b\u0000]/g, ''); if (!t) return;
        put((b ? '<b>' : '') + (i ? '<i>' : '') + esc(t) + (i ? '</i>' : '') + (b ? '</b>' : ''), q);
      } else if (n.nodeName === 'BR') { if (n.nextSibling) put('<br>', q); }
      else if (/^(P|DIV|BLOCKQUOTE|LI|UL|OL|H\d)$/.test(n.nodeName)) {
        line = null; const at = out.length, qq = q || n.nodeName === 'BLOCKQUOTE';
        walk(n, qq, b, i);
        if (out.length === at) out.push({ q: qq, h: '' });    // 빈 줄도 쓴 사람이 띄운 것이다
        line = null;
      } else walk(n, q, b || /^(B|STRONG)$/.test(n.nodeName), i || /^(I|EM)$/.test(n.nodeName));
    });
  })(root, false, false, false);
  while (out.length && !out[out.length - 1].h) out.pop();
  return out.map((l) => (l.q ? '<blockquote>' : '<p>') + (l.h || '<br>') + (l.q ? '</blockquote>' : '</p>')).join('');
}

const svg = (s) => { const t = document.createElement('template'); t.innerHTML = s; return t.content.firstElementChild; };
const SWAP = '<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="#1c2340" stroke-width="1.5" aria-hidden="true"><path d="M6 15V3M3 6l3-3 3 3M12 3v12M9 12l3 3 3-3"/></svg>';
const QUOTE = '<svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true"><path d="M1 13V7Q1 2 6 1V3.5Q4 4.5 4 7H7V13ZM10 13V7Q10 2 15 1V3.5Q13 4.5 13 7H16V13Z" fill="#1c2340"/></svg>';

export function mountDesk({ dk, deskBtn, root, call, primeToken, isRolling, fit, draw, tell, keptOf, nameOf, rootOf, data, refresh, onLeave, focusPiece }) {
  const col = dk.firstElementChild;
  let cur = null;                          // 지금 쓰고 있는 글
  let picks = [];                          // 담은 것 가운데 고른 것 — 고른 차례가 놓이는 순서다
  let backFrom = 'pick';                   // "뒤로"가 가는 곳 — 온 데로 돌아간다: 고르는 화면(pick), 첫 화면(first), 벽(wall)
  let at = '';                             // 지금 보이는 화면. 'first'와 'write'만 구별해 쓴다
  let sitting = false, moving = false, working = false, allOpen = false, mirror = false;
  let cameFrom = null;                     // 고치러 온 글의 번호 — 물러나면 그 칸으로 돌아간다

  const drafts = () => data().drafts;
  const pieceById = (id) => (id ? data().shelf.find((p) => p.id === id) || data().bag.find((p) => p.id === id) : null);
  const origin = (d) => pieceById(d.bundle);
  const onShelf = (d) => { const p = origin(d); return !!p && p.shelf; };
  const copy = (p) => ({ ...bodyOf(p), workTitle: p.workTitle || '' });

  // ── 저절로 저장 ──
  // 부름은 한 줄로 세운다. 새 글의 첫 저장이 번호를 받기 전에 둘째가 떠나면 글이 둘로 생긴다.
  let chain = Promise.resolve(), timer = 0, pending = 0, stamp = 0, offNote = null;
  const queue = (fn) => { pending++; stamp++; const run = chain.then(fn).finally(() => { pending--; stamp++; }); chain = run.catch(() => {}); return run; };
  const setOff = (on) => { if (offNote) offNote.textContent = on ? T.offline : ''; };
  const dirty = (d) => JSON.stringify(bodyOf(d)) !== d.synced;
  // 남길 것이 있는가. 고치러 왔다가 아무것도 안 바꿨거나, 작품만 고르고 한 자도 안 적었으면 없다.
  const worth = (d) => { const p = origin(d); return p ? !same(d, p) : !!d.items.length || wrote(d); };

  // 아직 서버에 못 남긴 글을 이 브라우저에 적어 둔다. 방마다 자리가 달라 같은 컴퓨터의 다른 회원에게는 안 보인다.
  const KEY = () => 'nm-room-draft-' + data().room;
  const stow = (d) => { if (d.done || !data().room) return; try { localStorage.setItem(KEY(), JSON.stringify({ id: d.id, rev: d.rev, bundle: d.bundle, kept: d.kept, sent: d.sent || null, piece: bodyOf(d) })); } catch (e) { /* 저장소가 막힌 브라우저 — 서버 저장만으로 간다 */ } };
  const unstow = () => { try { localStorage.removeItem(KEY()); } catch (e) { /* 위와 같다 */ } };
  // 보냈는데 답을 못 받은 것(d.sent)이 실은 들어갔는지 확인한다. 안 보고 다시 보내면 자기 글을 남의 것으로 알고 둘로 가른다.
  async function settle(d) {
    const r = await call({ action: 'get' });
    if (!r || r.status !== 'ok') throw new Error('no answer');
    const x = r.drafts.find((x) => (d.id ? x.id === d.id : (x.bundle || null) === (d.bundle || null)) && JSON.stringify(bodyOf(x.live)) === d.sent);
    if (x) { d.id = x.id; d.rev = x.rev; d.kept = x.kept || d.kept; d.synced = d.sent; }
    d.sent = null;
  }
  // 창이 갑자기 닫혀 이 브라우저에만 남은 글을 서버로 옮긴다. 방을 열 때마다 본다.
  let saving = null;
  const recover = () => { if (!saving) saving = bring().finally(() => { saving = null; }); return saving; };
  async function bring() {
    if (cur) return;
    let b = null;
    try { b = JSON.parse(localStorage.getItem(KEY())); } catch (e) { b = null; }
    if (!b || !b.piece) return;
    const w = data().works.find((x) => x.id === b.piece.work);
    const d = { ...b.piece, workTitle: w ? w.title : '', id: b.id, rev: b.rev, bundle: b.bundle, kept: b.kept, sent: b.sent, synced: '' };
    const how = await queue(() => send(d));
    if (how === 'ok' || how === 'fork') unstow();
    if (how === 'fork') tell(T.forked);
  }

  // 결과: 'ok' / 'fork'(다른 데서 더 써서 따로 두었다) / 'failed' / 'lost'
  async function send(d, put, last) {
    if (d.done || (!put && !dirty(d)) || (!d.id && !worth(d))) return 'ok';
    let r = null, body = '';
    try {
      if (d.sent) {
        if (last) return 'lost';           // 떠나는 순간이라 확인할 틈이 없다. 이 브라우저에 적어 둔 것이 남는다
        await settle(d);
        if (!put && !dirty(d)) { if (d === cur) { unstow(); setOff(false); } return 'ok'; }
      }
      body = JSON.stringify(bodyOf(d)); d.sent = body;
      if (d === cur) stow(d);
      r = await call({ action: 'draft', draft_id: d.id, rev: d.rev, bundle_id: d.id ? undefined : d.bundle || undefined, put: !!put, piece: bodyOf(d) }, last);
    } catch (e) { r = null; }
    if (r) d.sent = null;                  // 답을 받았으니 들어갔는지 아닌지 안다
    if (r && r.status === 'ok') {
      d.id = r.id; d.rev = r.rev; d.synced = body;
      if (put) d.kept = JSON.parse(body);
      const list = drafts(), i = list.findIndex((x) => x.id === d.id);
      if (i >= 0) list.splice(i, 1);
      list.unshift(d);                     // 마지막에 쓴 것이 맨 앞이다
      if (d === cur) { setOff(false); if (dirty(d)) stow(d); else unstow(); }
      return 'ok';
    }
    if (r && r.status === 'stale') {
      if (!d.id && !d.bundle) return 'failed';
      d.id = d.rev = d.bundle = d.kept = null; d.synced = '';
      const again = await send(d, put, last);
      return again === 'ok' ? 'fork' : again;
    }
    if (d === cur) setOff(true);
    return r ? 'failed' : 'lost';
  }
  function later(ms = SAVE_AFTER) {
    clearTimeout(timer);
    const d = cur;
    if (!d) return;
    if (dirty(d) && (d.id || worth(d))) stow(d);
    timer = setTimeout(async () => {
      const how = await queue(() => send(d));
      if (d !== cur) return;
      if (how === 'fork') { tell(T.forked); relabel(); }
      if (how === 'failed' || how === 'lost') later(RETRY_AFTER);
    }, ms);
  }
  // 화면을 끄거나 창을 닫는 순간. 기다릴 틈이 없으므로 열쇠를 새로 받지 않고 바로 보낸다(last).
  const flush = () => { if (cur && at === 'write' && dirty(cur)) { clearTimeout(timer); const d = cur; queue(() => send(d, false, true)); later(RETRY_AFTER); } };
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  addEventListener('pagehide', flush);
  addEventListener('online', () => { if (cur && at === 'write' && dirty(cur)) later(0); });
  let relabel = () => {};                  // 고치던 글이 따로 둔 글이 되면 "선반에 놓는다"가 "가방에 넣는다"로 바뀐다

  // 단추 하나가 서버를 기다리는 동안 다른 것이 안 눌리게 한다.
  async function hold(b, fn) {
    if (working || moving) return;
    working = true; if (b) b.setAttribute('aria-busy', 'true');
    try { await fn(); } finally { working = false; if (b) b.removeAttribute('aria-busy'); }
  }

  // ── 벽에 놓인 책상 — 앨리의 그림 코드를 그대로 옮겼다. 큰 것은 400, 작은 것은 143 폭으로 그려 늘린다. ──
  let top4 = [];                           // 책상 윗면의 네 꼭짓점(그림 좌표). 다가올 때 여기서부터 커진다.
  let deskK = 1;
  function drawDesk() {
    const room = deskBtn.clientWidth; if (!room) return;
    const big = room >= 330, W = big ? 400 : 143, H = big ? 266 : 138; deskK = room / W;
    const list = mirror ? [] : drafts(), d = list[0];      // 쓰던 글은 주인만 본다 — 거울에는 빈 책상이다
    const ty = big ? 96 : 50, fy = big ? 188 : 92, th = big ? 12 : 8, ins = big ? 46 : 15, ap = big ? 28 : 14, leg = big ? 13 : 7, st = 'stroke="#6b6048" stroke-width="1"';
    const pw = big ? 170 : 64, ph = big ? 80 : 34, px = big ? W / 2 - 62 : W / 2 - 20, py = big ? ty + 3 : ty + 2, side = big ? 18 : 8;
    const lx = big ? ins + 40 : ins + 15, lb = big ? ty + 22 : ty + 11, lh = big ? 88 : 42, sw = big ? 30 : 14, sh = big ? 28 : 14;
    const lines = [.9, .8, .86, .42].map((k, i) => `<path d="M${px + 6} ${py + 9 + i * 6} h${(pw - 12) * k}" stroke="#1c2340" stroke-width="1.3"/>`).join('');
    const pen = (x, y, l, a) => `<g transform="translate(${x} ${y}) rotate(${a})"><rect width="${l}" height="${big ? 6 : 3.4}" fill="#8a7d5a" ${st}/><path d="M0 0 L${big ? -11 : -6} ${big ? 3 : 1.7} L0 ${big ? 6 : 3.4}Z" fill="#faf5e8" ${st}/></g>`;
    const pic = svg(`<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">
      <rect x="${side}" y="${fy + th}" width="${leg}" height="${H - fy - th}" fill="#cdbf98" ${st}/><rect x="${W - side - leg}" y="${fy + th}" width="${leg}" height="${H - fy - th}" fill="#cdbf98" ${st}/>
      <rect x="${side}" y="${fy + th}" width="${W - side * 2}" height="${ap}" fill="#ddd4ba" ${st}/><rect x="${W * .34}" y="${fy + th + (big ? 5 : 3)}" width="${W * .32}" height="${ap - (big ? 10 : 6)}" fill="#cdbf98" ${st}/><circle cx="${W / 2}" cy="${fy + th + ap / 2}" r="${big ? 3 : 1.8}" fill="#6b6048"/>
      <path d="M${ins} ${ty} H${W - ins} L${W - 1} ${fy} H1Z" fill="#dccfa9" ${st}/><rect x=".5" y="${fy}" width="${W - 1}" height="${th}" fill="#cdbf98" ${st}/>
      ${d ? `<path d="M${lx - sw} ${lb - lh + sh} L${lx - sw * 1.5} ${lb} A${sw * 1.5} ${sw * .55} 0 0 0 ${lx + sw * 1.5} ${lb} L${lx + sw} ${lb - lh + sh}Z" fill="#fff1bd" opacity=".75"/>` : ''}
      <ellipse cx="${lx}" cy="${lb}" rx="${sw * .72}" ry="${sw * .24}" fill="#6b6048"/><path d="M${lx} ${lb} V${lb - lh + sh}" stroke="#6b6048" stroke-width="${big ? 3 : 2}"/>
      <path d="M${lx - sw * .5} ${lb - lh} H${lx + sw * .5} L${lx + sw} ${lb - lh + sh} H${lx - sw}Z" fill="${d ? '#f0d999' : '#1c2340'}" ${st}/>
      <g transform="rotate(-2 ${px + pw / 2} ${py + ph / 2})"><rect x="${px + 3}" y="${py + 3}" width="${pw}" height="${ph}" fill="#1c2340" opacity=".13"/><rect x="${px}" y="${py}" width="${pw}" height="${ph}" fill="#fffaf0" stroke="#b8ab86"/>${d && !big ? lines : ''}</g>
      ${d ? pen(px + pw + (big ? 14 : 7), py + ph * (big ? .52 : .62), big ? 62 : 15, 28) : pen(px + pw * .42, py + ph * .62, big ? 70 : 30, -14)}</svg>`);
    top4 = [[ins, ty], [W - ins, ty], [W - 1, fy], [1, fy]];
    const inn = el('span', 'desk-in', pic); inn.style.cssText = `width:${W}px;height:${H}px;transform:scale(${deskK})`;
    if (d && big) {                        // 종이에는 마지막에 쓴 글만 보인다
      const t = el('span', 'd-t', nameOf(d)); t.style.cssText = `left:${px + 13}px;top:${py + 8}px;width:${pw - 24}px`;
      const rest = d.title.trim() && noteText(d.note);
      inn.append(t);
      if (rest) { const b = el('span', 'd-b', rest); b.style.cssText = `left:${px + 14}px;top:${py + 52}px;width:${pw - 26}px`; inn.append(b); }
    }
    deskBtn.style.height = H * deskK + 'px';
    deskBtn.setAttribute('aria-label', list.length ? T.deskWith(list.length) : T.desk);
    deskBtn.replaceChildren(inn);
  }
  new ResizeObserver(() => { if (!sitting) drawDesk(); }).observe(deskBtn.parentElement);

  // ── 앉고 물러나기 ──
  // 책상 윗면이 그 자리에서 커지며 화면을 덮는다. 방도 함께 조금 다가온다 — 딴 데로 간 것 같지 않게 [앨리 의견].
  let backTo = 0;
  function approach(out) {
    const r = deskBtn.getBoundingClientRect(), v = dk.getBoundingClientRect(), box = root.getBoundingClientRect();
    const pts = top4.map(([x, y]) => [r.left - v.left + x * deskK, r.top - v.top + y * deskK]);
    const poly = (p) => 'polygon(' + p.map(([x, y]) => x.toFixed(1) + 'px ' + y.toFixed(1) + 'px').join(',') + ')';
    const small = poly(pts), full = poly([[0, 0], [v.width, 0], [v.width, v.height], [0, v.height]]);
    // 선반 아래쪽이나 가방에서 "고친다"를 누르면 책상이 화면 밖에 있다. 그때 방이 멀리 날아가지 않게 화면 안으로 당겨 잡는다.
    const cx = (pts[0][0] + pts[1][0]) / 2, cy = Math.max(0, Math.min(v.height, (pts[0][1] + pts[2][1]) / 2));
    root.style.transformOrigin = (cx + v.left - box.left) + 'px ' + (cy + v.top - box.top) + 'px';
    const o = { duration: out ? 420 : 560, easing: 'cubic-bezier(.55,0,.2,1)', fill: 'both', direction: out ? 'reverse' : 'normal' };
    const all = [
      dk.animate([{ clipPath: small }, { clipPath: full }], o),
      dk.animate([{ opacity: 0 }, { opacity: 1, offset: .3 }, { opacity: 1 }], o),
      col.animate([{ opacity: 0 }, { opacity: 0, offset: .72 }, { opacity: 1 }], o),
      root.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.9)' }], o),
    ];
    return Promise.all(all.map((a) => a.finished)).then(() => all.forEach((a) => a.cancel()));
  }
  // 책상 밖의 것(방, 운영자의 잉크병)은 앉아 있는 동안 눌리지 않는다. 알림 한 줄(.say)만 남긴다.
  const others = () => [...document.body.children].filter((n) => n !== dk && !n.classList.contains('say'));

  async function sit(piece) {
    if (moving || sitting || isRolling() || mirror) return;
    moving = sitting = true; allOpen = false; picks = []; cur = null;
    cameFrom = piece ? piece.id : null;
    backTo = scrollY;
    const bar = innerWidth - document.documentElement.clientWidth;
    dk.hidden = false;
    if (piece) show(''); else first();
    others().forEach((n) => { n.inert = true; });
    document.documentElement.style.overflow = 'hidden'; document.body.style.paddingRight = bar + 'px';
    // 다른 기기에서 더 쓴 것이 있을 수 있으니 앉는 동안 새로 받는다. 고치러 왔으면 받은 뒤에 펼친다.
    const fresh = refresh();
    if (!still.matches) await approach(false);
    if (piece) {
      await fresh;
      const now = pieceById(piece.id), d = drafts().find((x) => x.bundle === piece.id);
      moving = false;
      if (d) begin(d, 'wall'); else if (now) begin({ ...copy(now), bundle: now.id }, 'wall'); else leave();
    }
    moving = false; head();
  }
  async function leave() {
    if (moving) return;
    moving = true; typing(false); if (document.activeElement) document.activeElement.blur();
    cur = null; at = ''; clearTimeout(timer);
    drawDesk();
    onLeave();
    scrollTo({ top: backTo, behavior: 'instant' });
    // 벽 높이는 화면에 보이는 크기로 잰다. 방이 커져 있는 동안 재면 틀리므로, 움직이기 전에 맞춰 둔다.
    fit(); draw(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (!still.matches) await approach(true);
    dk.hidden = true; root.style.transformOrigin = '';
    document.documentElement.style.overflow = document.body.style.paddingRight = '';
    others().forEach((n) => { n.inert = false; }); moving = sitting = false;
    col.lastElementChild.replaceChildren();
    onLeave(); fit(); draw(); drawDesk();
    const cell = cameFrom && focusPiece(cameFrom); cameFrom = null;
    (cell || deskBtn).focus({ preventScroll: true });
  }
  deskBtn.addEventListener('click', () => sit());

  // ── 책상 위에 놓이는 것 ──
  let upper = null;                        // 왼쪽 위 단추가 하는 일. Esc도 같은 일을 한다.
  function show(cls, ...kids) {
    typing(false); offNote = null; at = '';
    col.lastElementChild.replaceWith(el('div', 'dk-in ' + cls, ...kids));
    dk.scrollTop = 0;
    if (!moving) head();
  }
  const head = () => { const h = dk.querySelector('h2'); if (h) h.focus({ preventScroll: true }); };
  const h2 = (t, top) => { const h = el('h2', '', t); h.tabIndex = -1; if (top) h.style.marginTop = top; return h; };
  const topBar = (label, fn, right) => { upper = fn; return el('div', 'dh', btn('b', fn, label), right); };
  dk.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.isComposing && upper && !moving) upper(); });

  function first() {
    clearTimeout(timer); cur = null; picks = [];
    const box = drafts().length ? el('div', 'dr') : null;
    if (box) pile(box);
    show('', topBar(T.leave, leave), h2(T.first, '10px'), btn('sh obj short', () => from(), T.short, el('small', '', T.shortSub)), box);
    at = 'first';
  }
  let asking = false;                      // 쓰던 글을 버릴지 묻는 중이면 목록을 새로 그리지 않는다
  function pile(box) {
    asking = false;
    const list = drafts(), seen = allOpen ? list : list.slice(0, 3);
    box.classList.toggle('all', allOpen);
    box.replaceChildren(...seen.map((d, i) => {
      const one = el('div', 'sh dr-one'); one.style.zIndex = seen.length - i;
      const plain = () => {
        const x = btn('dr-x', ask, T.discard); x.setAttribute('aria-label', T.discard + ': ' + nameOf(d));
        one.replaceChildren(btn('dr-go', () => begin(d, 'first'), el('small', 'src2', (d.bundle ? T.fixing : T.writing) + rootOf(d)), el('span', '', nameOf(d))), x);
      };
      // 버리면 되돌릴 수 없으니 그 종이 위에서 한 번 묻는다 [운영자 승인, 12-27]. 두 번 연달아 눌러 버려지지 않게
      // 처음 누른 자리에는 "그냥 둔다"가 온다.
      const ask = () => {
        asking = true;
        const no = btn('dr-x', () => { asking = false; plain(); one.lastElementChild.focus({ preventScroll: true }); }, T.keep);
        const yes = btn('dr-x yes', () => hold(yes, async () => {
          const how = await scrap(d);
          if (how !== 'ok') { tell(how === 'stale' ? T.newer : how === 'lost' ? T.lost : T.failed); if (how === 'stale') { asking = false; await refresh(); } return; }
          if (drafts().length < 4) allOpen = false;
          if (drafts().length) pile(box); else { asking = false; box.remove(); }
          head();
        }), T.discard);
        one.replaceChildren(el('p', 'dr-ask', T.sure, el('small', 'src2', d.bundle ? T.onlyFix : T.noUndo)), yes, no);
        no.focus({ preventScroll: true });
      };
      plain(); return one;
    }));
    if (list.length > 3) box.append(btn('b', () => {
      allOpen = !allOpen; pile(box);
      (allOpen ? box.children[3].firstElementChild : box.lastElementChild).focus({ preventScroll: true });
    }, allOpen ? T.fold : T.more(list.length - 3)));
  }
  // 쓰던 글을 서버에서 지운다.
  const scrap = (d) => queue(async () => {
    if (d.id) {
      let r = null;
      try { r = await call({ action: 'undraft', draft_id: d.id, rev: d.rev }); } catch (e) { r = null; }
      if (!r) return 'lost';
      if (r.status !== 'ok') return r.status === 'stale' ? 'stale' : 'failed';
    }
    d.done = true; if (d === cur) unstow();
    const i = drafts().findIndex((x) => x.id === d.id); if (d.id && i >= 0) drafts().splice(i, 1);
    return 'ok';
  });

  function from() {
    show('', topBar(T.back, first), h2(T.from, '10px'),
      el('div', 'pile0', el('div', 'sc'), el('div', 'sc'), btn('sh obj', () => pick(), T.fromKept, el('small', '', T.fromKeptSub))),
      btn('sh obj free', () => works(), T.fromWork, el('small', '', T.fromWorkSub)));
  }

  // 고르는 화면은 두 길로 들어온다. 앞에서 차례로 왔으면 cur가 없고, 쓰다가 "다시 고른다"를 눌렀으면 쓰던 글(cur)을 들고 있다.
  // "다시 고른다"는 고른 것만 바꾼다. 제목과 글은 그대로다 [운영자 승인, 12-27].
  const usable = (d) => !!(d.work ? d.workTitle : d.items.length);
  const undo = () => (!cur ? from() : usable(cur) ? write(cur) : first());
  const none = (t) => (data().unread ? el('p', 'none', T.lost) : el('p', 'none', t[0], t[1] ? el('small', '', t[1]) : null));
  function pick() {
    if (cur) picks = cur.items.slice();
    const going = cur && (cur.bundle || wrote(cur));
    // 액자에 건 것은 가방에 없으므로 안 뜬다(「내 방 설계」 §6-4). 이미 이 글에 든 것이면 뜬다 — 안 뜨면 뺄 수도 없다.
    const kept = data().kept.filter((k) => !k.hung || picks.includes(k.item));
    if (!kept.length) { show('', topBar(T.back, undo), h2(T.pick, '4px'), none(data().kept.length ? T.allHung : T.noKept)); return; }
    let by = 0, only = null;               // by: 0 전부, 1 한 작품에서, 2 한 넘기에서
    const key = (k) => (by === 1 ? k.from : k.week);
    const tabs = el('div', 'tb'), names = el('div', 'nr'), grid = el('div', 'gr');
    const go = btn('b go', () => { if (picks.length) start({ items: picks.slice(), work: null, workTitle: '' }); }, going ? T.backToWrite : T.toWrite);
    // 쓰던 글이 있으면 "이대로 가방에"를 안 보인다 — 글까지 들어가는지 글 없이 들어가는지 헷갈린다 [제이크 잠정].
    const asIs = going ? null : btn('b', () => { if (picks.length) hold(asIs, () => bagIt(Object.assign(cur || { title: '', note: '' }, { items: picks.slice(), work: null, workTitle: '' }))); }, T.asIs);
    const marks = () => {
      grid.querySelectorAll('.pk').forEach((b) => { const i = picks.indexOf(b.item); b.setAttribute('aria-pressed', i >= 0); b.lastElementChild.textContent = i < 0 ? '' : i + 1; });
      [go, asIs].forEach((b) => b && b.setAttribute('aria-disabled', !picks.length));
    };
    const lay = () => {
      [...tabs.children].forEach((b, i) => b.setAttribute('aria-pressed', i === by));
      const vals = by ? [...new Set(kept.map(key))].sort((a, b) => (by === 2 ? (b || 0) - (a || 0) : 0)) : [];
      names.hidden = !by; names.style.display = by ? '' : 'none';
      names.replaceChildren(...vals.map((v) => {
        const b = btn('', () => { only = only === v ? undefined : v; lay(); }, by === 2 ? (v == null ? T.noWeek : T.week(v)) : v);
        b.setAttribute('aria-pressed', only === v); return b;
      }));
      grid.replaceChildren(...kept.map((k, i) => ({ k, i })).filter(({ k }) => !by || only === undefined || key(k) === only).map(({ k, i }) => {
        const b = btn('sc pk', () => { const n = picks.indexOf(k.item); if (n < 0) picks.push(k.item); else picks.splice(n, 1); marks(); },
          el('span', 'tx1', k.text), el('span', 'src2', k.from), el('span', 'n'));
        b.item = k.item; b.style.transform = 'rotate(' + [-1.2, 1, .8, -1, -.6, 1.2][i % 6] + 'deg)'; return b;
      }));
      marks();
    };
    [T.all, T.byWork, T.byWeek].forEach((t, i) => tabs.append(btn('', () => { by = i; only = undefined; lay(); }, t)));
    only = undefined; lay();
    show('', topBar(T.back, undo), h2(T.pick, '4px'), tabs, names, grid, el('div', 'pf', go, asIs));
  }
  function works() {
    const list = data().works;
    show('', topBar(T.back, undo), h2(T.which, '4px'), !list.length ? none([T.noWork])
      : el('div', 'sh wl', ...list.map((w) => {
        const b = btn('', () => start({ work: w.id, workTitle: w.title, items: [] }), el('span', '', w.title), el('small', '', w.kind));
        if (cur && cur.work === w.id) b.setAttribute('aria-current', 'true'); return b;
      })));
  }

  // ── 쓰기 ──
  function start(base) {
    picks = [];
    if (cur) { Object.assign(cur, base); write(cur); } else begin({ title: '', note: '', ...base }, 'pick');
    // 담지 않고 쓰기는 글이 꼭 있어야 하니 바로 쓰게 한다. 누른 그 순간에 불러야 아이폰이 자판을 올려 준다.
    if (base.work && !wrote(cur)) dk.querySelector('.ed').focus({ preventScroll: true });
  }
  function begin(src, back) {
    backFrom = back;
    // 목록에 있는 것을 그대로 고치지 않고 베껴 쓴다. 새로 받은 목록이 쓰는 중인 글을 건드리지 않게.
    const d = { id: null, rev: null, bundle: null, kept: null, ...src, items: (src.items || []).slice(), work: src.work || null };
    d.synced = d.id ? JSON.stringify(bodyOf(d)) : '';
    d.before = d.id ? copy(d) : null;
    cur = d;
    if (d.missing) tell(T.missing);
    // 고른 것이 다 사라졌으면 쓰기 전에 다시 고르게 한다. 쓴 글은 남아 있다.
    if (!usable(d)) (d.work ? works : pick)(); else write(d);
  }
  // "뒤로"가 돌아갈 모습. 없으면 통째로 버리는 것이다. 차례의 까닭은 파일 맨 위에 있다.
  function baseOf(d) {
    if (d.kept) return { p: { ...d.kept, items: (d.kept.items || []).filter(keptOf), workTitle: (data().works.find((w) => w.id === d.kept.work) || {}).title || d.workTitle }, say: T.keptStays, stays: true };
    const o = origin(d);
    if (o) return { p: o, say: T.pieceStays(o.shelf), stays: false };
    return d.before ? { p: d.before, say: T.beforeStays, stays: true } : null;
  }
  // "뒤로" — 책상에 두는 것은 저장이고, 뒤로 가는 것은 버리는 것이다 [운영자, 12-27]. 버리기 전에 한 번 알린다.
  function goBack() {
    if (working) return;
    const d = cur, base = baseOf(d), free = !!d.work;
    clearTimeout(timer);
    const drop = async () => {
      let how = 'ok';
      if (base && base.stays) {            // 쓰던 글은 책상에 남는다. 이번에 바꾼 것만 되돌린다.
        Object.assign(d, copy({ ...base.p, workTitle: base.p.workTitle || '' }));
        how = await queue(() => send(d));
      } else how = await queue(async () => 'ok').then(() => scrap(d));      // 떠나 있던 저장이 끝난 뒤에 지운다
      if (how === 'lost' || how === 'failed') { tell(how === 'lost' ? T.lost : T.failed); write(d); return; }
      if (how === 'fork' || how === 'stale') tell(how === 'fork' ? T.forked : T.newer);
      unstow(); cur = null; picks = [];
      if (backFrom === 'wall') leave(); else if (backFrom === 'first') first(); else (free ? works : pick)();
      if (how !== 'ok') refresh();
    };
    if (base && same(d, base.p)) { hold(null, drop); return; }          // 바꾼 것이 없으면 버릴 것도 없다
    const what = base ? T.dropFix : (free ? T.dropWork : T.dropPick) + (wrote(d) ? T.dropBoth : T.dropOnly);
    const rest = base ? base.say : T.noUndo + (free ? '' : T.dropKept);
    if (document.activeElement) document.activeElement.blur();          // 자판을 내려야 알림이 안 가린다
    const stay = () => { ask.remove(); col.inert = false; upper = goBack; later(); const b = dk.querySelector('.dh .b'); if (b) b.focus({ preventScroll: true }); };
    const t = el('h3', '', what); t.tabIndex = -1;
    const ask = el('div', 'ak', el('div', 'sh', t, el('p', '', rest), el('div', 'rw', btn('b go', () => { ask.remove(); col.inert = false; hold(null, drop); }, T.doDrop), btn('b', stay, T.stay))));
    ask.setAttribute('role', 'alertdialog'); ask.setAttribute('aria-label', what + ' ' + rest);
    col.inert = true; dk.append(ask); upper = stay; t.focus({ preventScroll: true });
  }
  // "책상에 둔다"
  async function putDown() {
    const d = cur;
    clearTimeout(timer);
    let how;
    if (!worth(d)) how = d.id ? await queue(async () => 'ok').then(() => scrap(d)) : 'ok';   // 남길 것이 없다
    else how = await queue(() => send(d, true));
    if (how === 'failed' || how === 'lost') { tell(how === 'lost' ? T.lost : T.failed); later(RETRY_AFTER); return; }
    unstow();
    if (how === 'fork') tell(T.forked);
    leave();
    if (how !== 'ok') refresh();
  }
  // "가방에 넣는다" / "선반에 놓는다" — 고친 글은 새 글이 되지 않고 있던 자리에서 바뀐다.
  async function bagIt(d) {
    clearTimeout(timer);
    // 떠나 있던 저장을 먼저 맺는다. 다른 데서 더 쓴 글이면 여기서 갈라지고, 그때는 넣지 않고 쓰는 화면에 머문다.
    if (d.id) {
      const how = await queue(() => send(d));
      if (how === 'fork') { tell(T.forked); relabel(); return; }
      if (how !== 'ok') { tell(how === 'lost' ? T.lost : T.failed); return; }
    } else await queue(async () => {});
    const was = origin(d), side = onShelf(d);
    let r = null;
    try { r = await queue(() => call({ action: 'save', bundle_id: d.bundle || undefined, draft_id: d.id || undefined, rev: d.rev, piece: bodyOf(d) })); } catch (e) { r = null; }
    if (!r || r.status !== 'ok') {
      if (r && r.status === 'stale') { await refresh(); return; }       // refreshed()가 더 쓴 글로 바꿔 놓고 알린다
      tell(!r ? T.lost : r.status === 'paused' ? T.paused : T.failed); if (r) refresh();
      return;
    }
    d.done = true; cur = null; picks = []; at = ''; unstow();
    const i = drafts().findIndex((x) => x.id === d.id); if (d.id && i >= 0) drafts().splice(i, 1);
    if (!cameFrom && was) cameFrom = r.id;
    show('dn', el('div', 'sh', h2(side ? T.shelfChanged : was ? T.bagChanged : T.bagged), el('p', '', side ? T.shelfSub : T.baggedSub)), btn('b', leave, T.leave));
    upper = leave;
    await refresh();
  }

  let lit = () => {};
  function write(d) {
    cur = d;
    const free = !!d.work, max = free ? MAX.free : MAX.keep;
    const again = () => btn('ag', () => { if (!working) { later(0); (free ? works : pick)(); } }, T.again);
    const ti = el('input', 'ti'); ti.type = 'text'; ti.placeholder = T.title; ti.setAttribute('aria-label', '제목'); ti.value = d.title; ti.autocomplete = 'off'; ti.enterKeyHint = 'next';
    const ed = el('div', 'ed'); ed.contentEditable = 'true'; ed.setAttribute('role', 'textbox'); ed.setAttribute('aria-multiline', 'true'); ed.setAttribute('aria-label', '글'); ed.dataset.hint = free ? T.note : T.noteOpt;
    const blank = () => ed.replaceChildren(el('p', '', el('br')));
    if (d.note) ed.replaceChildren(...noteNodes(d.note)); else blank();
    const ct = el('span', 'ct'); ct.setAttribute('role', 'status');
    const put = btn('b go', () => {
      note();
      const no = whyNot(bodyOf(d));
      if (no) { tell(no === 'empty note' ? T.needNote : T.tooLong); (no === 'title too long' ? ti : ed).focus(); return; }
      hold(put, () => bagIt(d));
    });
    const lay4 = btn('b', () => { note(); hold(lay4, putDown); }, T.put);
    relabel = () => { put.textContent = onShelf(d) ? T.toShelf : T.toBag; }; relabel();

    let composing = false, after = null;
    const note = () => { d.title = ti.value; d.note = tidy(ed); tally(); if (dirty(d)) { primeToken(); later(); } };
    // 한글을 조합하는 중에도 글자 수는 센다 — 읽기만 하므로 조합이 안 깨진다. 칸을 고쳐 쓰는 일은 조합이 끝난 뒤에만 한다(함정 54).
    // 넘쳐도 막지 않는다 [운영자 승인, 12-27]. 가방에 넣을 때 막고, 서버도 같은 규칙으로 막는다.
    const tally = () => {
      const left = max - noteLength(d.note), tl = titleLength(d.title) - TITLE_MAX;
      ct.textContent = left < 0 ? T.over(-left) : tl > 0 ? T.titleOver(tl) : T.left(left); ct.classList.toggle('over', left < 0 || tl > 0);
      ed.classList.toggle('hinted', !ed.textContent && ed.children.length < 2 && !ed.querySelector('blockquote'));
      put.setAttribute('aria-disabled', !!whyNot(bodyOf(d)));
    };
    const cmd = (c, v) => { document.execCommand('styleWithCSS', false, false); document.execCommand(c, false, v); };
    const block = () => { const s = getSelection(); let n = s.anchorNode; if (!n || !ed.contains(n)) return null; while (n && n.parentNode !== ed) n = n.parentNode; return n; };
    const inQuote = () => { const b = block(); return !!b && b.nodeName === 'BLOCKQUOTE'; };
    const tool = (label, run, on, face) => {
      const b = btn('', () => {
        if (!ed.contains(getSelection().anchorNode)) ed.focus();
        const act = () => { run(); lit(); note(); };
        if (composing) { after = act; ed.blur(); ed.focus(); } else act();      // 조합 중이면 글자를 먼저 맺는다
      }, face);
      b.setAttribute('aria-label', label); b.isOn = on;
      b.addEventListener('mousedown', (e) => e.preventDefault());               // 단추를 눌러도 자판이 안 내려가게
      return b;
    };
    const tools = [tool(T.bold, () => cmd('bold'), () => document.queryCommandState('bold'), el('b', '', '가')),
      tool(T.italic, () => cmd('italic'), () => document.queryCommandState('italic'), el('i', '', '가')),
      tool(T.quote, () => cmd('formatBlock', inQuote() ? 'p' : 'blockquote'), inQuote, svg(QUOTE))];
    lit = () => { const here = document.activeElement === ed; tools.forEach((b) => b.setAttribute('aria-pressed', here && !!b.isOn())); };

    ti.addEventListener('input', note);
    ti.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); ed.focus(); } });
    ed.addEventListener('focus', () => { document.execCommand('defaultParagraphSeparator', false, 'p'); });
    ed.addEventListener('compositionstart', () => { composing = true; });
    ed.addEventListener('compositionend', () => { composing = false; if (after) { const f = after; after = null; setTimeout(f, 0); } });
    ed.addEventListener('input', () => {
      // 다 지우면 문단까지 사라진다. 그대로 두면 다음에 쓰는 글이 문단 밖에 놓인다.
      if (!composing && !ed.firstElementChild && !ed.textContent) { blank(); getSelection().collapse(ed.firstChild, 0); }
      note();
    });
    ed.addEventListener('beforeinput', (e) => {
      if (e.inputType === 'formatUnderline') e.preventDefault();
      // 인용 안의 빈 줄에서 한 번 더 줄을 바꾸면 인용에서 나온다.
      if (e.inputType === 'insertParagraph' && inQuote() && !block().textContent) { e.preventDefault(); setTimeout(() => { cmd('formatBlock', 'p'); lit(); note(); }, 0); }
    });
    // 밖에서 가져온 글은 글자만 들인다 — 정하지 않은 서식이 딸려 들어온다.
    ed.addEventListener('paste', (e) => { e.preventDefault(); const t = e.clipboardData.getData('text/plain').replace(/\r/g, ''); if (t) document.execCommand('insertText', false, t); });
    ed.addEventListener('drop', (e) => e.preventDefault());

    const scs = free ? null : el('div', 'scs'), foldA = el('span'), foldB = el('span');
    const lay = () => {
      scs.replaceChildren(...d.items.map((id, i) => {
        const k = keptOf(id) || { text: '', from: '' };
        const s = el('div', 'sc', k.text, el('span', 'src2', k.from)); s.item = id;
        if (i) { const b = btn('sw', () => swap(i), svg(SWAP)); b.setAttribute('aria-label', T.swap(i, i + 1)); s.append(b); }
        return s;
      }));
      // 자판이 올라오면 이 한 줄만 남는다. 누르면 자판이 내려가고 담은 것이 다시 펼쳐진다.
      foldA.textContent = (keptOf(d.items[0]) || {}).text || ''; foldB.textContent = d.items.length > 1 ? '외 ' + many(d.items.length - 1) : '';
    };
    const swap = (i) => {
      const was = new Map([...scs.children].map((s) => [s.item, s.offsetTop]));
      [d.items[i - 1], d.items[i]] = [d.items[i], d.items[i - 1]]; lay(); note();
      scs.children[i].querySelector('.sw').focus({ preventScroll: true });
      if (!still.matches) [...scs.children].forEach((s) => { const dy = was.get(s.item) - s.offsetTop; if (dy) s.animate([{ translate: '0 ' + dy + 'px' }, { translate: '0 0' }], { duration: 260, easing: 'cubic-bezier(.4,0,.2,1)' }); });
    };
    if (scs) lay();
    const fold = free ? null : btn('sc fold', () => document.activeElement.blur(), foldA, foldB);
    if (fold) { fold.setAttribute('aria-label', T.unfold); fold.addEventListener('mousedown', (e) => e.preventDefault()); }

    const off = el('p', 'off'); off.setAttribute('role', 'status');
    show('wr' + (free ? ' is-free' : ''), topBar(T.back, goBack, el('div', 'two', lay4, put)), off,
      el('div', 'cols', free ? null : el('div', 'left', scs, again()), fold,
        el('div', 'sh pp', free ? el('div', 'wk', el('span', '', d.workTitle), again()) : null, ti, ed, el('div', 'fm', el('div', '', ...tools), ct))));
    at = 'write'; offNote = off;
    tally(); lit();
    if (dirty(d) && worth(d)) later();
  }
  document.addEventListener('selectionchange', () => { if (sitting && at === 'write') lit(); });

  // ── 자판 ── 가려지는 높이를 재서 쓰는 종이가 자판 위 끝까지 차게 한다.
  const vv = window.visualViewport, touch = matchMedia('(pointer: coarse)');
  let isTyping = false, whole = 0, wide = 0;
  function measure() {
    const h = vv ? vv.height : innerHeight;
    if (!isTyping || wide !== innerWidth) { whole = isTyping ? Math.max(h, innerHeight) : h; wide = innerWidth; }   // 폰을 돌리면 다시 잰다
    whole = Math.max(whole, h);
    const on = isTyping && whole - h > 100;
    dk.classList.toggle('kb', on);
    dk.style.top = on && vv ? vv.offsetTop + 'px' : '';
    dk.style.setProperty('--use', h + 'px');
    if (on) caret();
  }
  function caret() {                                     // 줄어든 종이 안에서 쓰던 줄이 보이게
    const ed = dk.querySelector('.ed'), s = getSelection();
    if (!ed || document.activeElement !== ed || !s.rangeCount) return;
    let r = s.getRangeAt(0).getBoundingClientRect();
    if (!r.height && s.anchorNode.nodeType === 1) { const n = s.anchorNode.childNodes[s.anchorOffset] || s.anchorNode; if (n.getBoundingClientRect) r = n.getBoundingClientRect(); }
    const e = ed.getBoundingClientRect();
    if (r.bottom > e.bottom - 6) ed.scrollTop += r.bottom - e.bottom + 14; else if (r.top < e.top) ed.scrollTop -= e.top - r.top + 14;
  }
  function typing(on) { if (isTyping === on) return; isTyping = on; measure(); }
  const isField = (n) => !!n && (n.classList.contains('ed') || n.classList.contains('ti'));
  // 한 박자 뒤에 본다 — 제목에서 글로 옮겨 갈 때 접혔다 펴지지 않고, 누른 자리에 커서가 놓인 뒤에 모양이 바뀐다.
  ['focusin', 'focusout'].forEach((t) => dk.addEventListener(t, () => setTimeout(() => typing(touch.matches && sitting && isField(document.activeElement)), 0)));
  if (vv) ['resize', 'scroll'].forEach((t) => vv.addEventListener(t, () => { if (sitting) measure(); }));
  addEventListener('resize', () => { if (sitting) measure(); });

  return {
    sit,
    sitting: () => sitting,
    recover,
    stamp: () => stamp,
    setMirror(on) { mirror = on; deskBtn.inert = on; drawDesk(); },
    // 서버에서 새로 받은 뒤. from은 부름이 떠날 때의 stamp다 — 그 사이 여기서 저장했으면 받은 것이 옛것이다.
    refreshed(from) {
      if (!sitting) { drawDesk(); return; }
      if (at === 'first' && !asking) { const top = dk.scrollTop, f = document.activeElement; if (!f || !dk.contains(f) || f.nodeName === 'H2') { first(); dk.scrollTop = top; } return; }
      if (at !== 'write' || !cur || !cur.id || pending || from !== stamp || dirty(cur) || col.inert) return;
      const now = drafts().find((x) => x.id === cur.id);
      if (!now) { first(); tell(T.elsewhere); } else if (now.rev > cur.rev) { begin(now, backFrom); tell(T.newer); }
    },
  };
}
