/**
 * 주석(치수·지시선·보조선·단면 기호)을 세계 선분으로 그리는 순수 함수들. scene.ts가 배치마다 변환을 곱한 점으로 부른다.
 *
 * 치수선 배치는 비공개 참조 뷰어와 같다:
 *   A = S + offset, B = (잰 축이 있으면) A + u·((E−S)·u), 아니면 E + offset. 잰 값 = |(E−S)·u|(축이 없으면 |E−S|).
 *   연장선 S→A·E→B(길이가 있을 때만)는 치수선 너머로 조금 더 긋는다.
 * 뷰어는 끝 표시·연장선 넘침을 화면 크기(9·6 화소)로 그린다. 장면 선분은 세계 좌표라 크기를 정할 수 없으므로 치수·지시선은
 * 선(치수선·연장선·지시선)만 장면 선분으로 내고, 끝 표시·연장선 넘침은 자리·방향만 표시 목록(MarkSink → meta.annotationMarks)으로 넘겨
 * 앱이 덧그림 층에 매 화면 같은 화소 크기로 그린다(linearLines·leaderLines·radialLines). 단면 기호는 그룹 크기에 맞춘 세계 크기 그대로(endMark).
 * 끝 표시 꼴(빗금·점·열린·닫힌 화살표)도 뷰어를 따랐다(화살 날개 ±20°, 닫힌 화살은 밑변과 채움선 몇 개).
 */
import type { Vec3 } from './meta';

export type Arrow = 'none' | 'slash' | 'dot' | 'closed' | 'open';

export const add = (a: readonly number[], b: readonly number[]): Vec3 => [a[0]! + b[0]!, a[1]! + b[1]!, a[2]! + b[2]!];
export const sub = (a: readonly number[], b: readonly number[]): Vec3 => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
export const mulS = (a: readonly number[], s: number): Vec3 => [a[0]! * s, a[1]! * s, a[2]! * s];
export const dot = (a: readonly number[], b: readonly number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
export const cross = (a: readonly number[], b: readonly number[]): Vec3 => [
  a[1]! * b[2]! - a[2]! * b[1]!,
  a[2]! * b[0]! - a[0]! * b[2]!,
  a[0]! * b[1]! - a[1]! * b[0]!,
];
export const len = (a: readonly number[]): number => Math.hypot(a[0]!, a[1]!, a[2]!);
/** 단위 벡터(길이가 0이거나 비유한이면 null) */
export function unit(a: readonly number[]): Vec3 | null {
  const l = len(a);
  return l > 1e-12 && Number.isFinite(l) ? [a[0]! / l, a[1]! / l, a[2]! / l] : null;
}
export const isVec = (v: readonly number[] | undefined): v is Vec3 =>
  !!v && v.length >= 3 && Number.isFinite(v[0]) && Number.isFinite(v[1]) && Number.isFinite(v[2]);

/** d(단위)에 수직인 단위 벡터 하나 — ref(단위, 선택)가 있으면 그 쪽으로 */
export function perpendicular(d: Vec3, ref?: Vec3 | null): Vec3 {
  if (ref) {
    const p = unit(sub(ref, mulS(d, dot(ref, d))));
    if (p) return p;
  }
  const ax = Math.abs(d[0]);
  const ay = Math.abs(d[1]);
  const az = Math.abs(d[2]);
  const axis: Vec3 = az <= ax && az <= ay ? [0, 0, 1] : ay <= ax ? [0, 1, 0] : [1, 0, 0];
  return unit(cross(cross(d, axis), d)) ?? [0, 0, 1];
}

/** 선분 하나를 쌓는다 */
export function seg(out: number[], a: readonly number[], b: readonly number[]): void {
  out.push(a[0]!, a[1]!, a[2]!, b[0]!, b[1]!, b[2]!);
}

export interface LinearLayout {
  a: Vec3;
  b: Vec3;
  extA: [Vec3, Vec3] | null;
  extB: [Vec3, Vec3] | null;
  value: number;
}

/** 선형 치수 배치(세계): S·E 끝점, off 띄움 벡터, axis 잰 축(단위) */
export function linearLayout(S: Vec3, E: Vec3, off: Vec3 | null, axis: Vec3 | null): LinearLayout {
  const a = off ? add(S, off) : S;
  const along = axis ? dot(sub(E, S), axis) : 0;
  const b = axis ? add(a, mulS(axis, along)) : off ? add(E, off) : E;
  const value = axis ? Math.abs(along) : len(sub(E, S));
  // 429차: 연장선 문턱은 치수 크기(|E − S|)에 맞춘다(428차 xfNormal처럼 배율과 상관없이). 절대 1e-9인치는 아주 작은 배율(1e-7)로 놓인 컴포넌트 안
  // 치수의 짧은 띄움(0.001인치 → 세계 1e-10)에 걸려, 1배로 놓으면 그리는 연장선과 그 넘침 표시가 말없이 빠졌다
  const tol = 1e-9 * len(sub(E, S));
  return { a, b, extA: len(sub(a, S)) > tol ? [S, a] : null, extB: len(sub(b, E)) > tol ? [E, b] : null, value };
}

/**
 * 끝 표시 하나(세계 선분). p 끝점, dir = 그 끝을 향하는(바깥쪽) 선 방향(단위), perp = 치수 평면에서 선에 수직(단위), size = 표시 크기
 */
export function endMark(out: number[], p: Vec3, dir: Vec3, perp: Vec3, kind: Arrow | undefined, size: number): void {
  if (!kind || kind === 'none' || !(size > 0)) return;
  if (kind === 'slash') {
    // 선과 45°, 두 끝 모두 같은 쪽으로("/")
    const s = unit(add(dir, perp));
    if (!s) return;
    seg(out, add(p, mulS(s, -size / 2)), add(p, mulS(s, size / 2)));
    return;
  }
  if (kind === 'dot') {
    // 작은 팔각형
    const r = size * 0.18;
    let prev: Vec3 | null = null;
    for (let i = 0; i <= 8; i++) {
      const t = (i / 8) * Math.PI * 2;
      const q = add(p, add(mulS(dir, Math.cos(t) * r), mulS(perp, Math.sin(t) * r)));
      if (prev) seg(out, prev, q);
      prev = q;
    }
    return;
  }
  // 화살: 끝점에서 안쪽으로 ±20° 날개
  const c = Math.cos((20 * Math.PI) / 180);
  const s = Math.sin((20 * Math.PI) / 180);
  const l = size * 1.1;
  const tipA = add(p, mulS(add(mulS(dir, -c), mulS(perp, s)), l));
  const tipB = add(p, mulS(add(mulS(dir, -c), mulS(perp, -s)), l));
  seg(out, p, tipA);
  seg(out, p, tipB);
  if (kind === 'closed') {
    seg(out, tipA, tipB);
    for (const t of [0.2, 0.4, 0.6, 0.8]) seg(out, p, add(mulS(tipA, 1 - t), mulS(tipB, t)));
  }
}

/** 끝 표시 꼴 번호(meta.annotationMarks.kind): 1 빗금 · 2 점 · 3 닫힌 화살 · 4 열린 화살 */
export const MARK_KIND: Readonly<Record<Exclude<Arrow, 'none'>, number>> = Object.freeze({ slash: 1, dot: 2, closed: 3, open: 4 });
/** 표시 꼴 번호: 연장선 넘침(그 점에서 dir 쪽으로 선을 조금 더 긋는다) */
export const MARK_OVERSHOOT = 5;

/**
 * 화면 크기로 그릴 표시 하나를 받는다: p 끝점(세계), dir 바깥 방향(단위 — 화살은 이쪽을 가리킨다, 넘침은 이쪽으로 긋는다),
 * perp 치수 평면에서 선에 수직(단위), kind 꼴 번호, span 그 표시가 붙은 선의 세계 길이(짧은 선은 앱이 표시를 줄인다)
 */
export type MarkSink = (p: Vec3, dir: Vec3, perp: Vec3, kind: number, span: number) => void;

/** 끝 표시 하나를 표시 목록으로(없음·모르는 꼴은 넣지 않는다) */
export function pushEndMark(marks: MarkSink, p: Vec3, dir: Vec3, perp: Vec3, kind: Arrow | undefined, span: number): void {
  if (!kind || kind === 'none') return;
  const k = MARK_KIND[kind];
  if (k) marks(p, dir, perp, k, span);
}

/** 선형 치수: 치수선 + 연장선(치수선까지)은 선분으로, 두 끝 표시·연장선 넘침은 표시 목록으로 */
export function linearLines(out: number[], L: LinearLayout, perp: Vec3, arrow: Arrow | undefined, marks: MarkSink): void {
  seg(out, L.a, L.b);
  const span = len(sub(L.b, L.a));
  for (const ext of [L.extA, L.extB]) {
    if (!ext) continue;
    seg(out, ext[0], ext[1]);
    const d = unit(sub(ext[1], ext[0]));
    if (d) marks(ext[1], d, perp, MARK_OVERSHOOT, span);
  }
  const d = unit(sub(L.b, L.a));
  if (!d) return;
  pushEndMark(marks, L.a, mulS(d, -1), perp, arrow, span);
  pushEndMark(marks, L.b, d, perp, arrow, span);
}

/** 선 P + t·d를 상자에 맞춰 자른 [t0, t1]. 상자를 지나지 않으면 null */
export function clipLine(P: Vec3, d: Vec3, min: readonly number[], max: readonly number[]): [number, number] | null {
  let t0 = -Infinity;
  let t1 = Infinity;
  for (let i = 0; i < 3; i++) {
    const p = P[i]!;
    const v = d[i]!;
    if (Math.abs(v) < 1e-15) {
      if (p < min[i]! || p > max[i]!) return null;
      continue;
    }
    let a = (min[i]! - p) / v;
    let b = (max[i]! - p) / v;
    if (a > b) [a, b] = [b, a];
    if (a > t0) t0 = a;
    if (b < t1) t1 = b;
    if (t0 > t1) return null;
  }
  return Number.isFinite(t0) && Number.isFinite(t1) ? [t0, t1] : null;
}

/** 열 우선 4×4의 실제 3×3 열(이동 없는 아핀 변환이 나눔수 m[15]를 가지면 그만큼 나눈다) */
export function linearColumns(m: ArrayLike<number>): [Vec3, Vec3, Vec3] {
  const w = m[3] === 0 && m[7] === 0 && m[11] === 0 && m[15] !== 0 && Number.isFinite(m[15]) ? m[15]! : 1;
  return [
    [m[0]! / w, m[1]! / w, m[2]! / w],
    [m[4]! / w, m[5]! / w, m[6]! / w],
    [m[8]! / w, m[9]! / w, m[10]! / w],
  ];
}

/** 3×3 여인수 행렬 열(k0 = c1×c2, k1 = c2×c0, k2 = c0×c1 = det·M⁻ᵀ)과 행렬식 */
export function cofactor(m: ArrayLike<number>): { k: Float64Array; det: number } {
  const [c0, c1, c2] = linearColumns(m);
  const k0 = cross(c1, c2);
  const k1 = cross(c2, c0);
  const k2 = cross(c0, c1);
  return { k: Float64Array.of(...k0, ...k1, ...k2), det: dot(c0, k0) };
}

/** 열 우선 4×4로 점 옮기기(w로 나눈다) */
export function xfPoint(m: ArrayLike<number>, p: readonly number[]): Vec3 {
  const x = p[0]!;
  const y = p[1]!;
  const z = p[2]!;
  let w = m[3]! * x + m[7]! * y + m[11]! * z + m[15]!;
  if (!w) w = 1;
  return [
    (m[0]! * x + m[4]! * y + m[8]! * z + m[12]!) / w,
    (m[1]! * x + m[5]! * y + m[9]! * z + m[13]!) / w,
    (m[2]! * x + m[6]! * y + m[10]! * z + m[14]!) / w,
  ];
}

/** 열 우선 4×4의 3×3으로 벡터 옮기기 */
export function xfVector(m: ArrayLike<number>, v: readonly number[]): Vec3 {
  const [c0, c1, c2] = linearColumns(m);
  return [c0[0] * v[0]! + c1[0] * v[1]! + c2[0] * v[2]!, c0[1] * v[0]! + c1[1] * v[1]! + c2[1] * v[2]!, c0[2] * v[0]! + c1[2] * v[1]! + c2[2] * v[2]!];
}

/**
 * 법선 옮기기(역전치, 거울상이면 방향을 바로잡는다). 단위, 못 하면 null.
 * 428차: 문턱은 여인수 × 법선 항 크기에 맞춘다(394차 xfPlane처럼 배율과 상관없이). 절대 문턱(unit의 1e-12)은 여인수(배율²)에 걸려 1e-6보다 작게 놓인
 * 컴포넌트 안 치수 법선이 null이 되었고, 끝 표시가 치수 평면이 아니라 아무 수직으로 서서 그려졌다. 행렬식 0으로 정말 0이 되는 축(과 그 반올림 찌꺼기)만 null
 */
export function xfNormal(m: ArrayLike<number>, n: readonly number[]): Vec3 | null {
  const { k, det } = cofactor(m);
  const s = det < 0 ? -1 : 1;
  const n0 = n[0]!;
  const n1 = n[1]!;
  const n2 = n[2]!;
  const t = [k[0]! * n0, k[3]! * n1, k[6]! * n2, k[1]! * n0, k[4]! * n1, k[7]! * n2, k[2]! * n0, k[5]! * n1, k[8]! * n2];
  const v: Vec3 = [s * (t[0]! + t[1]! + t[2]!), s * (t[3]! + t[4]! + t[5]!), s * (t[6]! + t[7]! + t[8]!)];
  let mag = 0;
  for (const x of t) mag += Math.abs(x);
  const l = len(v);
  return l > 1e-12 * mag && Number.isFinite(l) ? [v[0] / l, v[1] / l, v[2] / l] : null;
}

/**
 * 평면 a·x+b·y+c·z+d = 0(남는 쪽 ≥ 0)을 m으로 옮긴 세계 평면((a,b,c) 단위). 못 하면 null.
 * 394차: 평면 옮기기는 M⁻ᵀ라 3×3 행렬식이 0인(0 배율·한 축 0 배율 — 뒤집을 수 없는) 행렬은 null — 법선이 납작해진 축이면 여인수가 0이 아니어서
 * 상(像) 평면으로 「옮겨져」 활성이면 z < 0을 경고 없이 잘랐다. 법선은 여인수 길이로 나눠(xfNormal의 1e-12 문턱 없이) 작은 배율(1e-6)도 옮긴다
 */
export function xfPlane(m: ArrayLike<number>, plane: readonly number[]): [number, number, number, number] | null {
  const n = [plane[0]!, plane[1]!, plane[2]!];
  const l2 = dot(n, n);
  if (!(l2 > 0) || !Number.isFinite(plane[3])) return null;
  const { k, det } = cofactor(m);
  if (det === 0 || !Number.isFinite(det)) return null;
  const s = det < 0 ? -1 : 1;
  const v: Vec3 = [
    s * (k[0]! * n[0]! + k[3]! * n[1]! + k[6]! * n[2]!),
    s * (k[1]! * n[0]! + k[4]! * n[1]! + k[7]! * n[2]!),
    s * (k[2]! * n[0]! + k[5]! * n[1]! + k[8]! * n[2]!),
  ];
  const l = len(v);
  const p0 = xfPoint(m, mulS(n, -plane[3]! / l2));
  if (!(l > 0) || !Number.isFinite(l) || !isVec(p0)) return null;
  const n2: Vec3 = [v[0] / l, v[1] / l, v[2] / l];
  return [n2[0], n2[1], n2[2], -dot(n2, p0)];
}

/**
 * 518차: 단면 기호 글(단면 평면의 「기호」)을 둘 자리 둘 — sectionSymbol의 화살 둘 끝 너머(화살 길이의 반만큼 더, 남는 쪽). 크기가 없으면 null.
 * SketchUp은 단면 평면의 기호(세 글자까지)를 모형 창의 단면 표시에 보인다(검색 요지 — SketchUp 블로그 「Five things you need to know about Section Planes in
 * SketchUp Pro」, C API SUSectionPlaneRef·Ruby API SectionPlane 설명). 정확한 자리는 근거가 없어 이 기호 그림의 화살 끝으로 정했다(결정 2026-12-17 — 원칙: 읽은 글은 보인다)
 */
export function sectionSymbolLabels(center: Vec3, n: Vec3, size: number, half?: readonly Vec3[]): [Vec3, Vec3] | null {
  if (!(size > 0)) return null;
  const u = sectionSides(n, size, half)[0];
  // sectionSymbol의 화살 길이(size × 0.35)의 1.5배 — 화살촉 너머
  const out = mulS(n, size * 0.35 * 1.5);
  return [add(sub(center, u), out), add(add(center, u), out)];
}

/**
 * 544차: 단면 기호 사각형의 두 변(가운데에서 변 가운데까지의 벡터 — 화살과 기호 글을 서로 떨어지게 두려고 긴 변부터). 묶음 상자(half = 상자 축마다 반 길이 벡터)를 평면에 옮긴 폭에 여유(반 대각선 size의 1/10)를 더한다.
 * SketchUp은 단면 평면을 그 묶음의 형상을 모두 감싸는 크기로 그린다(공식 포럼 "Section Plane size" 2020-12-10 — README 「화면 맞춤 범위」). 전에는 한 변이 상자 대각선인
 * 정사각형이라 긴 모형의 앞·위 보기에서 모형 높이의 몇 배로 화면 밖까지 나갔다. 상자를 모르면(half 없음) 전처럼 정사각형
 */
function sectionSides(n: Vec3, size: number, half?: readonly Vec3[]): [Vec3, Vec3] {
  const side = (a: Vec3): Vec3 => mulS(a, half ? half.reduce((s, h) => s + Math.abs(dot(h, a)), size * 0.1) : size);
  const u = perpendicular(n);
  const a = side(u);
  const b = side(cross(n, u));
  return dot(b, b) > dot(a, a) ? [b, a] : [a, b];
}

/** 단면 기호: 평면 위 center를 가운데로 한 사각형(sectionSides)과 남는 쪽(+법선)을 가리키는 화살 둘(길이는 묶음 상자의 반 대각선 size의 0.35배) */
export function sectionSymbol(out: number[], center: Vec3, n: Vec3, size: number, half?: readonly Vec3[]): void {
  if (!(size > 0)) return;
  const [u, v] = sectionSides(n, size, half);
  const corner = (a: number, b: number): Vec3 => add(center, add(mulS(u, a), mulS(v, b)));
  const q = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
  for (let i = 0; i < 4; i++) seg(out, q[i]!, q[(i + 1) % 4]!);
  const shaft = size * 0.35;
  for (const side of [-1, 1]) {
    const base = add(center, mulS(u, side));
    const tip = add(base, mulS(n, shaft));
    seg(out, base, tip);
    endMark(out, tip, n, unit(u)!, 'open', shaft * 0.35);
  }
}
