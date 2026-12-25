/** 600차: 장면이 넷인 작은 모형(시험 전용): 600 × 300 × 700 상자와 그 앞의 문, 뒤의 벽(태그 「벽」), 치수 하나와 글 하나, x = 200의 단면 */
import { drilled } from './mateents';
import { type Model, type V, vffOf } from './twowriters';

const f = (v: number): number => v / 25.4;
const P = (...v: number[]): V => v.map(f) as V;
const at = (def: number, x: number, y: number, z: number, layer = 0): object => ({ kind: 'component', def, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, f(x), f(y), f(z), 1], layer });
export const EYE: V = [2000, -2400, 1500];
export const sheetFile = (pages = true): Uint8Array => vffOf({
  layers: ['Untagged', '벽'].map((name) => ({ name })),
  defs: [[600, 300, 700], [290, 20, 700], [1500, 50, 1400]].map((s, i) => ({ name: `것${i}`, kind: 'component', ents: drilled(s as V) })),
  fonts: [{ face: 'Arial', points: 12 }],
  dimDefaults: { font: 0, color: [0, 0, 0], arrow: 1, aligned: true, textPos: 1 },
  textDefaults: { font: 0, leaderFont: 0, color: [0, 0, 0], leaderColor: [0, 0, 0], leaderType: 1, arrow: 3 },
  root: {
    insts: [at(0, 0, 0, 0), at(1, 0, -20, 0), at(2, -400, 350, 0, 1)],
    sections: [{ plane: [1, 0, 0, -f(200)], name: '가운데', symbol: 'A', active: false }],
    dims: [{ start: P(0, -20, 0), end: P(600, -20, 0), normal: [0, -1, 0], xaxis: [1, 0, 0], alignment: 0, offset: f(-100), aligned: true, font: 0, arrow: 1 }],
    texts: [{ text: '합판\n18T', at: P(500, 0, 500), leader: P(300, 0, 100), type: 1, arrow: 3, font: 0 }],
  },
  ...(pages ? { pages: [
    { name: '정면도', camera: { eye: P(300, -3000, 350), target: P(300, 0, 350), up: [0, 0, 1], perspective: false, height: f(2000) }, layers: [1], sections: [] },
    { name: '=단면', camera: { eye: P(-3000, 150, 350), target: P(0, 150, 350), up: [0, 0, 1], perspective: false, height: f(1000) }, layers: [1], sections: [{ index: 0 }] },
    { name: '투시', camera: { eye: P(...EYE), target: P(300, 100, 300), up: [0, 0, 1], perspective: true, fov: 40 }, layers: [], sections: [] },
    { name: '정면도', camera: { eye: P(290, -3000, 600), target: P(290, 0, 600), up: [0, 0, 1], perspective: false, height: f(200) }, layers: [1], sections: [] },
  ] } : {}),
  options: [['UnitsOptions', [['LengthUnit', { i32: 2 }], ['LengthFormat', { i32: 0 }], ['LengthPrecision', { i32: 0 }]]]],
} as unknown as Model);
/** 602차: 33.3° 돌려 놓은 600 × 300 × 700 상자. 장면 둘은 그 앞면에 똑바로 선 입면과, 거기서 10° 비켜 본 것이다 */
export const TILT = 33.3;
export const tiltedFile = (): Uint8Array => {
  const [c, s] = [Math.cos((TILT * Math.PI) / 180), Math.sin((TILT * Math.PI) / 180)];
  const look = (deg: number): V => { const a = ((TILT + deg) * Math.PI) / 180; return P(3000 * Math.sin(a), -3000 * Math.cos(a), 350); };
  return vffOf({
    defs: [{ name: '상자', kind: 'component', ents: drilled([600, 300, 700]) }],
    root: { insts: [{ kind: 'component', def: 0, m: [c, -s, 0, s, c, 0, 0, 0, 1, 0, 0, 0, 1] }] },
    pages: [0, 10].map((deg) => ({ name: deg ? '비스듬' : '입면', camera: { eye: look(deg), target: P(0, 0, 350), up: [0, 0, 1], perspective: false, height: f(2000) }, layers: [], sections: [] })),
    options: [['UnitsOptions', [['LengthUnit', { i32: 2 }], ['LengthFormat', { i32: 0 }], ['LengthPrecision', { i32: 0 }]]]],
  } as unknown as Model);
};
