/**
 * 593차: 「판 부품」 탭에서 고친 것을 파일마다 이 브라우저 localStorage의 한 열쇠에 기억한다(DOM 없음) — 가구 번호와 앞(furnview.ts), 부품마다 90° 돌리기(nestview.ts), 작업 묶음에 넣을 것(packview.ts).
 * 전에는 파일을 다시 열거나 「다시 찾기」를 누르면 처음으로 돌아갔다. 작업장은 같은 파일을 며칠에 걸쳐 다시 연다.
 *
 * - 파일은 내용의 지문(SHA-256)으로 알아본다(guidestore.ts와 같은 열쇠). 파일과 부품의 이름은 두지 않고 지문만 둔다
 * - 원판 · 원재 · 톱날 · 종이 · 이름표 용지 · 엣지로 고른 재질은 작업장의 것이라 파일과 상관없이 기억한다(neststore.ts · barstore.ts · paperstore.ts · labelstore.ts · edgestore.ts).
 *   남은 토막은 자르면 없어지고, 「넣을 가구 번호」는 그때 한 번 뽑는 것이라 기억하지 않는다
 * - 내용이 다른 파일이면 그 파일의 앞 판을 찾아 맞는 것만 되살린다. 앞 판인지는 놓인 것의 GUID가 절반 넘게 남아 있는지로, 그런 번호가 없는 파일은 같은 이름의 파일에 자리나 이름과 크기가 맞는 묶음이 있는지로 본다
 * - 묶음의 짝은 두 판 견주기(compare.ts)의 차례를 따른다: GUID가 같고, 그런 것이 절반 넘게 이어지거나 이름 · 정의 · 놓인 꼴 · 자리 가운데 하나가 받쳐 줄 때 → 같은 자리에 같은 크기 → 하나뿐인 이름에 같은 크기.
 *   GUID가 이어지는 파일에서 짝을 찾지 못한 것은 지운 것과 새로 놓은 것이다. 둘 이상이 맞거나 이름과 자리가 서로 다른 것을 가리키면 짓지 않는다: 틀린 가구에 되살리는 것이 가장 나쁘다
 * - 596차: 철물 목록에서 빼거나 넣은 종류도 둔다. 정의의 이름과 크기, 재질로 알아보므로 고친 파일에서도 그대로다
 * - 597차: 어느 층에서 셀지 고른 묶음과, 철물의 조각을 부품 목록에 둘지도 둔다. 묶음의 판의 수(Mark.n)는 뺀 철물까지 센 것이다: 빼고 넣는 것으로 묶음을 알아보지 못하게 되지 않는다
 * - 598차: 재료비 셈에서 이 파일에 넣은 값과, 이 파일에만 드는 비용(배송 · 인건비)도 둔다(costview.ts)
 * - 603차: 조립 설명서에서 고친 차례도 가구마다 둔다(stepview.ts). 부품은 GUID의 길의 지문으로 알아보고, 그런 것이 없으면 노드의 번호라 그 파일에서만 쓴다
 * - 605차: 만들기 전 점검에서 문마다 고른 경첩의 쪽(607차: 미는 문과 이어 접는 문도)도 둔다(checkview.ts). 문을 알아보는 것은 조립 차례와 같고, 표시와 함께 다른 기기로 옮긴다
 * - 605차: 견적서에서 이 파일에 적은 것(가구마다 고친 이름과 값, 더한 줄, 받는 사람)과 낸 견적들도 둔다(quotestore.ts). 다른 기기로 옮기는 파일에는 담지 않는다
 * - 612차: 가구가 하나뿐이라 나누지 않은 파일의 앞도 둔다(lone). 가구 번호와 따로 적는다: 번호까지 적으면 다음 판에서 더한 장의 번호가 밀린다
 * - 615차: 마감의 안도 둔다(finishview.ts): 안의 이름과, 어느 갈래의 어느 재질을 무엇으로 바꾸는지. 재질은 지문으로 적는다
 * - 611차: 무늬를 이을 묶음도 둔다(matchjob.ts). 부품을 알아보는 것은 조립 차례와 같다
 * - 608차: 설치도에서 고른 것(installs.ts)도 두고, 설치했다고 표시한 것은 작업장의 표시와 함께 둔다
 * - 601차: 작업장에서 부품마다 한 표시(잘랐음 · 가공함 · 조립함)도 둔다(shopmarks.ts). 다른 기기로 옮기는 파일은 표시와 부품 번호, 가구 번호만 담는다(workFile)
 * - 602차: 자르기 시작한 원판과 원재의 배치도 그 표시와 함께 두고 함께 옮긴다(laid.ts). 저장할 자리가 모자라면 굳지 않은 장부터 버린다
 * - 594차: 뽑은 이름표와 도면의 부품 번호도 둔다(partnos.ts). 앞은 돌리지 않았으면 고친 가구에도 남긴다(stood)
 * - 저장이 막혔거나 지문을 구하지 못하면 이 창에서만 남고, 그렇다고 알린다. 이 앱보다 새 판(v > 1)이 적은 것은 읽지도 쓰지도 않는다. 모르는 칸은 다시 쓸 때 그대로 둔다
 */
import { safeStorage } from './backdrop';
import { isCostKey } from './costkey';
import { type Deed, DEEDS } from './deeds';
import { type KeptFit, packFit, readFit } from './fitstore';
import { digestHex, isGuideKey } from './guidestore';
import { KEEP_KEY, session } from './keepkey';
import { isPrice } from './money';
import { lotMark } from './neststore';
import { type KeptQuote, packQuote, readQuote, someQuote } from './quotestore';
import { type KeptParts, packParts, readParts } from './partnos';
import { cutKeys, isHeld, type Laid, packLaid, readLaid } from './laid';
import { type InstallRules, packInstall, readInstall } from './installs';
import { type KeptLead, packDates, readDates } from './leaddates';
import { type KeptHung, readHung } from './hingestore';
import { type KeptHole, packHoles, readHoles } from './holestore';
import { type KeptRails, packRails, readRails } from './railstore';
import { type KeptPaint, packPaint, readPaint } from './paintstore';
import { type LoadRules, packLoads, packRules, readLoads, readRules } from './loads';
import { type KeptDone, packDone, readDone } from './shopmarks';
import { Grid } from '../grid';
import type { Side } from './furniture';
import type { TurnPick } from '../convert/nest';
import type { GoodsPicks } from './protocol';
import { type KeptDrop, packDrop, readDrop } from './dropstore';
import { type KeptHang, packHang, readHang } from './hangstore';
import { type KeptLight, packLight, readLight } from './lightstore';
import { type KeptNiche, packSeats, readSeats } from './nichestore';
import { type KeptDoors, packDoors, readDoors } from './doorstore';
import { type KeptInside, packInside, readInside } from './insidestore';
import { type KeptFront, packFront, readFront } from './frontstore';
import { type KeptRow, packRow, readRow } from './rowstore';
import { type KeptSize, packSize, readSize } from './sizestore';
import { type KeptTop, packTops, readTops } from './topstore';

/** 모두의 글이 이보다 길면 오래 쓰지 않은 파일부터 버린다(지금 파일은 버리지 않는다) */
const CHARS = 1_000_000;
/** 같은 자리와 크기로 볼 거리(mm) */
const NEAR = 0.2;
/** 같은 방향으로 볼 차이(축의 1000배 — 0.2°쯤)와, 묶음마다 방향을 적어 둘 부품의 수 */
const [TURN, INNER] = [4, 8];

/** 묶음 하나를 알아보는 것. 글은 모두 지문이고 없으면 빈 글 */
export interface Mark {
  /** 맨 위부터의 GUID, 그것의 GUID, 이름, 정의의 GUID */
  path: string;
  own: string;
  name: string;
  def: string;
  /** 든 판과 각재의 수, 놓인 상자(mm), 든 부품들이 놓인 꼴(묶음의 모서리에서 잰 상자들) */
  n: number;
  box: readonly number[];
  sum: string;
  /** 594차: 놓인 방향(PlateList.turns의 9칸)과, 든 부품마다 이 묶음에서부터의 GUID와 방향. 모르면 없다 */
  turn?: Turn;
  inner?: readonly (readonly [id: string, turn: Turn])[];
}
export type Turn = readonly number[];
/** 594차: 앞을 정한 때의 셈한 앞과, 도면이 바로 놓으려고 돌린 각(도) */
export type Look = readonly [auto: Side, tilt: number];
/** 돌리기: 부품의 지문(이름 · 크기 · 재질 · 구멍), 고른 것(convert/nest.ts TurnPick), 그런 줄의 수 */
export type KeptTurn = readonly [mark: string, turn: TurnPick, twins: number];
/** 작업 묶음에서 처음 값과 다르게 고른 것 */
export interface KeptPack {
  /** 넣지 않을 것 */
  off: string[];
  worked?: true;
  finish?: true;
  whole?: true;
  /** 598차: 재료비를 넣는다. 다른 것과 달리 처음에는 넣지 않는다: 작업장에 주는 종이에 값이 나가면 안 될 수 있다 */
  cost?: true;
  /** 608차: 처음에는 넣지 않는 것 가운데 고른 것(만들기 전 점검 · 조립 설명서, 609차: 설치도) */
  more?: string[];
}
export interface Kept {
  marks: Mark[];
  /** 묶음마다의 가구 번호(marks의 차례). 고치지 않았으면 없다 */
  no?: number[];
  /** 안을 나눈 묶음(누른 차례) */
  open?: Mark[];
  /** 사람이 정한 앞: 가구 번호와 쪽 */
  sides?: (readonly [no: number, side: Side, ...look: Look | []])[];
  /** 612차: 나누지 않은 파일의 앞. mark: 모두를 감싼 묶음(없으면 GUID와 이름이 비었다) */
  lone?: readonly [mark: Mark, side: Side, ...look: Look | []];
  turns?: KeptTurn[];
  pack?: KeptPack;
  /** 615차: 마감의 안 */
  finish?: KeptFinish;
  /** 594차: 뽑은 이름표와 도면의 부품 번호(partnos.ts) */
  parts?: KeptParts;
  /** 596차: 철물 목록에서 처음 값과 다르게 고른 종류들의 지문(goods.ts) */
  goods?: string[];
  /** 597차: 철물 목록에서 고른 층과, 부품 목록에서 뺄지. 빈 것은 처음대로 되돌린 것이다: 적어 두지 않으면 다음에 열 때 앞 판에서 고른 것을 다시 이어받는다 */
  aside?: KeptAside;
  /** 598차: 재료비 셈에서 이 파일에 넣은 값과, 이 파일에만 드는 비용. 다른 파일에도 쓰는 값은 여기가 아니라 coststore.ts에 있다 */
  costs?: KeptCosts;
  /** 603차: 조립 설명서에서 고친 차례(가구마다) */
  steps?: KeptSteps[];
  /** 605차: 만들기 전 점검에서 고른 경첩의 쪽: 문(첫 부품의 GUID의 길의 지문이나 이 파일에서의 자리, 한 그룹에 둘 이상이면 뒤에 「~몇째」)과 쪽 */
  ways?: KeptWay[];
  /** 618차: 만들기 전 점검에서 판마다 따로 넣은 무게(kg): 부품(ways의 문과 같은 꼴)과 값 */
  shelves?: KeptShelf[];
  /** 605차: 견적서에 적은 것과 낸 견적들 */
  quote?: KeptQuote;
  /** 611차: 무늬를 이을 묶음들 */
  match?: KeptMatch[];
  /** 616차: 현장에서 잰 벽과 필러의 규칙(fitstore.ts) */
  fit?: KeptFit;
  /** 620차: 약속한 날과 재료가 들어오는 날, 시작하는 날(공정 시간과 납기) */
  lead?: KeptLead;
  /** 622차: 칠할 부품과 면(paintstore.ts) */
  paint?: KeptPaint;
  /** 623차: 문마다 따로 붙는 무게와 고른 쇼바(hingestore.ts) */
  hung?: KeptHung[];
  /** 627차: 상판마다 사람이 정한 이음(topstore.ts) */
  tops?: KeptTop[];
  /** 625차: 판에 낼 콘센트와 전선 구멍(holestore.ts) */
  holes?: KeptHole[];
  /** 630차: 가전을 넣을 칸들(nichestore.ts) */
  niches?: KeptNiche[];
  /** 633차: 상판에 위에서 놓을 기구의 자리(dropstore.ts) */
  drop?: KeptDrop;
  /** 631차: 벽에 다는 장의 고정에 넣은 것(hangstore.ts) */
  hang?: KeptHang;
  /** 632차: 가구 속의 조명에 넣은 것(lightstore.ts) */
  light?: KeptLight;
  /** 630차: 크기를 바꾼 가구에 넣은 것(sizestore.ts). 이 파일에서만 맞는다 */
  size?: KeptSize;
  /** 634차: 이어진 장의 폭 나누기에 넣은 것(rowstore.ts). 이 파일에서만 맞는다 */
  row?: KeptRow;
  /** 636차: 앞판의 줄과 틈 맞추기에 넣은 것(frontstore.ts). 이 파일에서만 맞는다 */
  front?: KeptFront;
  /** 637차: 짠 문의 홈과 장부에 넣은 것(doorstore.ts). 이 파일에서만 맞는다 */
  doors?: KeptDoors;
  /** 638차: 장 안의 선반 · 서랍 · 칸막이에 넣은 것(insidestore.ts). 이 파일에서만 맞는다 */
  inside?: KeptInside;
  /** 628차: 함께 하는 고침(크기 · 줄의 폭 · 벽에 맞추기 · 구멍 · 위에서 놓는 기구 · 조명 · 상판 나누기 — deeds.ts). 차례는 늘 정한 대로라 적지 않는다 */
  deeds?: Deed[];
  /** 625차: 서랍마다 실을 무게와 고른 레일, 발주 목록에 넣은 레일(railstore.ts) */
  rails?: KeptRails;
  /** 606차: 현장에 보낼 묶음을 싸는 법. 싼 묶음과 실은 것은 done.load에 있다 */
  load?: LoadRules;
  /** 608차: 설치도에서 고른 것(벽인지, 고친 차례, 드나드는 문). 설치했다고 표시한 것은 done.put에 있다 */
  install?: InstallRules;
  /** 601차: 작업장에서 부품마다 한 표시. 모두 지웠으면 빈 것이다: 적어 두지 않으면 다음에 열 때 앞 판의 표시를 다시 이어받는다 */
  done?: KeptDone;
}
/** no: 가구 번호(나누지 않았으면 0), ids: 그 가구의 부품들(GUID의 길의 지문이나, 「@」로 시작하는 이 파일에서의 자리), tree: ids의 번호로 적은 차례(steplay.ts Tree) */
export interface KeptSteps {
  no: number;
  ids: string[];
  tree: unknown;
}
/** 다른 파일로 이을 때: 그 파일에서의 자리로만 적은 것은 알아볼 수 없다. 고친 적이 있다는 것만 남겨, 쓰지 않았다고 말하게 한다 */
export const lasting = (l: readonly KeptSteps[] | undefined): KeptSteps[] | undefined => l?.map((x) => (x.ids.some((id) => id.startsWith('@')) ? { no: x.no, ids: ['@-'], tree: [] } : x));
export const WAY_KEYS = ['left', 'right', 'up', 'down', 'still', 'slide', 'tie-left', 'tie-right', 'tie-up', 'tie-down'] as const;
/** 판마다 고르게 놓은 무게(따로 넣지 않았으면 0). 619차: 한 자리에 몰린 무게와 왼쪽 끝에서의 자리(mm, 가운데면 −1) */
export type KeptShelf = readonly [id: string, kg: number, spot?: number, at?: number];
export type KeptWay = readonly [door: string, way: (typeof WAY_KEYS)[number]];
/** 다른 파일로 이을 때: 이 파일에서의 자리나 몇째로만 적은 문은 그 파일에서 다른 문일 수 있다 */
export const lastingWays = (l: readonly KeptWay[] | undefined): KeptWay[] | undefined => { const own = l?.filter(([id]) => !/[@~]/.test(id)); return own?.length ? own : undefined; };
/** 611차: 무늬를 이을 묶음 하나. ids: 부품들(ways의 문과 같은 꼴), grain: 무늬의 결(빈 글이면 긴 쪽), join: 틈까지 이을지 톱날만 띄울지, line: 한 줄로 세울 쪽(빈 글이면 놓인 대로)과 그 사이(mm) */
export interface KeptMatch {
  ids: string[];
  grain: '' | 'v' | 'h';
  join: 'gap' | 'kerf';
  line: '' | 'h' | 'v';
  gap: number;
}
/** 다른 파일로 이을 때(lastingWays와 같다): 알아볼 수 있는 부품만. 하나뿐이면 묶음이 아니다 */
export const lastingMatch = (l: readonly KeptMatch[] | undefined): KeptMatch[] | undefined => { const own = l?.flatMap((x) => { const ids = x.ids.filter((id) => !/[@~]/.test(id)); return ids.length > 1 ? [{ ...x, ids }] : []; }); return own?.length ? own : undefined; };
/** own: 값의 열쇠와 값, more: 사람이 적은 이름과 값(읽지 못한 값은 빈 글) */
export interface KeptCosts {
  own: (readonly [key: string, price: string])[];
  more: (readonly [name: string, price: string])[];
}
export type KeptAside = Omit<GoodsPicks, 'goods'> & {
  /** 627차: 철물이 아니라 나무 조각이라고 정한 작은 것들의 지문. 세는 것도 부품 목록도 달라지지 않는다 */
  wood?: readonly string[];
};
/** 615차: 마감의 안들. swaps: 갈래(빈 글이면 모든 부품)와 처음 재질 · 새 재질의 지문(빈 글이면 칠하지 않은 면), amount: 직접 적은 고객의 금액, roles: 사람이 고친 부품의 갈래(줄의 지문 — finishjob.ts rowMark) */
export interface KeptFinish {
  list: { name: string; swaps: (readonly [role: string, from: string, to: string])[]; amount?: string }[];
  roles: (readonly [mark: string, role: string])[];
  /** 제안서(proposalview.ts): 제목과 소개 글, 고객이 볼 재질의 이름(재질의 지문과 글), 넣지 않을 것 */
  title?: string;
  note?: string;
  labels?: (readonly [mark: string, text: string])[];
  off?: string[];
}
const ROLE = /^(?:|door|front|top|body|other)$/;
export interface Found {
  rec: Kept;
  /** 지금 파일의 것인가(아니면 앞 판의 것) */
  exact: boolean;
  /** 마지막으로 쓴 때(ms) */
  at: number;
  /** GUID가 이어지는가 */
  known: boolean;
}

type Obj = Record<string, unknown>;
/** 628차: 마지막으로 쓴 때와 파일 이름의 지문은 「@」에 적는다. 전에 적던 t와 n은 약속한 날(620차)과 레일(625차)도 써서, 그것이 있는 파일은 가장 오래된 것이 되고 이름으로 이어지지 않았다 */
const headOf = (e: unknown): unknown[] => list(obj(e)?.['@']);
const timeOf = (e: unknown): number => { const t = headOf(e)[0] ?? obj(e)?.t; return typeof t === 'number' && Number.isFinite(t) ? t : 0; };
const fileOf = (e: unknown): unknown => headOf(e)[1] ?? obj(e)?.n;
/** 이 판이 아는 칸들. 628차: 다시 쓸 때 그대로 두는 것은 이 밖의 칸뿐이다. 전에는 623차부터 더한 칸이 빠져, 마지막 구멍이나 이음을 지워도 다시 열면 되살아났다 */
const KNOWN: ReadonlySet<string> = new Set([...'mgosfrpqhkcdbyuliajwvtxz$en+@']);
const obj = (v: unknown): Obj | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : null);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const whole = (v: unknown, most: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= most;
const isMark = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}$/.test(v);
const words = (v: unknown): string[] => list(v).filter((x): x is string => typeof x === 'string' && x.length < 40);

/** 적는 꼴: 글 넷, 판의 수, 상자, 놓인 꼴 */
const bare = (m: Mark): unknown[] => [m.path, m.own, m.name, m.def, m.n, ...m.box, m.sum];
/** 594차: 그 뒤에 놓인 방향, 든 부품의 것 몇 개 */
const packMark = (m: Mark): unknown[] => [...bare(m), ...(m.turn ? [m.turn, (m.inner ?? []).slice(0, INNER).map(([id, t]) => [id, ...t])] : [])];
const isTurn = (v: unknown[]): v is number[] => v.length === 9 && v.every((x) => typeof x === 'number' && Math.abs(x) <= 1000);
function readMark(v: unknown): Mark | null {
  const l = list(v);
  const words = [...l.slice(0, 4), l[11]];
  if (l.length < 12 || words.some((x) => x !== '' && !isMark(x)) || !whole(l[4], 1e9) || l.slice(5, 11).some((x) => typeof x !== 'number' || !Number.isFinite(x))) return null;
  const [path, own, name, def, sum] = words as string[];
  const turn = list(l[12]);
  const inner = list(l[13]).flatMap((x): [string, number[]][] => { const [id, ...t] = list(x); return isMark(id) && isTurn(t) ? [[id, t]] : []; });
  return { path: path!, own: own!, name: name!, def: def!, n: l[4], box: l.slice(5, 11) as number[], sum: sum!, ...(isTurn(turn) ? { turn, inner } : {}) };
}
/** 읽은 값은 하나씩 확인한다. 묶음 하나라도 읽지 못하면 번호가 어긋나므로 가구의 것은 모두 버린다 */
export function readKept(v: unknown): Kept | null {
  const e = obj(v);
  if (!e) return null;
  const marks = list(e.m).map(readMark);
  const sure = marks.every((m) => m !== null);
  const no = list(e.g);
  const open = list(e.o).map(readMark);
  const p = obj(e.p);
  const turns = list(e.r).flatMap((x): KeptTurn[] => { const [mark, turn, twins] = list(x); return isMark(mark) && (turn === '1' || turn === '0' || turn === '2') && whole(twins, 1e9) ? [[mark, turn, twins]] : []; });
  const out: Kept = { marks: sure ? (marks as Mark[]) : [] };
  if (sure && no.length === marks.length && no.length && no.every((x) => whole(x, 1e9))) {
    out.no = no as number[];
    if (open.length && open.every((m) => m !== null)) out.open = open as Mark[];
    const sides = list(e.s).flatMap((x): NonNullable<Kept['sides']> => { const [n, side, auto, tilt] = list(x); return whole(n, 1e9) && whole(side, 3) ? [[n, side as Side, ...(whole(auto, 3) && typeof tilt === 'number' ? ([auto as Side, tilt] as const) : ([] as const))]] : []; });
    if (sides.length) out.sides = sides;
  }
  const [body, face, auto, tilt] = list(e.f);
  const whole_ = body === undefined ? null : readMark(body);
  if (whole_ && whole(face, 3)) out.lone = [whole_, face as Side, ...(whole(auto, 3) && typeof tilt === 'number' ? ([auto as Side, tilt] as const) : ([] as const))];
  if (turns.length) out.turns = turns;
  const parts = readParts(e.q);
  if (parts) out.parts = parts;
  const goods = list(e.h).filter(isMark);
  if (goods.length) out.goods = goods;
  const k = obj(e.k);
  const [props, open_, shut, wood] = [k?.p, k?.o, k?.w, k?.t].map((x) => list(x).filter(isMark)) as [string[], string[], string[], string[]];
  if (k) out.aside = { ...(props.length ? { props } : {}), ...(open_.length ? { open: open_ } : {}), ...(shut.length ? { shut } : {}), ...(wood.length ? { wood } : {}), ...(k.b === true ? { bare: true as const } : {}) };
  const c = obj(e.c);
  const [own, more] = [list(c?.p).flatMap((x): KeptCosts['own'] => { const [key, price] = list(x); return isCostKey(key) && isPrice(price) ? [[key, price]] : []; }), list(c?.x).flatMap((x): KeptCosts['more'] => { const [name, price] = list(x); return typeof name === 'string' && name.length <= 200 && (price === '' || isPrice(price, true)) ? [[name, price]] : []; })];
  if (own.length || more.length) out.costs = { own, more };
  const steps = list(e.b).flatMap((x): KeptSteps[] => { const [n, ids, tree] = list(x); const l = list(ids); return whole(n, 1e9) && l.length && l.every((id): id is string => typeof id === 'string' && /^(?:[0-9a-f]{8}|@[\w/-]{1,60})$/.test(id)) && Array.isArray(tree) ? [{ no: n, ids: l, tree }] : []; });
  if (steps.length) out.steps = steps;
  const ways = list(e.y).flatMap((x): KeptWay[] => { const [id, way] = list(x); const to = WAY_KEYS.find((v) => v === way); return to && typeof id === 'string' && /^(?:[0-9a-f]{8}|@[\w/-]{1,60})(?:~\d{1,5})?$/.test(id) ? [[id, to]] : []; });
  if (ways.length) out.ways = ways;
  const shelves = list(e.a).flatMap((x): KeptShelf[] => { const [id, kg, spot = 0, at = -1] = list(x); const real = (v: unknown, lo: number): v is number => typeof v === 'number' && v >= lo && v < 1e5; return typeof id === 'string' && /^(?:[0-9a-f]{8}|@[\w/-]{1,60})$/.test(id) && real(kg, 0) && real(spot, 0) && real(at, -1) && kg + spot > 0 ? [spot ? [id, kg, spot, at] : [id, kg]] : []; });
  if (shelves.length) out.shelves = shelves;
  const match = list(e.j).flatMap((x): KeptMatch[] => {
    const [ids, grain, join, line, gap] = list(x);
    const l = list(ids);
    return l.length && l.every((id): id is string => typeof id === 'string' && /^(?:[0-9a-f]{8}|@[\w/-]{1,60})(?:~\d{1,5})?$/.test(id)) && typeof gap === 'number' && gap >= 0 && gap < 1e5 ? [{ ids: l, grain: grain === 'v' || grain === 'h' ? grain : '', join: join === 'kerf' ? 'kerf' : 'gap', line: line === 'v' || line === 'h' ? line : '', gap }] : [];
  });
  // 모두 푼 것도 적는다: 앞 판의 묶음을 다시 이어받지 않게
  if (match.length || (Array.isArray(e.j) && !e.j.length)) out.match = match;
  const w = obj(e.w);
  if (w) {
    const mark = (v: unknown): v is string => v === '' || isMark(v);
    const all = list(w.l).flatMap((x): KeptFinish['list'] => { const [name, swaps, amount] = list(x); return typeof name === 'string' && name.length <= 200 ? [{ name, swaps: list(swaps).flatMap((y): [string, string, string][] => { const [role, from, to] = list(y); return typeof role === 'string' && ROLE.test(role) && mark(from) && mark(to) ? [[role, from, to]] : []; }), ...(isPrice(amount) ? { amount } : {}) }] : []; });
    const roles = list(w.r).flatMap((x): [string, string][] => { const [m, role] = list(x); return isMark(m) && typeof role === 'string' && role && ROLE.test(role) ? [[m, role]] : []; });
    const word = (v: unknown, most: number): string => (typeof v === 'string' ? v.slice(0, most) : '');
    const labels = list(w.n).flatMap((x): [string, string][] => { const [m, s] = list(x); return isMark(m) && word(s, 80) ? [[m, word(s, 80)]] : []; });
    const [title, note, off] = [word(w.t, 120), word(w.a, 2000), words(w.x)];
    out.finish = { list: all, roles, ...(title ? { title } : {}), ...(note ? { note } : {}), ...(labels.length ? { labels } : {}), ...(off.length ? { off } : {}) };
  }
  const quote = readQuote(e.u);
  if (quote && someQuote(quote)) out.quote = quote;
  const done = readDone(e.d);
  const laid = done && readLaid(obj(e.d)?.n);
  const loads = done && readLoads(obj(e.d)?.w);
  const put = done && readLoads(obj(e.d)?.i);
  if (done) out.done = { ...done, ...(laid ? { laid } : {}), ...(loads ? { load: loads } : {}), ...(put ? { put } : {}) };
  const rules = readRules(e.l);
  if (rules) out.load = rules;
  const install = readInstall(e.i);
  if (install) out.install = install;
  const fit = readFit(e.v);
  if (fit) out.fit = fit;
  const lead = readDates(e.t);
  if (lead) out.lead = lead;
  const paint = readPaint(e.x);
  if (paint) out.paint = paint;
  const hung = readHung(e.z);
  if (hung.length) out.hung = hung;
  const tops = readTops(e.$);
  if (tops.length) out.tops = tops;
  const holes = readHoles(e.e);
  if (holes.length) out.holes = holes;
  const rails = readRails(e.n);
  if (rails) out.rails = rails;
  const niches = readSeats(e['*']);
  if (niches.length) out.niches = niches;
  const hang = readHang(e['^']);
  if (hang) out.hang = hang;
  const drop = readDrop(e['&']);
  if (drop) out.drop = drop;
  const light = readLight(e['%']);
  if (light) out.light = light;
  const size = readSize(e['=']);
  if (size) out.size = size;
  const row = readRow(e['-']);
  if (row) out.row = row;
  const front = readFront(e['#']);
  if (front) out.front = front;
  const doors = readDoors(e['$']);
  if (doors) out.doors = doors;
  const inside = readInside(e['~']);
  if (inside) out.inside = inside;
  const deeds = DEEDS.filter((k) => list(e['+']).includes(k));
  if (deeds.length) out.deeds = deeds;
  if (p) out.pack = { off: words(p.x), ...(p.w === true ? { worked: true } : {}), ...(p.f === true ? { finish: true } : {}), ...(p.a === true ? { whole: true } : {}), ...(p.c === true ? { cost: true } : {}), ...(words(p.m).length ? { more: words(p.m) } : {}) };
  return out;
}
export const packKept = (k: Kept): Obj => ({
  m: k.marks.map(packMark),
  ...(k.no ? { g: k.no } : {}),
  ...(k.open?.length ? { o: k.open.map(packMark) } : {}),
  ...(k.sides?.length ? { s: k.sides } : {}),
  ...(k.lone ? { f: [packMark(k.lone[0]), ...k.lone.slice(1)] } : {}),
  ...(k.turns?.length ? { r: k.turns } : {}),
  ...(k.pack ? { p: { x: k.pack.off, ...(k.pack.worked ? { w: true } : {}), ...(k.pack.finish ? { f: true } : {}), ...(k.pack.whole ? { a: true } : {}), ...(k.pack.cost ? { c: true } : {}), ...(k.pack.more?.length ? { m: k.pack.more } : {}) } } : {}),
  ...(k.costs ? { c: { p: k.costs.own, x: k.costs.more } } : {}),
  ...(k.parts ? { q: packParts(k.parts) } : {}),
  ...(k.done ? { d: { ...packDone(k.done), ...(k.done.laid ? { n: packLaid(k.done.laid) } : {}), ...(k.done.load ? { w: packLoads(k.done.load) } : {}), ...(k.done.put ? { i: packLoads(k.done.put) } : {}) } } : {}),
  ...(k.goods?.length ? { h: k.goods } : {}),
  ...(k.steps?.length ? { b: k.steps.map((x) => [x.no, x.ids, x.tree]) } : {}),
  ...(k.ways?.length ? { y: k.ways } : {}),
  ...(k.shelves?.length ? { a: k.shelves } : {}),
  ...(k.match ? { j: k.match.map((x) => [x.ids, x.grain, x.join, x.line, x.gap]) } : {}),
  ...(k.quote ? { u: packQuote(k.quote) } : {}),
  ...(k.finish ? { w: { l: k.finish.list.map((x) => [x.name, x.swaps, ...(x.amount ? [x.amount] : [])]), ...(k.finish.roles.length ? { r: k.finish.roles } : {}), ...(k.finish.title ? { t: k.finish.title } : {}), ...(k.finish.note ? { a: k.finish.note } : {}), ...(k.finish.labels?.length ? { n: k.finish.labels } : {}), ...(k.finish.off?.length ? { x: k.finish.off } : {}) } } : {}),
  ...(k.load ? { l: packRules(k.load) } : {}),
  ...(k.install ? { i: packInstall(k.install) } : {}),
  ...(k.fit ? { v: packFit(k.fit) } : {}),
  ...(k.lead ? { t: packDates(k.lead) } : {}),
  ...(k.paint ? { x: packPaint(k.paint) } : {}),
  ...(k.hung?.length ? { z: k.hung } : {}),
  ...(k.tops?.length ? { $: packTops(k.tops) } : {}),
  ...(k.holes?.length ? { e: packHoles(k.holes) } : {}),
  ...(k.rails ? { n: packRails(k.rails) } : {}),
  ...(k.niches?.length ? { '*': packSeats(k.niches) } : {}),
  ...(k.hang ? { '^': packHang(k.hang) } : {}),
  ...(k.light ? { '%': packLight(k.light) } : {}),
  ...(k.drop ? { '&': packDrop(k.drop) } : {}),
  ...(k.size ? { '=': packSize(k.size) } : {}),
  ...(k.row ? { '-': packRow(k.row) } : {}),
  ...(k.front ? { '#': packFront(k.front) } : {}),
  ...(k.doors ? { '$': packDoors(k.doors) } : {}),
  ...(k.inside ? { '~': packInside(k.inside) } : {}),
  ...(k.deeds?.length ? { '+': k.deeds } : {}),
  ...(k.aside ? { k: { ...(k.aside.props ? { p: k.aside.props } : {}), ...(k.aside.open ? { o: k.aside.open } : {}), ...(k.aside.shut ? { w: k.aside.shut } : {}), ...(k.aside.wood ? { t: k.aside.wood } : {}), ...(k.aside.bare ? { b: true } : {}) } } : {}),
});
/** 적어 둘 것이 있는가 */
export const some = (k: Kept): boolean => told(k) || !!k.aside || !!k.done || !!k.match;
/** 처음 값과 다른 것이 있는가 */
export const told = (k: Kept): boolean => !!(k.no || k.sides?.length || k.lone || k.turns?.length || k.pack || k.parts || k.goods?.length || Object.keys(k.aside ?? {}).length || k.costs || k.steps?.length || k.ways?.length || k.shelves?.length || k.match?.length || k.quote || k.finish || k.load || k.install || k.fit || k.lead || k.paint || k.hung?.length || k.holes?.length || k.tops?.length || k.rails || k.size || k.row || k.front || k.doors || k.inside || k.niches?.length || k.hang || k.light || k.drop);

const turned = (a: Turn, b: Turn): boolean => a.some((v, i) => Math.abs(v - b[i]!) > TURN);
/** 594차: 앞의 묶음(a)이 지금의 묶음(b)과 같은 방향으로 놓였나. 방향을 모르거나, 같은 방향이어도 GUID로 이어지지 않으면 null. 묶음은 두고 그 안의 것을 돌렸을 수도 있어 든 부품의 방향도 본다: 문 하나를 열어 둔 것은 돌린 것이 아니므로 반 넘게 그대로여야 한다 */
export function stood(a: Mark, b: Mark): boolean | null {
  if (!a.turn || !b.turn) return null;
  if (turned(a.turn, b.turn)) return false;
  if (!a.own || a.own !== b.own) return null;
  const at = new Map(b.inner);
  const left = (a.inner ?? []).flatMap(([id, t]) => { const now = at.get(id); return now ? [turned(t, now)] : []; });
  if (!left.length) return a.inner?.length ? null : true;
  return 2 * left.filter(Boolean).length < left.length;
}

const near = (a: readonly number[], b: readonly number[]): boolean => a.every((v, i) => Math.abs(v - b[i]!) <= NEAR);
/** 폭과 깊이(작은 것부터), 높이: 돌려 놓아도 같게 */
const dims = ({ box: b }: Mark): number[] => { const [w, d] = [b[3]! - b[0]!, b[4]! - b[1]!]; return [Math.min(w, d), Math.max(w, d), b[5]! - b[2]!]; };
/** 절반 넘게 겹치는가 */
function laps(a: readonly number[], b: readonly number[]): boolean {
  let [both, va, vb] = [1, 1, 1];
  for (let k = 0; k < 3; k++) {
    both *= Math.max(0, Math.min(a[k + 3]!, b[k + 3]!) - Math.max(a[k]!, b[k]!));
    va *= a[k + 3]! - a[k]!;
    vb *= b[k + 3]! - b[k]!;
  }
  return 2 * both >= va + vb - both;
}

/** 앞의 묶음(a)마다 지금의 어느 묶음(b)인가. 없거나 정할 수 없으면 −1. known: GUID가 이어지는 파일인가 */
export function pairs(a: readonly Mark[], b: readonly Mark[], known: boolean): number[] {
  const out = a.map(() => -1);
  const used = new Set<number>();
  const join = (i: number, j: number): void => {
    out[i] = j;
    used.add(j);
  };
  const group = (l: readonly Mark[], key: (m: Mark) => string, free: (i: number) => boolean): Map<string, number[]> => {
    const by = new Map<string, number[]>();
    l.forEach((m, i) => {
      const k = free(i) ? key(m) : '';
      if (k) by.set(k, [...(by.get(k) ?? []), i]);
    });
    return by;
  };
  const both = (key: (m: Mark) => string): [Map<string, number[]>, Map<string, number[]>] => [group(a, key, (i) => out[i]! < 0), group(b, key, (j) => !used.has(j))];
  /** 양쪽에 하나씩뿐이고 받쳐 주는 것이 있을 때 */
  const only = (key: (m: Mark) => string, ok: (x: Mark, y: Mark) => boolean): void => {
    const [p, q] = both(key);
    for (const [k, [i, ...more]] of p) {
      const [j, ...rest] = q.get(k) ?? [];
      if (j !== undefined && !more.length && !rest.length && ok(a[i!]!, b[j]!)) join(i!, j);
    }
  };
  // 모두 같은 것: 같은 자리에 겹쳐 둔 똑같은 것도 수가 같으면 차례대로
  const [p, q] = both((m) => JSON.stringify(bare(m)));
  for (const [k, l] of p) {
    const to = q.get(k);
    if (to?.length === l.length) l.forEach((i, n) => join(i, to[n]!));
  }
  // GUID는 128비트의 무작위 수라, 절반 넘게 이어지는 파일이면 그것만으로 같은 물건이다. 넓히고 옮기고 이름까지 바꿔도 번호는 그 물건의 것이다
  const kin = (x: Mark, y: Mark): boolean => known || (!!x.name && x.name === y.name) || (!!x.def && x.def === y.def) || x.sum === y.sum || near(x.box, y.box) || laps(x.box, y.box);
  only((m) => m.path, kin);
  only((m) => m.own, kin);
  /** GUID가 이어지는 파일에서 GUID로 찾지 못한 것은 지운 것이거나 새로 놓은 것이다 */
  const gone = (m: Mark): boolean => known && !!m.own;
  const [left, free] = [a.flatMap((m, i) => (out[i]! < 0 && !gone(m) ? [i] : [])), b.flatMap((m, j) => (used.has(j) || gone(m) ? [] : [j]))];
  // 같은 자리에 같은 크기
  const spots = new Grid(1);
  for (const j of free) spots.add(b[j]!.box[0]!, b[j]!.box[1]!, b[j]!.box[2]!);
  const [from, to] = [new Map<number, number[]>(), new Map<number, number[]>()];
  for (const i of left)
    spots.each(a[i]!.box[0]!, a[i]!.box[1]!, a[i]!.box[2]!, 2 * NEAR, (k) => {
      const j = free[k]!;
      if (a[i]!.n !== b[j]!.n || !near(a[i]!.box, b[j]!.box)) return;
      from.set(i, [...(from.get(i) ?? []), j]);
      to.set(j, [...(to.get(j) ?? []), i]);
    });
  for (const [i, l] of from) {
    const [x, y] = [a[i]!, b[l[0]!]!];
    if (l.length > 1 || to.get(l[0]!)!.length > 1) continue;
    // 이름이 다르면 짓지 않는다. 한쪽에만 이름이 있으면, 그 이름이 다른 데에 있거나 이름 없이 꼴이 같은 것이 따로 있을 때
    const other = (l: readonly number[], of: readonly Mark[], m: Mark, own: number): boolean => l.some((k) => k !== own && of[k]!.name === m.name && (!!m.name || of[k]!.sum === m.sum));
    if (x.name !== y.name && ((x.name && y.name) || other(free, b, x, l[0]!) || other(left, a, y, i))) continue;
    // 놓인 꼴이 다르고 그 꼴이 다른 데에 있으면 자리를 맞바꾼 것일 수 있다
    if (x.sum !== y.sum && (left.some((k) => k !== i && a[k]!.sum === y.sum) || free.some((k) => k !== l[0] && b[k]!.sum === x.sum))) continue;
    join(i, l[0]!);
  }
  only((m) => (m.name && !gone(m) ? `${m.name} ${m.n}` : ''), (x, y) => near(dims(x), dims(y)));
  return out;
}

export class Keep {
  private key: string | null = null;
  private readonly file: string;
  private ready: Promise<void> | null = null;
  /** 이 브라우저에 두지 못했다: 이 창에서만 남는다 */
  failed = false;

  constructor(
    /** 파일 내용의 지문(SHA-256). 구하지 못하면 null */
    private readonly print: PromiseLike<ArrayBuffer | null> | null,
    private readonly doc: { id: number; name: string },
    private readonly storage: Storage | null = safeStorage(),
  ) {
    this.file = lotMark(doc.name.normalize('NFC'));
  }

  /** 지문을 받을 때까지 */
  open(): Promise<void> {
    return (this.ready ??= (async () => {
      try {
        const b = await this.print;
        const key = b && digestHex(new Uint8Array(b));
        if (isGuideKey(key)) this.key = key;
      } catch {
        // 지문이 없는 것과 같다
      }
    })());
  }
  /** 619차: 파일 내용의 지문(구하지 못했으면 null) */
  get mark(): string | null {
    return this.key;
  }
  private get own(): string {
    return this.key ?? `doc ${this.doc.id}`;
  }
  private read_: { raw: string | null; all: Obj | null } | null = null;
  private readonly known = new WeakMap<object, Kept | null>();
  private keptOf(v: unknown): Kept | null {
    const e = obj(v);
    if (!e) return null;
    let k = this.known.get(e);
    if (k === undefined) this.known.set(e, (k = readKept(e)));
    return k;
  }
  /** 저장한 글. 없거나 깨졌으면 빈 것, 새 판의 것이거나 읽을 수 없으면 null */
  private stored(): Obj | null {
    try {
      if (!this.storage) return null;
      const raw = this.storage.getItem(KEEP_KEY);
      let all: Obj | null = null;
      // 602차: 글이 그대로면 다시 읽지 않는다. 배치를 그리며 여러 번 묻는다
      if (this.read_?.raw === raw) ({ all } = this.read_);
      else {
        try {
          all = obj(JSON.parse(raw ?? 'null'));
        } catch {
          // 깨진 글은 빈 것으로
        }
        this.read_ = { raw, all };
      }
      return typeof all?.v === 'number' && all.v > 1 ? null : (all ?? {});
    } catch {
      return null;
    }
  }

  /** 이 파일의 것 */
  private mine(files: Obj): Found | null {
    const rec = session.get(this.own) ?? (this.key && Object.hasOwn(files, this.key) ? this.keptOf(files[this.key]) : null);
    return rec && { rec, exact: true, at: this.key ? timeOf(files[this.key]) : 0, known: true };
  }
  /** 기억한 것: 이 파일의 것, 없으면 앞 판의 것. marks: 지금의 묶음들, has: 그 GUID가 지금 파일에 있는가 */
  find(marks: () => readonly Mark[], has: (own: string) => boolean): Found | null {
    const files = obj(this.stored()?.files) ?? {};
    const mine = this.mine(files);
    if (mine) return some(mine.rec) ? mine : null;
    return this.others(files, marks, has).reduce<ReturnType<Keep['others']>[number] | null>((a, b) => (!a || b.hits > a.hits || (b.hits === a.hits && b.at > a.at) ? b : a), null);
  }
  /** 594차: 부품 번호를 적어 둔 것들. 이 파일의 것이 맨 앞이고(own), 앞 판들은 새로 쓴 것부터다 */
  parts(marks: () => readonly Mark[], has: (own: string) => boolean): { own: boolean; list: KeptParts[] } {
    const files = obj(this.stored()?.files) ?? {};
    const mine = this.mine(files)?.rec.parts;
    return { own: !!mine, list: [...(mine ? [mine] : []), ...this.others(files, marks, has).sort((a, b) => b.at - a.at).flatMap((x) => x.rec.parts ?? [])] };
  }
  /** 594차: 내용의 지문이 print인 파일에서 뽑은 번호. 없으면 null */
  partsOf(print: ArrayBuffer): KeptParts | null {
    const key = digestHex(new Uint8Array(print));
    const files = obj(this.stored()?.files) ?? {};
    return isGuideKey(key) ? ((session.get(key) ?? (Object.hasOwn(files, key) ? readKept(files[key]) : null))?.parts ?? null) : null;
  }
  /** 601차: 작업장에서 한 표시. 이 파일의 것(own), 없으면 앞 판들 가운데 새로 쓴 것. 번호를 잇지 못하는 것은 쓰지 않는다 */
  work(marks: () => readonly Mark[], has: (own: string) => boolean): { own: boolean; rec: Kept } | null {
    const files = obj(this.stored()?.files) ?? {};
    const mine = this.mine(files)?.rec;
    if (mine?.done) return { own: true, rec: mine };
    // 같은 때에 적은 것이면 나중에 적은 것(적을 때마다 끝에 놓인다)
    const [was] = this.others(files, marks, has).filter(({ rec }) => rec.done && rec.parts).reverse().sort((a, b) => b.at - a.at);
    // 602차: 그 판에서 표시를 모두 지웠으면 빈 것을 이어받는다. 더 앞 판의 표시로 돌아가지 않고, 뽑은 것을 모두 자른 것으로 보지도 않는다
    return was ? { own: false, rec: was.rec } : null;
  }
  /** 601차: 다른 기기로 옮길 파일의 글. 이름은 담지 않는다 */
  workFile(): string | null {
    const { marks, no, open, sides, lone, parts, done, steps, ways, match, load, install } = this.mine(obj(this.stored()?.files) ?? {})?.rec ?? { marks: [] };
    if (!done) return null;
    const rec: Kept = { marks, done, ...(no ? { no } : {}), ...(open ? { open } : {}), ...(sides ? { sides } : {}), ...(lone ? { lone } : {}), ...(parts ? { parts } : {}), ...(steps ? { steps } : {}), ...(ways ? { ways } : {}), ...(match ? { match } : {}), ...(load ? { load } : {}), ...(install ? { install } : {}) };
    return `${JSON.stringify({ app: 'opencad-skp', kind: 'work', v: 1, file: this.key ?? '', work: packKept(rec) })}\n`;
  }
  /** 그 글을 읽는다. mine: 이 파일에서 저장한 것인가. new: 이 앱보다 새 판이 적었다 */
  readWork(text: string): { rec: Kept; mine: boolean } | 'new' | null {
    let e: Obj | null = null;
    try {
      e = obj(JSON.parse(text));
    } catch {
      // 아래에서 아니라고 한다
    }
    if (e?.app !== 'opencad-skp' || e.kind !== 'work') return null;
    if (typeof e.v === 'number' && e.v > 1) return 'new';
    const rec = readKept(e.work);
    return rec?.done && rec.parts ? { rec, mine: !!this.key && e.file === this.key } : null;
  }
  /** 615차: 이 창에만 두던 것을 잊는다(화면에 띄우지 않고 셈만 한 목록) */
  leave(): void {
    session.delete(this.own);
  }
  /** 609차: 이 파일의 것 그대로(없으면 null). 연 파일이 아니어도 지문만 알면 읽는다(poolview.ts) */
  get mineNow(): Kept | null {
    return this.mine(obj(this.stored()?.files) ?? {})?.rec ?? null;
  }
  /** 594차: 되살릴 것이 있을 수 있는가(이 파일의 것이나, GUID가 이어지거나 이름이 같은 파일의 것) */
  may(has: (own: string) => boolean): boolean {
    const files = obj(this.stored()?.files) ?? {};
    return !!this.mine(files) || this.others(files, null, has).length > 0;
  }
  /** 594차: 앞 판으로 볼 파일들. marks가 null이면 묶음은 견주지 않는다 */
  private others(files: Obj, marks: (() => readonly Mark[]) | null, has: (own: string) => boolean): (Found & { hits: number })[] {
    const out: (Found & { hits: number })[] = [];
    const apart: (Found & { hits: number })[] = [];
    const few: (Found & { hits: number })[] = [];
    for (const [key, e] of Object.entries(files)) {
      const rec = isGuideKey(key) && key !== this.key ? this.keptOf(e) : null;
      if (!rec || !some(rec) || !rec.marks.length) continue;
      const own = [...new Set([...rec.marks, ...(rec.lone ? [rec.lone[0]] : [])].map((m) => m.own).filter(Boolean))];
      // 634차: 한 그룹뿐이라 그 속의 판을 저마다 둔 판은 묶음에 GUID가 없다. 부품에 적힌 GUID로 알아본다(옮기고 돌리면 자리로는 알아보지 못해 더 옛날 표시로 돌아갔다)
      const kin = own.length ? own : [...new Set((rec.parts?.list ?? []).flatMap((q) => (q.count && q.own ? [q.own] : [])))];
      const met = kin.filter(has).length;
      const known = met > 0 && 2 * met >= kin.length;
      // 부품으로만 알아본 판의 묶음은 자리로 잇는다: 번호와 앞은 묶음이 더 많이 이어지는 판의 것이다
      let hits = own.length ? met : known && marks ? pairs(rec.marks, marks(), false).filter((j) => j >= 0).length : 0;
      if (!known) {
        if (fileOf(e) !== this.file) {
          if (hits) few.push({ rec, exact: false, at: timeOf(e), known: true, hits });
          continue;
        }
        if (!hits && marks) hits = pairs(rec.marks, marks(), false).filter((j) => j >= 0).length;
        if (!hits && marks) {
          apart.push({ rec, exact: false, at: timeOf(e), known, hits });
          continue;
        }
      }
      out.push({ rec, exact: false, at: timeOf(e), known, hits });
    }
    // 606차: 지금 파일과 바로 이어지지 않아도 이어지는 판과 이어지면 그 사이의 판이다. 건너뛰면 더 옛날 표시로 돌아간다. 일의 양은 이름이 같은 파일의 수의 제곱과 묶음의 수의 곱이다
    for (let k = 0, left = apart; k < out.length && left.length; k++) {
      const met = left.filter((x) => pairs(x.rec.marks, out[k]!.rec.marks, false).some((j) => j >= 0));
      left = left.filter((x) => !met.includes(x));
      for (const x of met) out.push(x);
    }
    // 607차: 가구를 여럿 지워 GUID가 절반도 남지 않은 판도, 이어지는 판과 서로 절반 넘게 같고 더 새것이면 그사이의 판이다(다른 이름으로 저장했다가 되돌아온 것). 한쪽만 절반이면 가구 하나를 베껴 넣은 남의 파일일 수 있다
    const owns = (x: Found): Set<string> => new Set(x.rec.marks.map((m) => m.own).filter(Boolean));
    for (let k = 0, left = few; k < out.length && left.length; k++) {
      const near = out[k]!;
      const own = owns(near);
      const met = left.filter((x) => { const l = owns(x); return x.at >= near.at && 2 * [...l].filter((g) => own.has(g)).length >= Math.max(l.size, own.size); });
      left = left.filter((x) => !met.includes(x));
      for (const x of met) out.push(x);
    }
    return out;
  }

  /** 이 파일의 것을 고쳐 적는다. 적지 않은 갈래는 그대로 두고, 처음 값과 같아졌으면 지운다. 같은 파일을 연 다른 창이 적은 것은 읽어서 잇는다 */
  put(part: Kept, now = Date.now()): void {
    const all = this.stored();
    const files = obj(all?.files) ?? {};
    const old = this.key && Object.hasOwn(files, this.key) ? obj(files[this.key]) : null;
    const rec: Kept = { ...(session.get(this.own) ?? (old && readKept(old)) ?? { marks: [] }), ...part };
    this.write(some(rec) ? rec : null, all, files, old, now);
  }
  /** 이 파일의 것을 지운다 */
  drop(): void {
    const all = this.stored();
    this.write(null, all, obj(all?.files) ?? {}, null, 0);
  }
  private write(rec: Kept | null, all: Obj | null, files: Obj, old: Obj | null, now: number): void {
    const { key, storage } = this;
    if (rec) session.set(this.own, rec);
    else session.delete(this.own);
    this.failed = false;
    if (!key || !storage || !all) {
      this.failed = !!rec;
      return;
    }
    const { [key]: _, ...others } = files;
    if (!rec && !Object.hasOwn(files, key)) return;
    /** 새것부터 */
    const keys = Object.keys(others).filter((k) => isGuideKey(k) && obj(others[k])).sort((a, b) => timeOf(others[b]) - timeOf(others[a]));
    const rest = Object.fromEntries(Object.entries(old ?? {}).filter(([k]) => !KNOWN.has(k)));
    void _;
    /** 594차: 부품 번호가 저장한 글의 대부분이다. 자리가 모자라면 오래된 파일의 부품 번호(602차: 와 자르기 시작한 배치)부터, 그다음 오래된 파일을 버린다: 새 파일이 앞 판의 번호까지 갖고 있다 */
    const light = (k: string): unknown => { const { q: _q, ...x } = obj(others[k])!; void _q; const { n: laid, ...marks } = obj(x.d) ?? {}; return laid ? { ...x, d: marks } : x; };
    const n = keys.length;
    const sizes = keys.map((k) => [others[k], light(k)].map((x) => JSON.stringify(x).length + k.length + 4));
    const mine = rec ? { [key]: { ...rest, t: now, n: this.file, '@': [now, this.file], ...packKept(rec) } } : {};
    let cut = 0;
    for (let sum = JSON.stringify(mine).length + sizes.reduce((v, x) => v + x[0]!, 0); cut < 2 * n && sum > CHARS; cut++) sum -= cut < n ? sizes[n - 1 - cut]![0]! - sizes[n - 1 - cut]![1]! : sizes[2 * n - 1 - cut]![1]!;
    const put = (own: Obj): boolean => {
      const left = keys.slice(0, 2 * n - Math.max(cut, n)).map((k, i) => [k, i < n - cut ? others[k] : light(k)]);
      try {
        storage.setItem(KEEP_KEY, JSON.stringify({ ...all, v: 1, files: { ...Object.fromEntries(left), ...own } }));
        return true;
      } catch {
        return false;
      }
    };
    // 저장 공간이 모자라면 남은 것의 절반을 버리고 다시
    for (;;) {
      if (put(mine)) {
        session.delete(this.own);
        return;
      }
      if (cut >= 2 * n) break;
      cut = Math.ceil((cut + 2 * n) / 2);
    }
    // 602차: 배치가 크면 굳은 장만, 그래도 넘치면 배치 없이: 표시가 먼저다
    if (rec?.done?.laid) {
      const { laid, ...done } = rec.done;
      const cuts = cutKeys(done);
      const own = (l: Laid['sheets']): Laid['sheets'] => l.filter((x) => isHeld(x, cuts));
      this.failed = true;
      for (const slim of [{ ...done, laid: { ...laid, sheets: own(laid.sheets), ...(laid.bars ? { bars: own(laid.bars) } : {}) } }, done]) if (put({ [key]: { ...rest, t: now, n: this.file, '@': [now, this.file], ...packKept({ ...rec, done: slim }) } })) return;
    }
    // 이 파일의 부품 번호만으로도 넘치면 가구의 것이라도 둔다
    if (rec?.parts) put({ [key]: { ...rest, t: now, n: this.file, '@': [now, this.file], ...packKept({ ...rec, parts: undefined }) } });
    this.failed = !!rec;
  }
}
