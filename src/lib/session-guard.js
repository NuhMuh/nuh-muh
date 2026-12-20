// 로그인이 거절됐는지 가려서, 거절이면 로그아웃시키고 입구(홈)로 보낸다.
//
// ★왜 이 파일이 있나 (함정 §20-1, 2026-12-20).
//   비밀번호를 바꾸면 그 계정의 기존 로그인이 서버에서 무효가 되는데, 브라우저에는 로그인 정보가
//   그대로 남아 있었다. 화면은 그것을 믿고 들어가 서버에 거절당한 채 "안쪽이 조용하구려."에 멈췄고,
//   홈의 엽서는 "이미 열쇠를 가진 이"로 보여 입력칸조차 없었다. 깨진 채 빠져나갈 길이 없었다.
//
// ★핵심은 "거절"과 "끊김"을 가르는 것이다(마틴 12-20 지시, 「발행과 알림」 §6-6과 같은 실수를 피한다).
//   우리 서버 함수의 오류 글귀로 가르지 않는다 — 함수마다 말이 다르고, 서버가 죽어도 오류가 난다.
//   대신 Supabase Auth에게 직접 "이 로그인이 아직 유효한가"를 묻는다(getUser).
//   · Auth가 답을 했고 그 답이 "무효"일 때만 거절이다.
//   · 답을 못 받았거나(네트워크 끊김) Auth 쪽이 고장 났으면(5xx) 거절이 아니다 — 로그아웃시키지 않는다.
//     로그인을 지우면 끊김이 풀린 뒤에도 다시 들어와야 하므로, 모를 때는 지우지 않는 쪽이 맞다.
//
// ★지우는 것은 로그인 정보뿐이다. 발행소의 작성 중 원고(함정 §21)는 남긴다.
// ★입구로만 보낸다. 로그인 창을 바로 여는 지름길은 만들지 않는다 — 단일 입구(물음표부터).
// ★브라우저 저장소에 상태를 새로 두지 않는다(함정 §21). 안내는 이 화면에서 잠깐 띄우고 넘어간다.
import { supabase } from './supabaseClient.js';

// 임시 문구 — 앨리 큐 1(12-20 제이크 임시). 하오체, 붉은색 금지(「세계관과 원칙」 §10-1).
export const SAY = {
  rejected: '열쇠가 더는 맞지 않소. 물음표에서 다시 들어오시오.',
  resealed: '봉인을 바꾸었소. 새 봉인으로 물음표에서 다시 들어오시오.',
};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let leaving = false;
export function isLeaving() { return leaving; }

// 'ok' — 유효하다 / 'none' — 로그인한 적 없다 / 'rejected' — Auth가 무효라고 답했다 / 'unknown' — 가릴 수 없다(끊김 등)
export async function sessionVerdict() {
  try {
    const { data: s } = await supabase.auth.getSession();
    if (!s || !s.session) return 'none';
  } catch (e) { return 'unknown'; }

  let res;
  try { res = await supabase.auth.getUser(); }
  catch (e) { return 'unknown'; }
  const { data, error } = res || {};
  if (!error && data && data.user) return 'ok';
  if (!error) return 'unknown';

  // 답을 못 받았거나 Auth가 고장 났다 — 끊김으로 본다.
  if (error.name === 'AuthRetryableFetchError' || error.name === 'AuthRefreshDiscardedError') return 'unknown';
  if (typeof error.status === 'number' && (error.status === 0 || error.status >= 500)) return 'unknown';
  // "세션이 없다"(비밀번호를 바꾸면 이것이 온다 — session_not_found)와 401·403(토큰 무효)은 거절이다.
  if (error.name === 'AuthSessionMissingError') return 'rejected';
  if (error.status === 401 || error.status === 403) return 'rejected';
  // 그 밖의 4xx — 라이브러리가 갱신을 시도하다 "되살릴 수 없다"고 판단하면 저장된 로그인을 스스로 지운다.
  // 지워졌으면 거절이고, 남아 있으면 무엇인지 모르므로 건드리지 않는다.
  try {
    const { data: after } = await supabase.auth.getSession();
    return (after && after.session) ? 'unknown' : 'rejected';
  } catch (e) { return 'unknown'; }
}

// 로그아웃 → 안내 → 입구. 여러 곳에서 동시에 불러도 한 번만 한다.
export async function leave(text) {
  if (leaving) return;
  leaving = true;
  // 서버에 "이 기기의 로그인을 닫는다"를 알리고 브라우저 쪽을 지운다. 이미 무효인 로그인이면
  // 서버가 401·403으로 답하는데 라이브러리가 그것을 무시하고 지운다. 오래 걸리면 기다리지 않는다.
  try { await Promise.race([supabase.auth.signOut({ scope: 'local' }), wait(3000)]); } catch (e) {}
  // 두 번째 망 — 위가 끝나지 않았어도 로그인 정보는 지워져 있게. sb-…-auth-token 꼴만 지운다(원고는 남는다).
  try {
    Object.keys(localStorage).filter((k) => /^sb-.+-auth-token/.test(k)).forEach((k) => localStorage.removeItem(k));
  } catch (e) {}
  showNotice(text || SAY.rejected);
  setTimeout(() => { window.location.href = '/'; }, 2600);
}

// 서버 부름이 실패한 뒤에 부른다. 거절이면 떠나고 true, 아니면 false(부른 쪽이 원래 오류 문구를 띄운다).
export async function leaveIfRejected() {
  if (leaving) return true;
  if ((await sessionVerdict()) === 'rejected') { leave(SAY.rejected); return true; }
  return false;
}

// 페이지를 열 때 한 번 — 다른 기기에서 비밀번호를 바꾼 뒤 이 기기를 새로고침한 경우를 여기서 받는다.
// 로그인한 사람에게만 Auth에 한 번 묻는다. 로그인 안 한 사람은 아무 일도 없다.
export async function guardOnLoad() {
  if ((await sessionVerdict()) === 'rejected') leave(SAY.rejected);
}

function showNotice(text) {
  if (document.getElementById('nm-leave-notice')) return;
  const n = document.createElement('div');
  n.id = 'nm-leave-notice';
  n.setAttribute('role', 'status');
  n.textContent = text;
  // 스크립트가 만드는 요소라 Astro 스코프 CSS가 안 닿는다(함정 §23) — 인라인으로 둔다. 색은 토큰만 쓴다(붉은색 없음).
  n.style.cssText = [
    'position:fixed', 'left:50%', 'top:18vh', 'transform:translateX(-50%)', 'z-index:300',
    'max-width:min(28rem, 86vw)', 'padding:1.1rem 1.5rem', 'text-align:center',
    'background:var(--paper-letter)', 'color:var(--ink)', 'border:1px solid var(--edge)',
    "font-family:'Noto Serif KR', serif", 'font-size:0.95rem', 'line-height:1.8', 'word-break:keep-all',
    'box-shadow:0 6px 24px rgba(28,35,64,0.12)',
  ].join(';');
  document.body.appendChild(n);
}
