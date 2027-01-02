// 작품 페이지의 글 카드 — 어느 카드를 어떤 비율로 둘지 정한다.
// 서버(처음 그릴 때)와 브라우저(이미지를 재고 난 뒤)가 같은 함수를 쓴다.
// 둘이 따로 정하면 페이지가 뜬 직후 카드 폭이 바뀌어 화면이 흔들린다.

// 높이는 모두 같고 가로 비율만 다르다 [운영자, 01-02 "셋 다 비율 좋은데? 섞어서"]
export const RATIOS = [1.5, 1.75, 2];

// 아직 재지 못한 이미지는 16:9로 친다. 저장소의 이미지가 모두 그 근처라,
// 재고 난 뒤에도 처음 정한 비율이 그대로 남는 경우가 대부분이다.
const UNKNOWN = 16 / 9;
const CROP_OK = 0.2;    // 이만큼까지 잘리는 것은 허락한다. 가장 가까운 비율만 고르면 전부 7:4가 되어 안 섞인다.
                        // 모형은 16%였으나 저장소의 이미지 하나(1.86)가 3:2에서 19% 잘려 늘 빠졌다
const STAND = 0.25;     // 세로·정사각 이미지가 이보다 많이 잘리면 자르지 않고 카드 오른쪽에 세운다

const TURN = [1, 2, 0];   // 7:4, 2:1, 3:2 차례로 돌린다. 글이 한 편이면 7:4다

const lost = (a, b) => 1 - Math.min(a / b, b / a);

/**
 * @param {(number|null)[]} images 오래된 글부터. 이미지의 가로÷세로, 없거나 모르면 null
 * @param {(index: number, ratio: number, stand: boolean) => boolean} [fits] 제목이 들어가는가. 서버는 잴 수 없어 비워 둔다
 * @returns {{ ratio: number, stand: boolean }[]}
 *
 * 오래된 글부터 세는 까닭: 새 글이 앞에 와도 이미 있던 카드의 모양이 그대로다.
 * 차례를 자리로만 세는 까닭: 앨리의 모형은 "가장 오래 안 나온 비율"을 골랐는데, 그러면 세로 이미지
 * 하나를 재고 나서 그보다 새 카드들의 폭까지 줄줄이 바뀌었다. 지금은 그 카드 하나만 바뀐다.
 */
export function pickRatios(images, fits = () => true) {
  return images.map((image, index) => {
    const r = image || UNKNOWN;
    const loss = RATIOS.map(x => lost(r, x));
    const near = loss.indexOf(Math.min(...loss));
    // 파노라마처럼 아주 긴 이미지도 많이 잘리지만, 세우면 카드보다 넓어진다. 그래서 가로 이미지는 세우지 않는다
    const stand = r < RATIOS[0] && loss[near] > STAND;

    const order = [0, 1, 2].map(n => TURN[(index + n) % TURN.length]);
    let able = order.filter(k => stand || loss[k] <= CROP_OK);
    if (!able.length) able = [near];

    let k = able.find(k => fits(index, RATIOS[k], stand));
    if (k === undefined) k = RATIOS.findIndex((x, i) => i > near && fits(index, x, stand));
    if (k < 0) k = RATIOS.length - 1;   // 가장 긴 비율에도 안 들어가는 제목은 CSS가 세 줄에서 줄인다
    return { ratio: RATIOS[k], stand };
  });
}
