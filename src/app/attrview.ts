/**
 * 선택 탭의 속성 사전 칸(47차 — 처음 그릴 때 받는 조각): 사전마다 접는 묶음과 열쇠·값 줄을 만들고, 해석 워커가 앞부분만 넘긴
 * 아주 긴 글 값(worker/attrlong.ts — ATTR_LONG_CHARS 넘게)에는 "전체 값 보기" 단추를 두어, 누르면 원래 글을 Blob에서 그 자리만 잘라 읽어
 * 읽기 전용 글 칸에 보인다(고르고 복사할 수 있다). 2,000자에서 자른 글 값 가운데 워커가 떼지 않은 것(4,000자 이하)은 장면 정보의 원래 글을
 * 같은 단추로 보인다(146차). 목록·수 같은 글이 아닌 값은 예전처럼 2,000자에서 자른 글만.
 * 505차: 열쇠 1,000·사전 200을 넘는 나머지는 「… n개 더 보기」로 잇는다(전에는 「…개는 더 있어 줄였습니다」 글뿐이라 볼 길이 없었다).
 */
import type { SkpAttrValueMeta } from '../meta';
import { h } from './dom';
import type { SkpDoc } from './doc';
import { ATTR_DICT_LIMIT, ATTR_KEY_LIMIT, attributeText, type AttrDictView, type EntityInfo } from './entity';
import { fmtCount } from './format';
import { fileText, mix } from './filetext';
import { mixText } from './i18n';
import type { AttrLong, AttrLongRef } from './protocol';

type Dict = Record<string, SkpAttrValueMeta>;

/** 사전 객체 → 열쇠 → 긴 값 자리(meta.attributes[i][d] — 구조 복제는 한 메시지 안의 같은 객체를 같게 둔다) */
const lookups = new WeakMap<AttrLong, WeakMap<object, Map<string, AttrLongRef>>>();

export function longRefs(long: AttrLong, attributes: readonly unknown[] | undefined): WeakMap<object, Map<string, AttrLongRef>> {
  let m = lookups.get(long);
  if (m) return m;
  m = new WeakMap();
  for (const r of long.refs) {
    const dict = (attributes?.[r.i] as Record<string, Dict> | undefined)?.[r.d];
    if (!dict || typeof dict !== 'object') continue;
    let keys = m.get(dict);
    if (!keys) m.set(dict, (keys = new Map()));
    keys.set(r.k, r);
  }
  lookups.set(long, m);
  return m;
}

/** 긴 값 하나의 원래 글(Blob의 그 자리만 읽는다) */
export function readLong(long: AttrLong, r: AttrLongRef): Promise<string> {
  return long.blob.slice(r.at, r.at + r.bytes).text();
}

/**
 * 505차: 나머지 rest개를 step개씩 잇는 「… n개 더 보기」(구성 나무와 같은 글·꼴 — 새 원문 0). add(from)은 그 자리부터 이어 그리고 새로 보인 첫 칸을 돌려준다.
 * 키보드로 누르면 초점은 새로 보인 첫 칸으로(352차 찾은 줄 꼴 — 버튼은 이은 줄 아래 화면 밖으로 밀린다)
 */
function moreBtn(rest: number, step: number, add: (from: number) => HTMLElement): HTMLElement | null {
  if (!rest) return null;
  let at = 0;
  const label = (): string => `… ${fmtCount(rest - at)}개 더 보기`;
  const b = h('button', { class: 'mini-btn more-btn' }, label());
  b.addEventListener('click', () => {
    const had = document.activeElement === b;
    const first = add(at);
    at += step;
    if (at < rest) b.textContent = label();
    else b.remove();
    if (had) first.focus({ preventScroll: true });
  });
  return b;
}

/** "속성 사전" 칸 */
export function attrSection(d: SkpDoc, e: EntityInfo): HTMLElement {
  const long = d.attrLong;
  const refs = long ? longRefs(long, (d.scene.meta as { attributes?: unknown[] } | undefined)?.attributes) : null;
  // 사전 이름·열쇠·값은 파일 글이라 번역층에서 뺀다(52차 — 열쇠 "면"이 "Face"로, 값 "무늬"가 "Texture"로 바뀌었다). 앱 글(칩·개수·단추)은 옮긴다
  const block = (dict: AttrDictView): HTMLElement => {
    const keys = dict.src && refs?.get(dict.src);
    const line = ([k, v]: [string, string]): HTMLElement => {
      const v1 = h('dd', { class: 'v' }, h('span', { title: v, translate: 'no' }, v));
      const r = keys?.get(k);
      // 146차: 2,000자에서 자른 글 값 가운데 워커가 떼지 않은 것(ATTR_LONG_CHARS 이하 — 장면 정보에 통째로 있음)도 같은 단추로 원래 글을 보인다
      // (전에는 Blob 자리가 있는 값에만 단추가 있어 2,001~4,000자 값은 뒤를 볼 길이 없었다). 글 값은 잘렸을 때만 화면 글과 다르다(entity.ts attributeText)
      const raw = r ? undefined : (dict.src as Dict | undefined)?.[k];
      const full = r && long ? { chars: r.chars, read: () => readLong(long, r) } : typeof raw === 'string' && raw !== v ? { chars: raw.length, read: async () => raw } : null;
      if (full) {
        const more = h('button', { class: 'mini-btn attr-more' }, `전체 값 보기(${fmtCount(full.chars)}자)`);
        more.addEventListener('click', () => {
          more.disabled = true;
          full.read().then(
            (text) => {
              const box = h('textarea', { class: 'attr-full', readonly: true, rows: 8, spellcheck: 'false', 'aria-label': mixText(mix`${fileText(k)} 전체 값`), 'data-i18n-keep': 'aria-label' });
              box.value = text;
              more.replaceWith(box);
              box.focus();
            },
            // 152차: 버튼 자리에 새로 붙는 글이라 role=alert(aria-live 없이 — 새로 붙어도 읽힘, 알림 상자 오류와 같은 꼴). 전에는 화면 읽기 프로그램이 읽지 않았다
            () => more.replaceWith(h('p', { class: 'hint', role: 'alert' }, '전체 값을 읽지 못했습니다.')),
          );
        });
        v1.append(more);
      }
      return h('div', { class: 'prop-row' }, h('dt', { class: 'k', translate: 'no' }, k), v1);
    };
    // 열쇠·값 줄은 사전마다 dl 하나로(171차 — 패널 이름·값 줄 panel.ts row와 같은 꼴: 줄 칸 div 안 dt·dd)
    const dl = h('dl', {}, ...dict.entries.map(line));
    return h(
      'details',
      { class: 'attr-dict', open: e.dicts.length <= 3 ? true : undefined },
      h(
        'summary',
        {},
        h('span', { translate: 'no' }, dict.name),
        h('span', { class: 'chip' }, dict.source === 'definition' ? '정의' : '이 항목'),
        // 505차: 전체 열쇠 수(전에는 1,000에서 자른 수)
        h('span', { class: 'count' }, `${fmtCount(dict.entries.length + dict.more.length)}개`),
      ),
      dl,
      moreBtn(dict.more.length, ATTR_KEY_LIMIT, (from) => {
        const rows = dict.more.slice(from, from + ATTR_KEY_LIMIT).map((k) => line([k, attributeText((dict.src as Dict)[k])]));
        dl.append(...rows);
        rows[0]!.tabIndex = -1;
        return rows[0]!;
      }),
    );
  };
  const more = moreBtn(e.moreDicts.length, ATTR_DICT_LIMIT, (from) => {
    const next = e.moreDicts.slice(from, from + ATTR_DICT_LIMIT).map(block);
    more!.before(...next);
    return next[0]!.querySelector('summary')!;
  });
  return h('section', { class: 'psec' }, h('h3', {}, '속성 사전'), ...e.dicts.map(block), more);
}
