// 글 끝의 빈 뒷장. 남의 물음 없이 내 물음만 적는다. 대상은 방금 읽은 글의 작품이나 그 글이다 [운영자, 01-02].
// 안 적고 지나가도 걸리는 것이 없다. 비어 있을 때는 안내 한 줄뿐이다.
import { el, btn, call, onReturn, still } from './common.js';
import { LEAF as T, FAILED, LOST } from './words.js';
import { ASK_LENGTH, tidy, lengthOf } from '../../../netlify/functions/_asking.mjs';

export async function mountLeaf(wrap, articleId) {
  const info = await call({ action: 'leaf', article_id: articleId });
  if (!info || info.status !== 'ok') return;   // 닫혀 있거나, 물음을 던질 수 없는 글이거나, 못 읽었다. 글은 그대로 읽힌다

  const sheet = el('div', 'aq-sheet'), leaf = el('div', 'aq-leaf', el('div', 'aq-inn', sheet)), desk = el('div', 'aq-desk', leaf);
  const tail = el('section', 'aq-tail', desk);
  tail.setAttribute('aria-label', T.name);
  wrap.after(tail);

  let draft = '', toArticle = false, busy = false;
  const seePlace = (text, hash) => { const a = el('a', 'aq-link', text); a.href = '/work/' + encodeURIComponent(info.work.slug) + hash; return a; };

  // 적을 수 없을 때. 종이는 그대로 두고 까닭만 적는다.
  const cannot = (text) => sheet.replaceChildren(el('div', 'aq-sent', el('p', '', text), info.paused ? null : el('div', 'aq-go', seePlace(T.seeMine, ''))));

  function write(on) {
    if (info.paused) return cannot(T.paused);
    if (info.left < 1) return cannot(T.full);
    const ta = el('textarea');
    ta.rows = 2; ta.setAttribute('aria-label', T.label); ta.placeholder = T.empty; ta.value = draft;
    // ★maxlength를 쓰지 않는다. 한글은 글자를 만드는 중에 잘려 마지막 글자가 이상해질 수 있고, 세는 법도 서버와 다르다.
    const count = el('p', 'aq-count'), opts = el('div'), foot = el('div');
    const fit = () => { if (sheet.classList.contains('on')) { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; } };
    const aim = (value, kind, name) => {
      const i = el('input'); i.type = 'radio'; i.name = 'aq-aim'; i.checked = toArticle === value;
      i.addEventListener('change', () => { toArticle = value; });
      return el('label', '', i, el('small', '', kind), name);
    };
    const aims = el('fieldset', '', aim(false, T.toWork, info.work.title), aim(true, T.toArticle, info.article.title));
    aims.setAttribute('aria-label', T.aim);
    opts.append(aims, foot);
    const show = () => { sheet.classList.add('on'); opts.hidden = false; fit(); };
    ta.addEventListener('input', () => {
      draft = ta.value; fit();
      const n = lengthOf(tidy(draft));
      count.textContent = n > ASK_LENGTH - 20 ? T.count(n) : '';
      if (n <= ASK_LENGTH && say.textContent === T.tooLong) say.textContent = '';
    });
    ta.addEventListener('focus', () => {
      if (sheet.classList.contains('on')) return;
      show();
      // 폰 자판이 올라와도 고를 것과 버튼이 보이게 적는 자리를 위로 올린다.
      const y = ta.getBoundingClientRect().top;
      if (y > innerHeight * 0.3) scrollBy({ top: y - innerHeight * 0.18, behavior: still.matches ? 'auto' : 'smooth' });
    });

    const say = el('p', 'aq-why');
    say.setAttribute('role', 'status');
    // 누구에게 보이는지는 적는 동안 늘 있다. 처음 한 번의 안내는 두 번째부터 안 나오기 때문이다.
    const plain = (note = '') => {
      const go = btn('', () => {
        const text = tidy(draft);
        if (!text) return ta.focus();
        if (lengthOf(text) > ASK_LENGTH) { say.textContent = T.tooLong; return ta.focus(); }
        if (info.terms || info.guide) tell(); else send(go, {});
      }, T.send);
      say.textContent = note;
      foot.replaceChildren(el('p', 'aq-seen', T.seen), say, el('div', 'aq-act', btn('', () => { if (!busy) { draft = ''; toArticle = false; write(); } }, T.quit), go));
    };
    // 처음 던질 때 한 번. 던져지기 전에, 버튼이 있던 자리에서 묻는다. 봤는지는 서버가 안다(_gate.mjs, question.js의 before).
    const tell = () => {
      let box = null, terms = null;
      if (info.terms) {
        box = el('input'); box.type = 'checkbox'; box.autocomplete = 'off';
        const read = el('a', '', T.readTerms); read.href = '/terms'; read.target = '_blank'; read.rel = 'noopener';   // 같은 탭이면 적던 것이 사라진다
        terms = el('div', 'aq-terms', el('label', '', box, el('span', '', T.agree)), read);
        box.addEventListener('change', () => { if (box.checked) say.textContent = ''; });
      }
      const go = btn('', () => {
        if (box && !box.checked) { say.textContent = T.mustAgree; return box.focus(); }
        send(go, { guided: true, ...(info.terms ? { terms: info.terms } : {}) });
      }, T.send);
      const g = el('div', 'aq-tell', el('p', '', T.guide), el('p', '', T.guideMore), terms, say,
        el('div', 'aq-act', btn('', () => { if (!busy) { plain(); ta.focus(); } }, T.back), go));
      g.setAttribute('role', 'group'); g.setAttribute('aria-label', T.before); g.tabIndex = -1;
      say.textContent = '';
      foot.replaceChildren(g);
      g.focus({ preventScroll: true });
      g.scrollIntoView({ block: 'nearest', behavior: still.matches ? 'auto' : 'smooth' });
    };
    async function send(go, extra) {
      if (busy) return;
      busy = true; ta.readOnly = aims.disabled = go.disabled = true; go.textContent = T.sending; say.textContent = '';
      const text = tidy(draft), r = await call({ action: 'ask', body: text, ...(toArticle ? { article_id: info.article.id } : { work_id: info.work.id }), ...extra });
      busy = false; ta.readOnly = aims.disabled = go.disabled = false; go.textContent = T.send;
      if (r && r.status === 'ok') {
        draft = ''; toArticle = false; info.left -= 1; info.terms = null; info.guide = false;
        return sent(text, r.id);
      }
      if (r && r.status === 'before') { info.terms = r.terms; info.guide = r.guide; return tell(); }   // 열어 둔 사이 약관의 판이 바뀌었다
      if (r && r.detail === 'full') { info.left = 0; return cannot(T.full); }
      if (r && r.detail === 'paused') { info.paused = true; return cannot(T.paused); }
      say.textContent = r ? FAILED : LOST;   // 적은 것은 그대로 있다
    }

    sheet.classList.remove('on');
    opts.hidden = true;
    plain();
    sheet.replaceChildren(ta, count, opts);
    if (on || draft) show();
    return ta;
  }

  // 던진 것이 확인된 뒤에 날아간다. 먼저 날리면 실패했을 때 거짓말이 된다.
  function sent(text, id) {
    const done = () => {
      const again = info.left > 0 ? btn('aq-link', () => write(true).focus({ preventScroll: true }), T.another) : null;
      const said = el('div', 'aq-sent', el('p', '', T.sent), el('div', 'aq-go', seePlace(T.see, '#new-' + id), again));
      said.setAttribute('role', 'status');
      sheet.replaceChildren(said);
    };
    sheet.classList.remove('on');
    if (still.matches) return done();
    sheet.replaceChildren(el('div', 'aq-slip', text));
    setTimeout(done, 1100);
  }

  write();
  // 작품 페이지에서 거두고 뒤로 돌아왔으면 남은 수가 달라졌다. 적던 것이 있으면 건드리지 않는다.
  onReturn(async () => {
    const r = await call({ action: 'leaf', article_id: articleId });
    if (!r || r.status !== 'ok' || busy) return;
    Object.assign(info, { left: r.left, paused: r.paused, terms: r.terms, guide: r.guide });
    if (!draft && !sheet.classList.contains('on')) write();
  });

  // 뒷장은 내려오는 만큼 넘어온다. 다 넘어오면 그대로 놓인다.
  let best = 0;
  const turn = () => {
    if (best >= 1) return;
    const p = Math.min(1, Math.max(0, (innerHeight - desk.getBoundingClientRect().top) / (innerHeight * 0.6)));
    best = still.matches ? 1 : Math.max(best, p);
    const q = 1 - (1 - best) ** 2;
    leaf.style.transform = best >= 1 ? 'none' : 'perspective(' + innerWidth * 5 + 'px) rotateY(' + -(1 - q) * 78 + 'deg)';
    if (best >= 1) removeEventListener('scroll', turn);
  };
  addEventListener('scroll', turn, { passive: true });
  leaf.addEventListener('focusin', () => { best = 1; leaf.style.transform = 'none'; });   // 자판으로 바로 들어왔을 때
  turn();
}
