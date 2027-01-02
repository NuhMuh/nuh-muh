// 신고 창. 까닭을 고르면 무슨 일이 생기는지 먼저 보이고, 그다음에 신고한다.
import { el, btn, call } from './common.js';
import { REPORT as T, FAILED, LOST } from './words.js';

const bold = (text) => text.split('*').map((s, i) => (i % 2 ? el('b', '', s) : s));

// done(result)를 부른다. result: 'hidden' 바로 가렸다 / 'queued' 운영자가 본 뒤에 / 'already' / 'gone'
export function report(q, done) {
  const d = el('dialog', 'aq-report');
  d.setAttribute('aria-label', T.title);
  let reason = null, busy = false;
  const then = el('p', 'aq-then');
  then.setAttribute('role', 'status');
  const list = el('fieldset', '', ...Object.entries(T.reasons).map(([value, label]) => {
    const i = el('input');
    i.type = 'radio'; i.name = 'aq-why'; i.value = value;
    // 아동과 청소년은 묻히지 않게 이 줄만 진하게 [앨리]
    return el('label', value === 'minor' ? 'aq-grave' : '', i, label);
  }));
  list.setAttribute('aria-label', T.why);
  list.addEventListener('change', (e) => {
    reason = e.target.value; send.disabled = false;
    then.replaceChildren(...bold(T.then(reason)));
    then.scrollIntoView({ block: 'nearest' });
  });
  const close = () => { if (!busy) d.close(); };
  const quit = btn('', close, T.quit);
  const send = btn('', async () => {
    if (busy) return;
    busy = true; send.disabled = quit.disabled = list.disabled = true; send.textContent = T.sending;
    const r = await call({ action: 'report', id: q.id, reason });
    busy = false; send.textContent = T.send; send.disabled = quit.disabled = list.disabled = false;
    const gone = r && r.status === 'error' && r.detail === 'not reportable';
    if (!gone && (!r || r.status !== 'ok')) { then.textContent = r ? FAILED : LOST; return; }
    const result = gone ? 'gone' : r.result, end = btn('', close, T.close);
    const said = el('p', '', gone ? T.gone : result === 'already' ? T.already : T.done(result, reason));
    said.setAttribute('role', 'status');
    d.replaceChildren(el('div', 'aq-done', said, el('div', 'aq-act', end)));
    end.focus();
    done(result);
  }, T.send);
  send.disabled = true;
  d.append(el('h2', '', T.title), el('p', 'aq-rq', q.body, el('i', '', q.who)), list, then, el('div', 'aq-act', quit, send));
  d.addEventListener('cancel', (e) => { if (busy) e.preventDefault(); });
  d.addEventListener('click', (e) => { if (e.target === d) close(); });   // 창 밖
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
}
