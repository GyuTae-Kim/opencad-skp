/** 562차: 저장한 윤곽 DXF를 다시 읽는 작은 읽개(시험 도우미) — 앱의 쓰기 코드(src/convert/dxf.ts)를 쓰지 않는다 */
type P2 = [number, number];
export interface DxfRing {
  layer: string;
  /** 도형 이름을 차례로("LINE ARC …") */
  types: string;
  /** 부호 없는 넓이 */
  area: number;
  closed: boolean;
  /** 564차: LWPOLYLINE의 꼭짓점 */
  pts?: P2[];
}
export interface DxfFile {
  header: Map<string, string>;
  layers: string[];
  rings: DxfRing[];
  /** 가운데 x · y · 반지름, 적힌 차례 */
  circles: { layer: string; c: P2; r: number }[];
  arcs: { c: P2; r: number; from: number; to: number }[];
  /** 이은 끝점 사이의 가장 큰 틈 */
  gap: number;
  /** 도형이 닿는 자리(호는 잘게 나눠) */
  box: [number, number, number, number];
  handles: string[];
  owners: string[];
  sections: string[];
  /** 열린 LWPOLYLINE·LINE의 점 */
  open: P2[][];
  /** 563차: TEXT — raw는 적힌 그대로, text는 \U+nnnn을 푼 것 */
  texts: { layer: string; at: P2; h: number; raw: string; text: string }[];
}

export function readDxf(text: string): DxfFile {
  const rows = text.split('\r\n');
  if (rows.pop() !== '' || rows.length % 2) throw new Error('칸과 값이 짝이 맞지 않음');
  const tags = Array.from({ length: rows.length / 2 }, (_, i): [number, string] => [Number(rows[2 * i]), rows[2 * i + 1]!]);
  const out: DxfFile = { header: new Map(), layers: [], rings: [], circles: [], arcs: [], gap: 0, box: [Infinity, Infinity, -Infinity, -Infinity], handles: [], owners: [], sections: [], open: [], texts: [] };
  const things: { section: string; type: string; tags: [number, string][] }[] = [];
  let section = '';
  let name = '';
  for (const [i, [code, v]] of tags.entries()) {
    if ((code === 5 && section !== 'HEADER') || code === 105) out.handles.push(v);
    if ([330, 340, 350, 390].includes(code)) out.owners.push(v);
    if (code === 0) {
      if (v === 'SECTION') out.sections.push((section = tags[i + 1]![1]));
      else if (v !== 'ENDSEC') things.push({ section, type: v, tags: [] });
    } else if (section === 'HEADER') {
      if (code === 9) name = v;
      else if (!out.header.has(name)) out.header.set(name, v);
    } else things[things.length - 1]?.tags.push([code, v]);
  }
  /** 이어지길 기다리는 조각: 두 끝과 ½∮(x dy − y dx) */
  let chain: { from: P2; end: P2; green: number; types: string[]; layer: string } | null = null;
  const see = ([x, y]: P2): void => {
    out.box = [Math.min(out.box[0], x), Math.min(out.box[1], y), Math.max(out.box[2], x), Math.max(out.box[3], y)];
  };
  const far = (a: P2, b: P2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
  for (const { section: s, type, tags: t } of things) {
    const all = (c: number): number[] => t.filter(([k]) => k === c).map(([, v]) => Number(v));
    const at = (c: number): number => all(c)[0]!;
    if (s === 'TABLES' && type === 'LAYER') out.layers.push(t.find(([k]) => k === 2)![1]);
    if (s !== 'ENTITIES') continue;
    const layer = t.find(([k]) => k === 8)![1];
    if (type === 'LWPOLYLINE') {
      const p = all(10).map((x, i): P2 => [x, all(20)[i]!]);
      if (p.length !== at(90)) throw new Error('꼭짓점 수가 다름');
      p.forEach(see);
      const closed = at(70) === 1;
      if (!closed) out.open.push(p);
      out.rings.push({ layer, types: type, closed, pts: p, area: closed ? Math.abs(p.reduce((n, q, i) => n + q[0] * p[(i + 1) % p.length]![1] - q[1] * p[(i + 1) % p.length]![0], 0)) / 2 : 0 });
      continue;
    }
    const [c, r]: [P2, number] = [[at(10), at(20)], at(40)];
    if (type === 'TEXT') {
      const raw = t.find(([k]) => k === 1)![1];
      out.texts.push({ layer, at: c, h: r, raw, text: raw.replace(/\\U\+([0-9A-F]{4})/g, (_, x: string) => String.fromCharCode(parseInt(x, 16))) });
      continue;
    }
    if (type === 'CIRCLE') {
      out.circles.push({ layer, c, r });
      see([c[0] - r, c[1] - r]);
      see([c[0] + r, c[1] + r]);
      out.rings.push({ layer, types: type, closed: true, area: Math.PI * r * r });
      continue;
    }
    if (type !== 'LINE' && type !== 'ARC') throw new Error(`모르는 도형 ${type}`);
    let ends: [P2, P2];
    let green: number;
    if (type === 'LINE') {
      ends = [c, [at(11), at(21)]];
      green = (ends[0][0] * ends[1][1] - ends[0][1] * ends[1][0]) / 2;
    } else {
      const from = (at(50) * Math.PI) / 180;
      let to = (at(51) * Math.PI) / 180;
      if (to <= from) to += 2 * Math.PI;
      out.arcs.push({ c, r, from: at(50), to: at(51) });
      const p = (a: number): P2 => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
      ends = [p(from), p(to)];
      for (let k = 1; k < 720; k++) see(p(from + ((to - from) * k) / 720));
      green = ((to - from) * r * r + c[0] * (ends[1][1] - ends[0][1]) - c[1] * (ends[1][0] - ends[0][0])) / 2;
    }
    ends.forEach(see);
    if (!chain) chain = { from: ends[0], end: ends[1], green, types: [type], layer };
    else {
      // 앞 조각의 끝에 이어진다. 첫 조각은 어느 끝에서 시작했는지 모르므로 둘째 조각이 정한다. 호는 늘 반시계라 거꾸로 이어질 수 있다
      const near = (p: P2): number => Math.min(far(p, ends[0]), far(p, ends[1]));
      if (chain.types.length === 1 && near(chain.from) < near(chain.end)) [chain.from, chain.end, chain.green] = [chain.end, chain.from, -chain.green];
      if (far(chain.end, ends[1]) < far(chain.end, ends[0])) [ends, green] = [[ends[1], ends[0]], -green];
      out.gap = Math.max(out.gap, far(chain.end, ends[0]));
      chain.end = ends[1];
      chain.green += green;
      chain.types.push(type);
      if (chain.layer !== layer) throw new Error('한 고리의 도면층이 다름');
    }
    if (chain.types.length > 1 && far(chain.from, chain.end) < 1e-3) {
      out.gap = Math.max(out.gap, far(chain.from, chain.end));
      out.rings.push({ layer, types: chain.types.join(' '), area: Math.abs(chain.green), closed: true });
      chain = null;
    }
  }
  if (chain) throw new Error('고리가 닫히지 않음');
  return out;
}
