import { createClient } from '@supabase/supabase-js';
import { TERMS, inForce } from './_docs.mjs';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY
);

export default async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405, headers: { 'Content-Type': 'application/json' },
    });
  }

  let email, password, nickname, age14, agreed;
  try {
    const body = await req.json();
    email = body.email;
    password = body.password;
    nickname = body.nickname;
    age14 = body.age14;
    agreed = body.terms;
  } catch (e) {
    return new Response(JSON.stringify({ error: 'Invalid request' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  // 입력 검증
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return new Response(JSON.stringify({ status: 'invalid_email' }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  }
  if (!password || password.length < 8) {   // /room 비밀번호 변경(8자)과 통일
    return new Response(JSON.stringify({ status: 'weak_password' }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  }
  // 닉네임 정규화: 양끝 공백 제거 + 소문자 변환
  nickname = (nickname || '').trim().toLowerCase();
  if (!nickname) {
    return new Response(JSON.stringify({ status: 'no_nickname' }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  }
  // 형식: 영문소문자/숫자/한글/-/_ 만, 2~20자
  if (!/^[a-z0-9가-힣_-]{2,20}$/.test(nickname)) {
    return new Response(JSON.stringify({ status: 'bad_nickname' }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  }
  // 만 14세 이상 확인 — 화면만 막으면 이 함수를 직접 불러 지나갈 수 있으므로 여기서도 막는다.
  // ★회원 표와 Auth를 읽기 전에 막는다. 칸을 비운 요청에는 "이 이름은 이미 있다" 같은 것도 답하지 않는다.
  // ★true 하나만 받는다. 'false' 같은 글자도 참으로 치는 느슨한 검사는 쓰지 않는다.
  // 새로 가입할 때만 지나는 자리다. 로그인과 확인 편지는 이 함수를 거치지 않아 이미 가입한 회원은 걸리지 않는다.
  // 생년월일은 받지 않고, 표시했다는 것도 따로 저장하지 않는다.
  if (age14 !== true) {
    return new Response(JSON.stringify({ status: 'age_unchecked' }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  }
  // 이용약관 동의 — 나이와 같은 까닭으로 표를 읽기 전에 여기서도 막는다.
  // ★시행일 전에는 묻지도 적지도 않는다. 그때의 처리방침은 동의 기록을 받는다고 밝히지 않았다.
  //   그 사이 가입한 사람은 전에 가입한 회원과 같이, 물음을 처음 던지기 전에 동의를 받는다.
  // ★지금 판과 똑같은 것만 받는다. 지금 판을 함께 돌려주어 오래 열어 둔 화면이 칸을 꺼낼 수 있게 한다.
  const terms = inForce(TERMS);
  if (terms && agreed !== terms) {
    return new Response(JSON.stringify({ status: 'terms_unchecked', version: terms }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  }
  // 중복 검사
  const { data: nickDup } = await supabase
    .from('members')
    .select('id')
    .eq('nickname', nickname)
    .maybeSingle();
  if (nickDup) {
    return new Response(JSON.stringify({ status: 'nickname_taken' }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  }

  // 1. members에서 이메일 확인
  const { data: member, error: findError } = await supabase
    .from('members')
    .select('id, status')
    .eq('email', email)
    .maybeSingle();

  if (findError) {
    return new Response(JSON.stringify({ status: 'error', detail: findError.message }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  }

  // 거미를 안 거친 사람 → 거부
  if (!member) {
    return new Response(JSON.stringify({ status: 'not_initiate' }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  }

  // 이미 keyholder → 거부
  if (member.status === 'keyholder') {
    return new Response(JSON.stringify({ status: 'already_keyholder' }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  }

  // ★★⑦과 ⑧은 서로 다른 데이터를 본다 — 절대 다시 합치지 말 것.
  //   ⑦(위) = members.status 를 본다 → 진짜 정식 회원(already_keyholder)
  //   ⑧(아래) = Auth 계정 존재를 본다 → members는 pending인데 Auth에만 계정이 있는 상태
  //   즉 "이 주소로 이미 누군가 봉인을 정했다"이며, 그 사람은 keyholder가 아니다.
  //   과거 이 둘이 한 코드(already_keyholder)로 수렴해 "이미 열쇠를 가지셨습니다"라는
  //   사실과 다른 안내가 나갔다. 그것이 이 분리의 이유다.
  //
  // 판정은 createUser 호출 '전에' Auth를 조회해서 한다(사전 조회).
  // 실패 메시지 문자열 매칭은 Supabase가 문구를 바꾸면 에러 없이 조용히 다른 분기로
  // 빠지므로 쓰지 않는다. confirm.js가 이미 listUsers를 쓰는 선례가 있다.
  try {
    const { data: authList } = await supabase.auth.admin.listUsers();
    const exists = authList && authList.users
      ? authList.users.find(u => u.email === email)
      : null;
    if (exists) {
      return new Response(JSON.stringify({ status: 'account_exists' }), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      });
    }
  } catch (e) { /* 조회 실패는 아래 생성 단계의 이중 방어에 맡긴다 */ }

  // 약관 동의를 적는다. ★계정을 만들기 전에 적는다 — 뒤에 두면 적다가 실패했을 때 동의 기록 없는 계정이 남고,
  //   그 사람은 account_exists에 걸려 다시 해 볼 수도 없다. 먼저 적으면 실패해도 그대로 다시 누르면 된다.
  // 같은 판에 다시 동의하면 시각을 새로 적는다. 앞의 것은 끝나지 않은 가입의 것이다.
  if (terms) {
    const { error: agreeError } = await supabase.from('member_agreements').upsert(
      { member_id: member.id, doc: 'terms', version: terms, agreed_at: new Date().toISOString() },
      { onConflict: 'member_id,doc,version' },
    );
    if (agreeError) {
      return new Response(JSON.stringify({ status: 'error', detail: agreeError.message }), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      });
    }
  }

  // 2. Auth 계정 생성 (email_confirm:false 필수 — 안 적으면 자동 확인 처리됨)
  const { data: authData, error: authError } = await supabase.auth.admin.createUser({
    email: email,
    password: password,
    email_confirm: false,
    user_metadata: { nickname: nickname },
  });

  if (authError) {
    // 이중 방어: 사전 조회와 생성 사이의 경합(그 찰나에 계정이 생긴 경우).
    // 여기서도 같은 코드로 수렴시킨다.
    if (authError.message && authError.message.toLowerCase().includes('already')) {
      return new Response(JSON.stringify({ status: 'account_exists' }), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ status: 'error', detail: authError.message }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  }

  // 3. members를 keyholder로 전환 + 닉네임 채움
  const { error: updateError } = await supabase
    .from('members')
    .update({ status: 'pending', nickname: nickname })
    .eq('id', member.id);

  if (updateError) {
    return new Response(JSON.stringify({ status: 'error', detail: updateError.message }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  }

  // 4. 확인 메일 발송 (Supabase가 Resend SMTP 통해)
  const { error: mailError } = await supabase.auth.resend({
    type: 'signup',
    email: email,
    options: { emailRedirectTo: 'https://nuh-muh.com/welcome' },
  });
  if (mailError) {
    // 실패를 조용히 흘리지 않는다 — mail_failures에 기록(운영자 인지용).
    // ★원칙: 사용자에게 나가는 모든 발송의 실패는 mail_failures에 남는다.
    //   새 발송 유형이 생기면 kind를 추가하고 실패 기록을 붙이는 것이 기본값이며,
    //   안 붙이는 경우에만 이유를 남긴다. (마틴 판결)
    // 이 실패는 사용자가 keyholder가 되지 못한 채 멈추는 가장 치명적인 경우다.
    try {
      await supabase.from('mail_failures').insert({
        email: email, kind: 'confirm', error: mailError.message,
      });
    } catch (logErr) {
      console.log('mail_failures insert error:', logErr.message);
    }
    return new Response(JSON.stringify({ status: 'ok_no_mail', detail: mailError.message }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  }
  return new Response(JSON.stringify({ status: 'ok' }), {
    status: 200, headers: { 'Content-Type': 'application/json' },
  });
};
