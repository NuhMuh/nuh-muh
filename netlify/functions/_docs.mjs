// 이용약관과 개인정보 처리방침의 판. 판의 이름은 시행일이다. ★화면과 서버가 이 파일 하나를 함께 읽는다.
//   날짜를 두 군데에 적으면 화면은 동의 칸을 안 보이는데 서버는 내놓으라고 하는 날이 생겨 가입이 막힌다.
//
// ★글을 고칠 때: 있던 줄을 바꾸지 않고 새 시행일을 끝에 더한다. 회원의 동의 기록이 이 날짜를 가리킨다.
//   글은 src/policy/<이름>-<시행일>.md에 둔다. 그날 0시(한국)에 저절로 바뀌고, 그 전에는 미리 알리는 말만 나온다.

export const PRIVACY = ['2027-01-02', '2027-01-11'];
export const TERMS = ['2027-01-11'];

const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());

// 화면이 쓰는 날. 미리보기에서만 주소 끝에 ?day=2027-01-11을 붙여 그날의 화면을 볼 수 있다.
// 진짜 사이트에서는 듣지 않는다. 듣게 두면 누가 아직 시행되지 않은 글을 지금 글인 것처럼 퍼뜨릴 수 있다.
export const onPreview = (url) => /^(deploy-preview-\d+--nuh-muh\.netlify\.app|localhost)$/.test(url.hostname);
export function dayFor(url) {
  const day = url.searchParams.get('day');
  return onPreview(url) && /^\d{4}-\d{2}-\d{2}$/.test(day || '') ? day : today();
}

export const inForce = (versions, day = today()) => versions.filter((v) => v <= day).at(-1) || null;
export const coming = (versions, day = today()) => versions.find((v) => v > day) || null;
export const spoken = (v) => v.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, '$1년 $2월 $3일');
