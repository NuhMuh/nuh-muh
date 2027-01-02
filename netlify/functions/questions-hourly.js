// 한 시간마다 도는 장치. 날이 찬 물음을 되돌리고, 기한이 지난 기록을 지우고, 밀린 편지를 보낸다.
// 약관의 "30일"과 처리방침의 "그 뒤에는 지웁니다"를 사람이 누르지 않아도 지키려고 둔다.
// ★Netlify는 이것을 진짜 사이트에서만 돌린다. 미리보기에서는 안 돈다. 주소로 부를 수도 없다.
// ★표가 아직 없거나 실패해도 기록만 남긴다. 회원 화면과는 이어져 있지 않다.

import { createClient } from '@supabase/supabase-js';
import { sendDue } from './_notices.mjs';
import { isOpen, clearPractice } from './_gate.mjs';

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);

export default async () => {
  // 연 뒤에 연습이 남아 있으면 치운다. 표시가 있는 것만 지운다. 편지보다 먼저 해서 연습의 편지가 가지 않게 한다.
  if (isOpen()) try { await clearPractice(supabase, { accounts: true }); } catch (e) { console.log('practice:', e.message); }
  const { error } = await supabase.rpc('sweep_questions');
  if (error) console.log('sweep:', error.message);
  try { await sendDue(supabase, true); } catch (e) { console.log('letters:', e.message); }
  return new Response('ok');
};

export const config = { schedule: '@hourly' };
