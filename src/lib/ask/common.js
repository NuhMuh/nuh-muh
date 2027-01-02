// 물음 화면 셋(작품 페이지, 글 끝의 뒷장, 가방)이 함께 쓰는 것.
import { supabase } from '../supabaseClient.js';
import { leaveIfRejected } from '../session-guard.js';
import css from '../../styles/asking.css?inline';
import { el } from '../room/pieces.js';
export { el, btn, still } from '../room/pieces.js';

// ★모양을 글자로 받아 여기서 꽂는다. 보통처럼 부르면 Astro가 물음이 닫힌 방 화면에도 이 파일을 붙인다(01-02 빌드에서 봄).
document.head.append(el('style', '', css));

// 토큰은 쓰기 직전에 얻는다. 들고 있으면 낡는다(함정 §20).
async function freshToken() {
  try { const { data } = await supabase.auth.getSession(); if (data?.session) return data.session.access_token; } catch (e) {}
  try { const { data } = await supabase.auth.refreshSession(); if (data?.session) return data.session.access_token; } catch (e) {}
  return null;
}

// 답: 서버의 말 그대로 / { status: 'closed' } 물음이 닫혀 있다 / null 연결이 끊겼다
export async function call(payload) {
  try {
    const res = await fetch('/.netlify/functions/question', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: await freshToken(), ...payload }),
    });
    if (res.status === 404) return { status: 'closed' };
    const d = await res.json();
    if (d.status === 'error') await leaveIfRejected();   // 함정 §20-1
    return d;
  } catch (e) { return null; }
}

// 뒤로 가기로 돌아오면 브라우저가 떠날 때의 화면을 그대로 꺼낸다. 그 사이 던지거나 거둔 것이 안 보이므로 다시 읽는다.
export const onReturn = (fn) => addEventListener('pageshow', (e) => { if (e.persisted) fn(); });
