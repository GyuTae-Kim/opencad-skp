/**
 * 625차: 「콘센트와 전선 구멍」(holeview.ts)에 넣은 구멍의 기억(DOM 없음). 판마다의 것이라 파일의 기억(keep.ts)에 둔다.
 *
 * - 길이는 mm다. 자리는 고른 끝에서 구멍의 가운데까지이고, 넣지 않은 칸은 null이다: 0으로 보지 않는다
 * - 628차: 자리는 처음 모형의 판의 끝에서 잰 것이다. 벽에 맞춰 끝이 옮겨진 판에서 넣은 자리도 그만큼 빼고 적는다(holejob.ts here · back): 벽을 다시 재도 구멍은 가구의 같은 자리에 있다. 그래서 0보다 작을 수 있다
 * - 판은 부품의 GUID의 길의 지문으로 알아본다(furnview.ts idOf). 한 그룹에 같은 것이 둘 이상이면 뒤에 「~몇째」
 * - 읽은 값은 하나씩 확인한다. 알아볼 수 없는 줄만 버린다
 */
export type N = number | null;
export const SHAPES = ['round', 'box', 'soft'] as const;
export type HoleShape = (typeof SHAPES)[number];
export interface KeptHole {
  /** 판 */
  id: string;
  shape: HoleShape;
  /** 고른 끝에서 가운데까지: 옆으로, 위아래(누운 판이면 앞뒤)로 */
  x: N;
  y: N;
  /** 지름이나 폭, 높이, 귀의 반지름 */
  w: N;
  h: N;
  r: N;
  /** 오른쪽(뒤) 끝에서, 위(뒤) 끝에서 잰다 */
  far: [boolean, boolean];
  /** 같은 줄의 판 모두에 */
  all: boolean;
}
export const MOST_HOLE = 1e4;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const real = (v: unknown, least = 0): N => (typeof v === 'number' && v >= least && v <= MOST_HOLE ? v : null);
export const packHoles = (l: readonly KeptHole[]): unknown[] => l.map((x) => [x.id, SHAPES.indexOf(x.shape), x.x, x.y, x.w, x.h, x.r, +x.far[0] + 2 * +x.far[1] + 4 * +x.all]);
export const readHoles = (v: unknown): KeptHole[] => list(v).flatMap((e): KeptHole[] => {
  const [id, shape, x, y, w, h, r, bits] = list(e);
  const kind = SHAPES[shape as number];
  const b = Number.isInteger(bits) ? (bits as number) : 0;
  return typeof id === 'string' && /^(?:[0-9a-f]{8}|@[\w/-]{1,60})(?:~\d{1,5})?$/.test(id) && kind ? [{ id, shape: kind, x: real(x, -MOST_HOLE), y: real(y, -MOST_HOLE), w: real(w), h: real(h), r: real(r), far: [(b & 1) > 0, (b & 2) > 0], all: (b & 4) > 0 }] : [];
});
/** 다른 파일로 이을 때: 그 파일에서의 자리로만 아는 판은 뺀다 */
export const lastingHoles = (l: readonly KeptHole[] | undefined): KeptHole[] | undefined => { const own = l?.filter((x) => !/[@~]/.test(x.id)); return own?.length ? own : undefined; };
