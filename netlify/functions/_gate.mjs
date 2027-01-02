// 물음이 열렸나, 그리고 열기 전의 연습. 서버와 페이지를 그리는 쪽이 이 파일 하나로 정한다.
// 환경변수를 읽으므로 브라우저로는 보내지 않는다.
//
// 여는 스위치는 Netlify의 환경변수 QUESTIONS_OPEN 하나다. 바꾼 뒤 다시 배포해야 듣는다.
// ★약관의 시행일보다 먼저 켜도 열리지 않는다. 그 전에는 동의를 받을 약관이 없다 [캐서린, 01-02].
//
// ★연습은 미리보기 주소에서만 된다. 미리보기도 진짜 데이터베이스를 쓰므로 연습한 것에는 모두 표시를 남긴다.
//   · 연습 물음은 끝에 눈에 안 보이는 글자(MARK)가 붙는다. tidy()가 회원이 적은 것에서 이 글자를 늘 빼므로
//     진짜 물음에는 붙을 수 없다. 물음과 표시가 한 줄이라 적다가 끊겨도 표시 없는 연습이 남지 않는다.
//   · 연습 때의 동의는 판 이름이 rehearsal이다. 시행 전의 약관에 동의한 기록을 만들지 않고, 진짜 동의로 세지 않는다.
//   · 저장소가 공개라 미리보기 주소는 누구나 찾는다. 그래서 운영자와, 운영자가 신고함에서 더한 계정만 쓴다.
//   · 치울 때는 표시가 있는 것만 지운다. 연 뒤에는 한 시간마다 도는 장치도 치우고, 그 전이라도 남에게 안 보인다.
import { TERMS, inForce, onPreview } from './_docs.mjs';

export const isOpen = () => process.env.QUESTIONS_OPEN === 'yes' && !!inForce(TERMS);
export const rehearsing = (url, context) => !isOpen() && (onPreview(url) || context?.deploy?.context === 'deploy-preview');

const REHEARSAL = 'rehearsal';
export const MARK = '\u2063';
export const marked = (q) => q.body.endsWith(MARK);
export const bare = (text) => text.replaceAll(MARK, '');
export const MARKED = '%' + MARK;   // 데이터베이스에서 찾을 때
export const mayRehearse = (m) => m.member_roles.some((r) => r.role === 'operator') || m.member_agreements.some((r) => r.doc === 'practice');
export const addRehearser = { doc: 'practice', version: REHEARSAL };

// 물음을 던지려면 동의해야 하는 약관의 판. 시행 전의 연습에서는 곧 시행될 판을 보인다.
export const termsNow = () => inForce(TERMS) || TERMS[0];
export const versionToWrite = (rehearsal) => (rehearsal ? REHEARSAL : termsNow());
// 이 판부터의 동의면 된다. ★남에게 보이는 범위가 넓어지는 판을 내는 날에만 올린다. 그러면 안내가 한 번 더 나온다.
const SHOWN_SINCE = '2027-01-11';
export const agreed = (rows, rehearsal) => rows.some((r) => r.doc === 'terms'
  && (rehearsal ? r.version === REHEARSAL : r.version !== REHEARSAL && r.version >= SHOWN_SINCE));

// 첫째 공사의 신고함이 만들던 연습 물음에는 표시가 없었다. 글자가 똑같은 운영자의 것만 연습으로 본다.
export const OLD_PRACTICE = ['연습 물음 하나. 아직 가려지지 않았습니다.', '연습 물음 둘. 먼저 봐야 합니다.', '연습 물음 셋. 곧 저절로 되돌아갑니다.', '연습 물음 넷. 신고서를 기다리다 7일이 지났습니다.'];

// 연습을 치운다. accounts가 아니면 연습할 계정은 남긴다(치우고 처음부터 다시 해 볼 때).
export async function clearPractice(supabase, { operator = null, accounts = false } = {}) {
  const need = (r) => { if (r.error) throw new Error(r.error.message); return r.data; };
  const ids = need(await supabase.from('questions').select('id').like('body', MARKED)).map((q) => q.id);
  if (operator) ids.push(...need(await supabase.from('questions').select('id').eq('member_id', operator).in('body', OLD_PRACTICE)).map((q) => q.id));
  if (ids.length) {
    need(await supabase.from('question_cases').delete().in('question_id', ids));
    need(await supabase.from('questions').delete().in('id', ids));
  }
  need(await supabase.from('question_holds').delete().like('body', MARKED));
  const notes = supabase.from('member_agreements').delete().eq('version', REHEARSAL);
  need(await (accounts ? notes : notes.eq('doc', 'terms')));
  return ids.length;
}
