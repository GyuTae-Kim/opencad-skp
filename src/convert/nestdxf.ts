/**
 * 565차: 재단 배치(nest.ts) → DXF 한 장(순수). 원판을 실제 크기로 줄지어 놓고 그 위에 부품의 윤곽을 둔다.
 *
 * - 원판의 테두리는 자르는 선이 아니므로 SHEET 도면층에 따로 둔다. 남은 토막(569차)은 SCRAP 도면층이고 제 크기로 그린다. 부품은 판 부품 DXF와 같은 도면층(OUTLINE·HOLES·POCKET·BACK·SIDE·SLOT)이다.
 * - 595차: 남은 부품(NestScrap.room)은 제 크기의 테두리를 SCRAP에, 그 안에서 쓸 수 있는 자리를 USABLE 도면층에 둔다. 그 밖에는 구멍이나 홈이 있다.
 * - 602차: 굳은 원판에서 이미 잘라 냈거나 못 쓰는 자리(NestLaid.used)는 테두리와 번호를 USED 도면층에 둔다: 비워 두면 쓸 수 있는 데로 보인다
 * - 570차: 자르고 남는 토막(offcutsOf)은 부품이 아니므로 테두리를 LEFTOVER 도면층에 따로 두고, 크기는 TEXT에 적는다.
 * - 90° 돌린 부품은 반시계로 돌리고, 뒤집은 부품은 좌우를 바꾸면서 앞면과 뒷면의 홈(POCKET과 BACK)을 맞바꾼다.
 * - 614차: 켜는 차례를 적기로 했으면 켜는 줄마다 톱날의 가운데를 SAW 도면층에 걸음의 차례로 두고, 그 번호를 줄 위에 적는다. 부품의 윤곽이 아니므로 CNC로 자를 때는 끈다
 * - 글(TEXT)은 부품 안의 왼쪽 아래에 번호와 이름, 원판 아래에 몇째 장인지와 두께·재질. 부품보다 긴 이름은 번호만 적는다. 593차: 가구가 여럿인 모형이면 어느 가구의 것인지도 적는다.
 */
import type { PlateLoop } from '../app/protocol';
import { depthName, type DxfLoop, type DxfText, dxfSteps, type P2, type Seg, slotLayer, wide } from './dxf';
import { isOver, type NestPiece, type NestPlan, type NestSheet, offcutsOf, ordered, overOf, sizeOf } from './nest';

/** 614차: 켜는 줄 하나: 톱날의 가운데(mm, 장의 왼쪽 아래에서)와 번호를 적을 자리 */
export interface SawLine {
  a: P2;
  b: P2;
  no: P2;
}
export interface NestWords {
  /** 줄마다의 이름(화면 언어로 옮긴 것) */
  names: readonly string[];
  /** 594차: 줄마다의 번호(없으면 차례 + 1) */
  nos?: readonly (number | string)[];
  /** 609차: 잘라 낸 자리의 번호 → 글(없으면 수 그대로) */
  no?: (no: number) => string;
  /** 원판 아래에 적는 글. scrap: 남은 토막이면 그 크기(569차) */
  sheet: (no: number, group: number, scrap?: NestSheet['scrap'], sheet?: NestSheet) => string;
  /** 570차: 자르고 남는 토막 안에 적는 글(크기는 mm). 없으면 토막을 그리지 않는다 */
  rest?: (length: number, width: number) => string;
  /** 593차: 앉힌 판이 든 가구(번호의 글, 없으면 빈 글). 가구를 나누지 않았으면 없다 */
  owner?: (piece: NestPiece) => string;
  /** 611차: 무늬를 이은 묶음의 이름과 몇째(아니면 빈 글) */
  match?: (piece: NestPiece) => string;
  /** 614차: 그 장을 켜는 줄들(걸음의 차례). 없으면 적지 않는다 */
  saw?: (group: NestPlan['groups'][number], sheet: NestSheet) => readonly SawLine[];
  /** 574차: 맨 위에 적을 줄(어느 EDGE 도면층이 어느 재질인지) */
  legend?: readonly string[];
}

const TURN = Math.PI / 2;
/** 조각을 뒤집고(좌우를 바꾸고) 90° 돌려 (left, base)로. size: 부품의 길이와 폭. half(611차): 거기에서 반 바퀴 더 돌린다 */
export function moved(s: Seg, over: boolean, turned: boolean, [l, w]: P2, [left, base]: P2, half = false): Seg {
  const at = ([x, y]: P2): P2 => {
    const u = over ? l - x : x;
    const [p, q] = turned ? [w - y, u] : [u, y];
    return half ? [left + (turned ? w : l) - p, base + (turned ? l : w) - q] : [left + p, base + q];
  };
  if (s.kind === 'line') return { kind: 'line', a: at(s.a), b: at(s.b) };
  if (s.kind === 'circle') return { kind: 'circle', c: at(s.c), r: s.r };
  const [from, to] = over ? [Math.PI - s.to, Math.PI - s.from] : [s.from, s.to];
  const by = (turned ? TURN : 0) + (half ? Math.PI : 0);
  return { kind: 'arc', c: at(s.c), r: s.r, from: from + by, to: to + by };
}
/** 뒤집은 부품의 도면층 */
function under(l: PlateLoop, thick: number, unit: 'mm' | 'in'): string {
  // 옆면 홈의 앞면 쪽 벽은 뒤집으면 뒤쪽 벽이다
  if (l.tall !== undefined) return slotLayer(thick - l.deep! - l.tall, l.tall, unit, l.round, l.form, l.corner);
  if (l.deep !== undefined) return `SIDE_${depthName(thick - l.deep, unit)}`;
  // 573차: 넓은 면의 원뿔과 V홈 등은 앞의 BACK을 떼거나 붙인다
  if (/^(BACK)?(DRILL|SINK|VEE|FOLD|DOVETAIL|TSLOT)_/.test(l.layer)) return l.layer.startsWith('BACK') ? l.layer.slice(4) : `BACK${l.layer}`;
  return l.layer.startsWith('POCKET_') ? l.layer.replace('POCKET', 'BACK') : l.layer.startsWith('BACK_') ? l.layer.replace('BACK', 'POCKET') : l.layer;
}

/** shapes: 줄마다의 윤곽(파일 단위), sizes: 줄마다의 길이·폭·두께(mm). 글을 조금씩 나눠 적는다 */
export function* nestDxfSteps(plan: NestPlan, shapes: readonly (readonly PlateLoop[])[], sizes: readonly (readonly [number, number, number])[], unit: 'mm' | 'in', words: NestWords): Generator<void, string> {
  const [k, fine] = unit === 'in' ? [1 / 25.4, 1e5] : [1, 1e4];
  const put = (mm: number): number => Math.round(mm * k * fine) / fine;
  // 묶음마다 원판이 다르면(566차) 칸은 가장 긴 것과 가장 넓은 것에 맞춘다(토막도 — 569차)
  const [most, broad] = plan.groups.flatMap((g) => g.sheets.map((s) => sizeOf(g, s))).reduce(([l, w], b) => [Math.max(l, b.length), Math.max(w, b.width)], [0, 0]);
  const least = unit === 'in' ? 0.125 * 25.4 : 3;
  // 원판 아래의 글 높이: 원판 긴 쪽의 1/60(3~40 mm)
  const h = Math.min(40, Math.max(least, Math.max(most, broad) / 60));
  const cell: P2 = [most + 6 * h, broad + 6 * h];
  const across = Math.min(plan.sheets, Math.max(1, Math.round(Math.sqrt((1.5 * plan.sheets * cell[1]) / cell[0]))));
  const down = Math.ceil(plan.sheets / across);
  const loops: DxfLoop[] = [];
  const texts: DxfText[] = [];
  let seen = 0;
  for (const [i, { group, g, sheet, no }] of ordered(plan).entries()) {
    const { pieces, scrap } = sheet;
    const [{ length: L, width: W }, over] = [sizeOf(group, sheet), overOf(group, sheet)];
    // 첫 줄이 맨 위, 글은 원판 아래
    const [left, base] = [(i % across) * cell[0], (down - 1 - Math.floor(i / across)) * cell[1] + 3 * h];
    const corner: P2[] = [[left, base], [left + L, base], [left + L, base + W], [left, base + W]];
    const edge = corner.map(([x, y]): P2 => [put(x), put(y)]);
    loops.push({ layer: scrap ? 'SCRAP' : 'SHEET', segs: edge.map((a, i) => ({ kind: 'line', a, b: edge[(i + 1) % 4]! })) });
    const square = (layer: string, [x, y, l, w]: readonly [number, number, number, number]): void => {
      const box = ([[x, y], [x + l, y], [x + l, y + w], [x, y + w]] as P2[]).map(([a, b]): P2 => [put(left + a), put(base + b)]);
      loops.push({ layer, segs: box.map((a, i) => ({ kind: 'line', a, b: box[(i + 1) % 4]! })) });
    };
    if (scrap?.room) square('USABLE', scrap.room);
    for (const p of sheet.laid?.used ?? []) {
      square('USED', [p.x, p.y, p.dx, p.dy]);
      const size = Math.max(least, Math.min(h, p.dy / 3));
      texts.push({ at: [put(left + p.x + Math.min(size, 0.05 * p.dx)), put(base + p.y + size)], h: put(size), text: words.no?.(p.no) ?? String(p.no) });
    }
    for (const { x, y, length, width } of words.rest ? offcutsOf(sheet, unit) : []) {
      square('LEFTOVER', [x, y, length, width]);
      const text = words.rest!(length, width);
      const size = Math.max(least, Math.min(h, width / 3, (0.9 * length) / wide(text)));
      texts.push({ at: [put(left + x + Math.min(size, 0.05 * length)), put(base + y + size)], h: put(size), text });
    }
    for (const [k, { a, b, no: at }] of (words.saw?.(group, sheet) ?? []).entries()) {
      const p = ([x, y]: P2): P2 => [put(left + x), put(base + y)];
      loops.push({ layer: 'SAW', segs: [{ kind: 'line', a: p(a), b: p(b) }] });
      texts.push({ at: p(at), h: put(Math.max(least, 0.6 * h)), text: String(k + 1), mid: true });
    }
    const said = words.sheet(no, g, scrap, sheet);
    texts.push({ at: [put(left), put(base - 1.8 * h)], h: put(Math.min(h, Math.max(least, L / wide(said)))), text: said });
    for (const piece of pieces) {
      const { row, x, y, dx, dy, turned } = piece;
      const down = isOver(over, piece);
      const at: P2 = [put(left + x), put(base + y)];
      const flat: P2 = [put(sizes[row]![0]), put(sizes[row]![1])];
      for (const l of shapes[row]!) loops.push({ layer: down ? under(l, sizes[row]![2] * k, unit) : l.layer, segs: l.segs.map((s) => moved(s, down, turned, flat, at, piece.match?.half)) });
      const part = words.nos?.[row] ?? row + 1;
      const name = `${part}. ${words.names[row]!}`;
      // 611차: 무늬를 이은 것은 묶음의 이름과 몇째인지가 가구보다 먼저다: 같은 번호끼리도 바꾸면 안 된다
      const owner = [words.match?.(piece), words.owner?.(piece)].filter(Boolean).join(' · ');
      const tall = (s: string): number => Math.min(h, dy / 3, (0.9 * dx) / wide(s));
      // 593차: 이름까지 들지 않으면 번호와 가구만, 그것도 들지 않으면 번호만
      const text = [...(owner ? [`${name} · ${owner}`, `${part} · ${owner}`] : [name]), String(part)].find((s, i, l) => i === l.length - 1 || tall(s) >= least)!;
      const size = Math.max(tall(text), Math.min(least, dy / 3));
      texts.push({ at: [put(left + x + Math.min(size, 0.05 * dx)), put(base + y + size)], h: put(size), text });
      if (++seen % 64 === 0) yield;
    }
  }
  const { legend = [] } = words;
  legend.forEach((text, k) => texts.push({ at: [0, put(down * cell[1] + (1 + 1.7 * (legend.length - 1 - k)) * h)], h: put(h), text }));
  return yield* dxfSteps(loops, [put(across * cell[0] - 6 * h), put(down * cell[1] + (legend.length ? (1 + 1.7 * legend.length) * h : 0))], unit, texts);
}
