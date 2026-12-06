// 시험 도우미(시험 파일이 아니다): jsdom closest를 그 시험 파일 동안만 DOM 규칙 그대로의 matches 오르기로 바꿔 둔다(시간만 — 결과는 같다)
/**
 * 275·276차(CI 시간 — 단언 그대로): jsdom의 closest(nwsapi 2.2 `_closest`)는 부를 때마다 선택자 글을 처음부터 다시 푼다(`parse` — 같은 nwsapi의 matches는 컴파일한 선택자를 다시 쓴다).
 * 번역층(src/app/i18n.ts update)이 글 마디·요소마다 긴 SKIP 목록으로, 다른 언어 화면 시험의 한글 자리 훑기(uilang214.cases.ts hangulSpots)가 요소마다 파일 글 칸 목록으로 closest를 불러,
 * 그 다시 풀기가 시험 파일 CPU 시간의 절반 가까이였다(275차 uilang238 표본 — nwsapi parse 46%, 276차 uilang214·214b 표본 — jsdom closest 77·74%, 그 안 parse 45·42%).
 * 브라우저의 closest는 원생 코드라 jsdom 몫이므로, DOM 규칙의 closest(자기부터 조상으로 올라가며 처음 맞는 요소)를 matches로 그대로 짜 둔다 — 조상마다 같은 nwsapi match를 쓰므로 결과가 같고 선택자 풀이만 한 번.
 * :scope가 든 선택자는 원래 것으로(nwsapi `_closest`는 :scope를 부른 요소로 바꿔 읽는다 — 조상에서 matches로 견주면 뜻이 달라진다)
 */
import { afterAll, beforeAll } from 'vitest';

/**
 * 279차 memo(부른 파일이 고른다 — 279차 uilang238, 그 뒤 uilang214·214b·names316, 366차 uilang232·filenames·titlelang252·labelname244·invisible343, 367차 numform236·landmarks338·valuetext345·idref340·race341·navorder332): 같은 DOM 판 동안 (요소, 선택자)의 matches·closest 답을 기억한다(시간만 — 답은 같다).
 * 판은 jsdom 문서 impl의 `_version`(Node-impl `_modified` — 자식을 넣거나 빼거나 속성이 바뀌면 그 마디와 문서까지 조상 모두에서 오른다, 글 마디 data 바뀜은 오르지 않는다)이고,
 * 판이 바뀌면 기억을 모두 비운다. 상태 의사 클래스(`:not(` 밖의 쌍점 — :checked·:focus처럼 판에 잡히지 않는 상태)나 :scope가 든 선택자,
 * 이 문서에 붙지 않은 요소는 기억하지 않고 원래 길로 — 그런 선택자가 없는 꼴(태그·클래스·속성·결합자·:not)의 답은 트리와 속성만으로 정해진다.
 * 번역층 update는 글 마디마다 부모의 closest(SKIP)로 같은 조상 줄을 다시 오르고, 글을 고쳐도(data) 판이 그대로라 형제·자손 마디가 기억을 쓴다.
 * jsdom이 `_version`을 내지 않으면(판 올림) 기억 없이 위 오르기 그대로
 */
/** 부른 시험 파일의 beforeAll에서 Element.prototype.closest(memo면 matches도)를 바꾸고 afterAll에서 되돌린다(시험 파일 맨 위·describe 밖에서 한 번 부른다) */
export function fastClosest(opts: { memo?: boolean } = {}): void {
  let native: typeof Element.prototype.closest | undefined;
  let nativeMatches: typeof Element.prototype.matches | undefined;
  beforeAll(() => {
    const orig = (native = Element.prototype.closest);
    Element.prototype.closest = function (this: Element, selectors: string): Element | null {
      if (String(selectors).includes(':scope')) return orig.call(this, selectors) as Element | null;
      for (let el: Element | null = this; el; el = el.parentElement) if (el.matches(selectors)) return el;
      return null;
    } as typeof orig;
    const doc = document;
    const impl = Object.getOwnPropertySymbols(doc).find((s) => s.description === 'impl');
    const docImpl = impl ? (doc as unknown as Record<symbol, { _version?: unknown } | undefined>)[impl] : undefined;
    if (!opts.memo || !docImpl || typeof docImpl._version !== 'number') return;
    const state = docImpl;
    const match = (nativeMatches = Element.prototype.matches);
    const climb = Element.prototype.closest;
    let seen = -1;
    const matched = new Map<string, WeakMap<Element, boolean>>();
    const nearest = new Map<string, WeakMap<Element, Element | null>>();
    const table = <T>(memo: Map<string, WeakMap<Element, T>>, selectors: string): WeakMap<Element, T> => {
      if (state._version !== seen) {
        seen = state._version as number;
        matched.clear();
        nearest.clear();
      }
      let t = memo.get(selectors);
      if (!t) memo.set(selectors, (t = new WeakMap()));
      return t;
    };
    const memoable = (el: Element, selectors: unknown): boolean =>
      typeof selectors === 'string' && !/:(?!not\()/.test(selectors) && el.ownerDocument === doc && el.isConnected;
    const is = (el: Element, selectors: string, t: WeakMap<Element, boolean>): boolean => {
      let r = t.get(el);
      if (r === undefined) t.set(el, (r = match.call(el, selectors)));
      return r;
    };
    Element.prototype.matches = function (this: Element, selectors: string): boolean {
      return memoable(this, selectors) ? is(this, selectors, table(matched, selectors)) : match.call(this, selectors);
    } as typeof match;
    Element.prototype.closest = function (this: Element, selectors: string): Element | null {
      if (!memoable(this, selectors)) return climb.call(this, selectors) as Element | null;
      const near = table(nearest, selectors);
      const own = table(matched, selectors);
      const path: Element[] = [];
      let found: Element | null = null;
      for (let el: Element | null = this; el; el = el.parentElement) {
        const hit = near.get(el);
        if (hit !== undefined) {
          found = hit;
          break;
        }
        path.push(el);
        if (is(el, selectors, own)) {
          found = el;
          break;
        }
      }
      for (const el of path) near.set(el, found);
      return found;
    } as typeof orig;
  });
  afterAll(() => {
    if (native) Element.prototype.closest = native;
    if (nativeMatches) Element.prototype.matches = nativeMatches;
  });
}
