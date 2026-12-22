/**
 * 3D 보기 키보드 고르기(56차 — keypick.ts, 코어 0.46.0 가상 커서·0.47.0 겹친 것 고르기 돌리기):
 * 알림 틀 사전 열쇠(네 언어, 틀이 번역층에서 다른 글을 바꾸지 않는지), 앱 키·줄자 화살표와 겹치지 않음,
 * 가짜 WebGL2 위 코어 뷰어에서 화살표·Tab·Enter·Esc와 onPick e.cycle → 펼친 단계를 건너뛴 고르기.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Viewer3d, type Pick3d, type PickEvent } from 'opencad-viewer3d';
import {
  KEY_SNAP_KEYS,
  KEY_SNAP_MESSAGES,
  formatKeySnapMessage,
  keySnapAction,
  keySnapHint,
  keySnapMessages,
  keySnapText,
  orderedText,
  pointText,
  type KeySnapMessageFn,
  type KeySnapMessageKey,
  type KeySnapMessages,
} from 'opencad-viewer3d/keysnap';
import { catalogs, languages, registerCatalog, sourceMessage, translate } from '../../site/i18n.mjs';
import { type createDoc, faceOrEdgeSelection, selectionForPick } from '../../src/app/doc';
import {
  KEY_MEASURE_HINT,
  KEY_PICK_ITEM,
  KEY_PICK_TEXT,
  KeyPick,
  LIST_TARGETS,
  PICK_CYCLE,
  keyPickItems,
  keyPickMessageFn,
  keyPickMessages,
  keyPickName,
  pickFaceRanges,
  pickGroupKey,
  type KeyMeasureHost,
} from '../../src/app/keypick';
import { KEY_LOCK_TEXT, KEY_MEASURE_TEXT, guideUndoKey, lockKeyOf, selectAllKey } from '../../src/app/measure';
import { isViewKey, keyAction } from '../../src/app/keys';
import { vcbStartKey } from '../../src/app/vcb';
import { walkKeyOf } from 'opencad-viewer3d/pointer';
import { PICK_LIST_MAX, pickListItems } from '../../src/app/picklist';
import { SHORTCUTS } from '../../src/app/shortcuts';
import { childrenOf, nodeName } from '../../src/app/tree';
import { KEY_AT_TEXT, formatLength, mmPerSceneUnit } from '../../src/app/units';
import { type FakeElement, installDom } from '../fakegl/fakedom';
import { rowDoc } from './rowdoc';

const CODES = languages.filter((l) => l.code !== 'ko').map((l) => l.code);
const HANGUL = /[가-힣]/;
/** 이번에 사전에 더한 열쇠: 알림 틀(이미 있던 면·모서리·보조점은 빼고)과 바로 가기 안내의 새 묶음 */
const SHORTCUT_GROUP = SHORTCUTS.find((g) => g.title === '3D 보기 키보드 고르기')!;
const BEFORE = new Set(['면', '모서리', '보조점']);
// 57차 겹친 것 목록 줄(Shift+F10)은 tests/app/picklist.test.ts가 본다
const ADDED = [
  ...new Set([...Object.values(KEY_PICK_TEXT).filter((t) => !BEFORE.has(t)), SHORTCUT_GROUP.title, ...SHORTCUT_GROUP.items.filter((i) => !i.keys.includes('Shift+F10')).map((i) => i.label)]),
];

describe('알림 틀(네 언어 사전 열쇠)', () => {
  it('앱이 주는 틀은 모두 코어 열쇠이고 네 언어 사전에 있으며, 옮긴 틀에 한글이 남지 않는다', () => {
    for (const k of Object.keys(KEY_PICK_TEXT)) expect(Object.keys(KEY_SNAP_MESSAGES), k).toContain(k);
    expect(ADDED.length).toBe(16);
    for (const code of CODES) {
      for (const t of [...Object.values(KEY_PICK_TEXT), ...ADDED]) expect(catalogs[code][t], `${code}: ${t}`).toBeTruthy();
      const m = keyPickMessages((t) => translate(t, code));
      for (const [k, v] of Object.entries(m)) expect(v, `${code}: ${k}`).not.toMatch(HANGUL);
    }
    // 한국어: 키 안내는 코어 기본 글과 바이트까지 같다(앱 키 = 코어 기본 키라 키를 끼운 열쇠)
    const ko = keySnapMessages(keyPickMessages((t) => t));
    expect(keySnapHint(KEY_SNAP_KEYS, 'pick', true, ko)).toBe(keySnapHint(KEY_SNAP_KEYS, 'pick', true));
    expect(keySnapHint(KEY_SNAP_KEYS, 'pick', true, ko)).toBe('옮기기 ←→↑↓ · 후보 Tab · 고르기 Enter · 끄기 Esc');
    for (const k of ['start', 'end', 'only', 'noPick', 'picked', 'pickedNothing', 'pick.mesh', 'pick.section'] as const) expect(ko[k]).toBe(KEY_SNAP_MESSAGES[k]);
    // SketchUp 선분 묶음은 모서리, 점 묶음은 보조점
    expect([ko['pick.line'], ko['pick.point']]).toEqual(['모서리', '보조점']);
  });

  it('한글이 없는 코어 틀(이름 종류·후보·차례·좌표·키 안내 사이)은 사전에 넣지 않는다 — 사전의 {0} 틀은 모든 화면 글에 맞춰 본다', () => {
    const free = (['pickItem', 'candidate', 'order', 'point', 'hintJoin'] as const).map((k) => KEY_SNAP_MESSAGES[k]);
    for (const t of free) expect(HANGUL.test(t), t).toBe(false);
    for (const code of CODES) {
      for (const t of free) expect(catalogs[code][t], `${code}: ${t}`).toBeUndefined();
      // 사전의 모든 틀은 자리 밖에 한글이 있다(아무 글이나 잡는 틀이 없다). 240차: 가상 커서 자리 글 틀 KEY_AT_TEXT 하나만 뺀다 — 자리 밖 글자가 좌표 꼴
      // (': X '·', Y '·', Z ')이라 좌표 꼴 글만 잡고 그 글은 번역층 밖 알림 칸에만 넣는다(말뭉치에서 잡는 글이 없음은 punct240 시험). 한글이 든 틀로는 한국어 글을 바꾸지 않고 만들 수 없다
      for (const k of Object.keys(catalogs[code]).filter((x) => /\{\d+\}/.test(x) && x !== KEY_AT_TEXT)) expect(k.replace(/\{\d+\}/g, ''), `${code}: ${k}`).toMatch(HANGUL);
      expect(catalogs[code][KEY_AT_TEXT], `${code}: KEY_AT_TEXT`).toMatch(/^\{0\}[:：] ?X \{1\}, Y \{2\}, Z \{3\}$/);
    }
  });

  it('새 열쇠를 더해도 화면 번역층이 옮기는 다른 글은 바뀌지 않는다(예전 열쇠의 틀 채운 글·나눔 글·되찾기)', () => {
    const samples = ['A', '3', '벽', '그룹 1', 'Wood · Layer0'];
    const corpus = new Set<string>();
    const keys = Object.keys(catalogs.en).filter((k) => !ADDED.includes(k));
    for (const k of keys) {
      corpus.add(k);
      if (/\{\d+\}/.test(k)) for (const s of samples) corpus.add(k.replace(/\{\d+\}/g, s));
    }
    // 고른 것 줄·측정 줄처럼 조각을 이은 글, 새 틀과 머리가 같은 글
    for (const t of ['면 · 넓이 12.5 m² · 재질 Wood · 태그 Walls', '그룹 Wall · 위치 House · 면 12', '모서리 · 길이 300 mm', '고르기 방식', '후보 3', '끄기', '옮기기', '골랐습니다', '잘린 면 채우기', '빈 곳'])
      corpus.add(t);
    const full = Object.fromEntries(CODES.map((c) => [c, { ...catalogs[c] }]));
    const run = (): Map<string, string> => {
      const out = new Map<string, string>();
      for (const c of CODES) {
        for (const t of corpus) out.set(`${c}\t${t}`, translate(t, c));
        for (const k of keys) out.set(`src\t${c}\t${k}`, sourceMessage(full[c]![k]!));
      }
      return out;
    };
    const after = run();
    try {
      for (const c of CODES) registerCatalog(c, Object.fromEntries(Object.entries(full[c]!).filter(([k]) => !ADDED.includes(k))));
      const before = run();
      expect(before.size).toBe(after.size);
      const diff = [...before].filter(([k, v]) => after.get(k) !== v);
      expect(diff).toEqual([]);
    } finally {
      for (const c of CODES) registerCatalog(c, full[c]!);
    }
    expect(Object.keys(catalogs.en).length).toBe(keys.length + ADDED.length);
  });

  it('고르기 알림 글(63차 — 코어 글 함수): 코어 틀에 앱 이름·좌표가 끼고, 네 언어 모두 말 차례 틀로 이어 한글이 남지 않는다', () => {
    const num = (v: number): string => `${v} mm`;
    const point = [1, 2, 3] as const;
    /** 코어 뷰어가 만드는 글(viewer.ts pickText·keyAnnounce — 틀 함수로 만드는 조각의 차례) */
    const label = (M: KeySnapMessageFn, name: string, kind: 'mesh' | 'line' | 'edge' | 'point' | 'section' = 'mesh'): string =>
      keySnapText(M, 'pickItem', [name, keySnapText(M, `pick.${kind}` as KeySnapMessageKey)]);
    const body = (M: KeySnapMessageFn, name: string, kind?: 'mesh' | 'line' | 'edge' | 'point' | 'section', index = 1, count = 4): string =>
      orderedText(label(M, name, kind), index, count, pointText(point, num, M), null, M);
    const start = (M: KeySnapMessageFn, name: string): string => keySnapText(M, 'start', [body(M, name, 'mesh', 0), keySnapHint(KEY_SNAP_KEYS, 'pick', true, M)]);
    const picked = (M: KeySnapMessageFn, name: string): string => keySnapText(M, 'picked', [label(M, name)]);
    const ko = keyPickMessageFn((t) => t);
    expect(body(ko, '그룹 Row')).toBe('그룹 Row의 면 2/4: X 1 mm, Y 2 mm, Z 3 mm');
    expect(start(ko, '그룹 Row')).toBe('가상 커서를 켰습니다. 그룹 Row의 면 1/4: X 1 mm, Y 2 mm, Z 3 mm. 옮기기 ←→↑↓ · 후보 Tab · 고르기 Enter · 끄기 Esc');
    expect(picked(ko, '그룹 Row')).toBe('골랐습니다: 그룹 Row의 면');
    expect(keySnapText(ko, 'only', [body(ko, 'Row', 'mesh', 0, 1)])).toBe('Row의 면: X 1 mm, Y 2 mm, Z 3 mm (후보 하나)');
    expect(body(ko, 'Row', 'line')).toBe('Row의 모서리 2/4: X 1 mm, Y 2 mm, Z 3 mm');
    expect(body(ko, 'Row', 'point')).toContain('Row의 보조점 2/4');
    expect(body(ko, 'Row', 'section')).toContain('Row의 잘린 면 2/4');
    // 이름의 틀 글자는 틀로 보지 않는다(한 번만 바꾼다)
    expect(label(ko, '{0}')).toBe('{0}의 면');
    for (const code of CODES) {
      const tr = (t: string): string => translate(t, code);
      const M = keyPickMessageFn(tr);
      const K = keySnapMessages(keyPickMessages(tr));
      for (const kind of ['mesh', 'line', 'edge', 'point', 'section'] as const) {
        // 말 차례 틀(사전 — 이름 뒤에 종류를 붙이는 코어 틀이 아니다), 한글 없음
        expect(label(M, 'Group Row', kind), `${code} ${kind}`).toBe(formatKeySnapMessage(tr(KEY_PICK_ITEM[kind]), ['Group Row']));
        expect(body(M, 'Group Row', kind), `${code} ${kind}`).not.toMatch(HANGUL);
        expect(keySnapText(M, 'picked', [label(M, 'Group Row', kind)]), `${code} ${kind}`).not.toMatch(HANGUL);
      }
      expect(start(M, 'Group Row'), code).not.toMatch(HANGUL);
      // 그 밖의 틀은 keyPickMessages 그대로(값을 끼운 글)
      for (const k of Object.keys(KEY_SNAP_MESSAGES) as KeySnapMessageKey[]) {
        if (k === 'pickItem' || k.startsWith('pick.')) continue;
        expect(keySnapText(M, k, ['A', 'B', 'C', 'D']), `${code} ${k}`).toBe(formatKeySnapMessage(K[k], ['A', 'B', 'C', 'D']));
      }
      for (const k of ['end', 'noPick', 'pickedNothing'] as KeySnapMessageKey[]) expect(K[k], code).not.toMatch(HANGUL);
    }
    const lang = (code: string): KeySnapMessageFn => keyPickMessageFn((t) => translate(t, code));
    expect(start(lang('en'), 'Group Row')).toBe('Virtual cursor on. Face of Group Row 1/4: X 1 mm, Y 2 mm, Z 3 mm. Move ←→↑↓ · Next candidate Tab · Select Enter · Exit Esc');
    // 58차 말 차례: 이름 뒤에 종류를 붙이던 코어 틀("Group Row Face") 대신 언어마다 자연스러운 차례
    expect(picked(lang('en'), 'Group Row')).toBe('Selected Face of Group Row');
    expect(picked(lang('de'), 'Gruppe Row')).toBe('Fläche von Gruppe Row ausgewählt');
    expect(picked(lang('ja'), 'グループ Row')).toBe('選択しました: グループ Rowの面');
    expect(picked(lang('zh-CN'), '群组 Row')).toBe('已选择：群组 Row的面');
    expect(body(lang('en'), 'Group Row', 'line')).toBe('Edge of Group Row 2/4: X 1 mm, Y 2 mm, Z 3 mm');
  });

  it('58차 "이름 + 종류" 틀: 자리 밖에 한글이 든 사전 열쇠(네 언어), 옮긴 틀에 한글이 없고, 더해도 화면 번역층이 옮기는 다른 글은 바뀌지 않는다', () => {
    const added = [...new Set(Object.values(KEY_PICK_ITEM))];
    expect(added.length).toBe(4);
    for (const t of added) expect(t.replace(/\{\d+\}/g, '')).toMatch(HANGUL);
    for (const code of CODES)
      for (const t of added) {
        expect(catalogs[code][t], `${code}: ${t}`).toBeTruthy();
        expect(translate(t, code), `${code}: ${t}`).not.toMatch(HANGUL);
        expect(translate(t, code), `${code}: ${t}`).toContain('{0}');
      }
    const samples = ['A', '3', '벽', '그룹 1', 'Wood · Layer0'];
    const keys = Object.keys(catalogs.en).filter((k) => !added.includes(k as (typeof added)[number]));
    const corpus = new Set<string>(['면', '모서리', '보조점', '잘린 면', '그룹 Wall · 면', '면 · 넓이 12.5 m² · 재질 Wood · 태그 Walls', '모서리 · 길이 300 mm', '잘린 면 채우기']);
    for (const k of keys) {
      corpus.add(k);
      if (/\{\d+\}/.test(k)) for (const s of samples) corpus.add(k.replace(/\{\d+\}/g, s));
    }
    const full = Object.fromEntries(CODES.map((c) => [c, { ...catalogs[c] }]));
    const run = (): Map<string, string> => {
      const out = new Map<string, string>();
      for (const c of CODES) {
        for (const t of corpus) out.set(`${c}\t${t}`, translate(t, c));
        for (const k of keys) out.set(`src\t${c}\t${k}`, sourceMessage(full[c]![k]!));
      }
      return out;
    };
    const after = run();
    try {
      for (const c of CODES) registerCatalog(c, Object.fromEntries(Object.entries(full[c]!).filter(([k]) => !added.includes(k as (typeof added)[number]))));
      const before = run();
      expect([...before].filter(([k, v]) => after.get(k) !== v)).toEqual([]);
    } finally {
      for (const c of CODES) registerCatalog(c, full[c]!);
    }
  });
});

describe('59차 줄자·각도기 키보드 점 찍기 열쇠', () => {
  it('키 안내·알림 글·바로 가기 줄 열쇠는 네 언어 사전에 있고 한글이 남지 않으며, 더해도 화면 번역층이 옮기는 다른 글은 바뀌지 않는다', () => {
    const rows = SHORTCUTS.flatMap((g) => g.items).filter((i) => i.label.startsWith('줄자·각도기를 켠 동안 3D') || i.label.startsWith('줄자·각도기의 가상 커서'));
    // 125차: 가상 커서 Tab·Shift+Tab(겹친 스냅 후보 돌리기) 줄. 219차: 커서를 켠 동안 방향 잠금 X·Y·Z·L 줄 둘(화살표 →←↑·↓ 줄 꼴)
    expect(rows.map((r) => r.keys.join(' '))).toEqual(['Enter', '← → ↑ ↓', 'X Y Z', 'L', 'Tab Shift+Tab', 'Esc']);
    // 키 안내의 옮기기·끄기는 56차 열쇠 그대로
    expect(KEY_MEASURE_HINT.filter((t) => (Object.values(KEY_PICK_TEXT) as string[]).includes(t))).toEqual(['옮기기 ←→↑↓', '끄기 Esc']);
    // 219차: 방향 잠금 키가 푼 것의 알림 글 둘(잠근 것은 잠금 안내 LOCK_HINTS·PLANE_HINTS 그대로 — 이미 있는 열쇠)
    const added = [
      ...new Set([
        ...KEY_MEASURE_HINT.filter((t) => !(Object.values(KEY_PICK_TEXT) as string[]).includes(t)),
        ...Object.values(KEY_MEASURE_TEXT),
        ...Object.values(KEY_LOCK_TEXT),
        ...rows.map((r) => r.label),
      ]),
    ];
    // 키 안내 둘(찍기·방향 잠금) + 알림 글 다섯 + 219차 푼 글 둘 + 바로 가기 줄 여섯(219차 X·Y·Z·L 둘 더함)
    expect(added.length).toBe(15);
    for (const t of added) expect(t.replace(/\{\d+\}/g, ''), t).toMatch(HANGUL);
    for (const code of CODES)
      for (const t of [...KEY_MEASURE_HINT, ...added]) {
        expect(catalogs[code][t], `${code}: ${t}`).toBeTruthy();
        expect(translate(t, code), `${code}: ${t}`).not.toMatch(HANGUL);
        if (t.includes('{0}')) expect(translate(t, code), `${code}: ${t}`).toContain('{0}');
      }
    expect(translate('시작점을 찍었습니다. {0}', 'en').replace('{0}', 'Endpoint: X 0 mm, Y 0 mm, Z 0 mm')).toBe('Start point placed. Endpoint: X 0 mm, Y 0 mm, Z 0 mm');
    const samples = ['A', '3', '벽', '그룹 1', 'Wood · Layer0', '끝점: X 0 mm, Y 0 mm, Z 0 mm'];
    const keys = Object.keys(catalogs.en).filter((k) => !added.includes(k));
    const corpus = new Set<string>(['찍기', '중심', '시작점', '기준 방향', '끝점 · 100 mm', '거리 100 mm (dx 100 mm · dy 0 mm · dz 0 mm)', '각도 90.0°', '줄자: 끝점을 누르세요 · Esc 취소']);
    for (const k of keys) {
      corpus.add(k);
      if (/\{\d+\}/.test(k)) for (const s of samples) corpus.add(k.replace(/\{\d+\}/g, s));
    }
    const full = Object.fromEntries(CODES.map((c) => [c, { ...catalogs[c] }]));
    const run = (): Map<string, string> => {
      const out = new Map<string, string>();
      for (const c of CODES) {
        for (const t of corpus) out.set(`${c}\t${t}`, translate(t, c));
        for (const k of keys) out.set(`src\t${c}\t${k}`, sourceMessage(full[c]![k]!));
      }
      return out;
    };
    const after = run();
    try {
      for (const c of CODES) registerCatalog(c, Object.fromEntries(Object.entries(full[c]!).filter(([k]) => !added.includes(k))));
      const before = run();
      expect(before.size).toBe(after.size);
      expect([...before].filter(([k, v]) => after.get(k) !== v)).toEqual([]);
    } finally {
      for (const c of CODES) registerCatalog(c, full[c]!);
    }
  });
});

describe('키 겹침', () => {
  it('SKP 키(T·PageUp·PageDown·?·F7·Delete·Backspace)는 가상 커서 키가 아니다', () => {
    for (const key of ['t', 'T', 'PageUp', 'PageDown', '?', 'F7', 'Delete', 'Backspace', 'f', 'F', '1', '7'])
      for (const shiftKey of [false, true]) expect(keySnapAction({ key, shiftKey }, KEY_SNAP_KEYS), key).toBeNull();
    // 앱 키 규칙도 그 키를 제 할 일로 그대로 쓴다(가상 커서가 켜져 있어도)
    const base = { hasDoc: true, hasPages: true, keyCursor: true };
    expect(keyAction({ ...base, key: 'T' })).toEqual({ kind: 'tape' });
    expect(keyAction({ ...base, key: 'PageDown' })).toEqual({ kind: 'page', delta: 1 });
    expect(keyAction({ ...base, key: 'F7' })).toEqual({ kind: 'grid' });
    expect(keyAction({ ...base, key: '?' })).toEqual({ kind: 'help' });
  });

  it('가상 커서 키(화살표·Tab·Shift+Tab·Enter·Esc)는 앱 키 규칙이 뷰어로 넘기고, Esc는 커서가 켜져 있으면 고른 것보다 커서를 먼저 끈다', () => {
    const keys = Object.values(KEY_SNAP_KEYS).flat();
    expect(keys.sort()).toEqual(['ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'Enter', 'Escape', 'Shift+Tab', 'Tab']);
    for (const k of keys) {
      const key = k.split('+').pop()!;
      expect(keyAction({ key, hasDoc: true, keyCursor: true }), k).toEqual({ kind: 'viewer' });
    }
    expect(keyAction({ key: 'Escape', hasDoc: true })).toEqual({ kind: 'clearSelection' });
    // 측정·걷기의 Esc 차례가 먼저(그때는 키보드 고르기가 꺼져 있거나 코어가 커서를 끈다)
    expect(keyAction({ key: 'Escape', hasDoc: true, keyCursor: true, measureMode: true })).toEqual({ kind: 'measureOff' });
    expect(keyAction({ key: 'Escape', hasDoc: true, keyCursor: true, walking: true })).toEqual({ kind: 'walkOff' });
    // 목록·메뉴의 화살표는 그쪽 것
    expect(keyAction({ key: 'ArrowLeft', hasDoc: true, keyCursor: true, inList: true })).toBeNull();
  });

  it('줄자·각도기 화살표(방향 잠금)와 겹치지 않게 측정 도구를 켜면 키보드 고르기 대신 Enter로 켜는 점 찍기(59차 — 받는 중인 도구는 끈다)', () => {
    const app = readFileSync(resolve(__dirname, '../../src/app/app.ts'), 'utf8');
    expect(app).toMatch(/const mode = this\.measureModeNow;\n\s*\/\/[^\n]*\n\s*this\.keyPick\?\.follow\(mode\);/);
    expect(app).toMatch(/new keyPicking\.KeyPick\(v, this\.els\.viewHost, \(\) => this\.doc, this\)/);
    // 창 키: 측정 도구를 켠 동안 측정 도구 키는 keypick.ts handleKey로(가상 커서 화살표·Enter·Esc 차례가 먼저)
    expect(app).toMatch(
      /\n(\s*\/\/[^\n]*\n)+\s*if \(this\.keyPick\?\.handleKey\(ev\)\) \{\n\s*ev\.stopPropagation\(\);\n\s*return;\n\s*\}\n\s*\/\/[^\n]*\n\s*if \(tool\?\.active && !isEditableTarget\(ev\.target\) && ev\.key === 'Escape' && !this\.busy\) \{/,
    );
    expect(app).not.toMatch(/tool\.handleKey\(ev\)/);
    // 화살표를 스스로 쓰는 곳 고르개는 앱 창 키의 keys.ts inList와 같다(첫 화면 조각이 함수를 내보내지 않게 키보드 조각에 따로 둔 사본)
    expect(readFileSync(resolve(__dirname, '../../src/app/keys.ts'), 'utf8')).toContain(`el.closest('${LIST_TARGETS}')`);
    const arrows = SHORTCUTS.flatMap((g) => g.items).filter((i) => i.label.startsWith('줄자 끝점·각도기 방향'));
    expect(arrows.flatMap((i) => i.keys).filter((k) => /[←→↑↓]/.test(k)).sort()).toEqual(['←', '↑', '→', '↓']);
    expect(SHORTCUT_GROUP.items[0]!.label).toContain('줄자·각도기를 끈 동안');
  });

  it('219차 X·Y·Z·L(가상 커서를 켠 동안 방향 잠금)은 SKP 키·측정값 칸·측정 도구 조합 키·코어 가상 커서 키·걷기 키와 겹치지 않고, 바로 가기 안내 줄의 키는 측정 도구가 적은 차례로 읽는다', () => {
    const items = SHORTCUTS.flatMap((g) => g.items);
    const rows = items.filter((i) => i.keys.some((k) => /^[XYZL]$/.test(k)));
    expect(rows.map((r) => r.keys.join(' '))).toEqual(['X Y Z', 'L']);
    // 적은 차례가 빨강·녹색·파랑(화살표 →·←·↑ 줄과 같은 차례), L은 ↓ 줄과 같은 할 일 — 두 줄의 할 일 글은 화살표 줄과 같다
    expect(rows[0]!.keys.map((key) => lockKeyOf({ key, code: '' }))).toEqual(['x', 'y', 'z']);
    expect(rows[1]!.keys.map((key) => lockKeyOf({ key, code: '' }))).toEqual(['l']);
    const arrows = items.filter((i) => i.label.startsWith('줄자 끝점·각도기 방향') && i.keys.some((k) => /[←→↑↓]/.test(k)));
    const tail = (s: string): string => s.slice(s.indexOf(': '));
    expect(rows.map((r) => tail(r.label))).toEqual(arrows.map((a) => tail(a.label)));
    // 다른 바로 가기 줄에 수정 키 없는 X·Y·Z·L이 없다
    expect(items.filter((i) => !rows.includes(i)).flatMap((i) => i.keys).filter((k) => /^[XYZL]$/i.test(k))).toEqual([]);
    for (const key of ['x', 'X', 'y', 'Y', 'z', 'Z', 'l', 'L']) {
      // 앱 창 키는 제 할 일이 없어 뷰어로 넘기고(SKP 키 T·F7·PageUp·PageDown·?·Ctrl/⌘+O와 겹치지 않음), 보기 키·측정값 칸 첫 글자도 아니다
      expect(keyAction({ key, hasDoc: true, hasPages: true, keyCursor: true, measureMode: true }), key).toEqual({ kind: 'viewer' });
      expect(isViewKey({ key }), key).toBe(false);
      expect(vcbStartKey({ key, ctrlKey: false, metaKey: false, altKey: false }), key).toBe(false);
      // 측정 도구 조합 키(안내 되돌리기·다시 하기 Ctrl·⌘+Z·Y, 모두 고르기·풀기 Ctrl·⌘+A·T)는 수정 키가 있어야
      const plain = { key, code: '', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false };
      expect(guideUndoKey(plain), key).toBeNull();
      expect(selectAllKey(plain), key).toBeNull();
      // 코어 가상 커서 키(화살표·Tab·Enter·Esc)·걷기 키(W·A·S·D·Q·E — 물리 키)도 아니다
      for (const shiftKey of [false, true]) expect(keySnapAction({ key, shiftKey }, KEY_SNAP_KEYS), key).toBeNull();
      expect(walkKeyOf({ key }), key).toBeNull();
    }
    for (const code of ['KeyX', 'KeyY', 'KeyZ', 'KeyL']) expect(walkKeyOf({ code, key: 'Process' }), code).toBeNull();
    // 수정 키와 함께인 Z·Y는 그대로 안내 되돌리기·다시 하기(측정 도구 keyLock은 수정 키가 있으면 받지 않는다 — tests/app/measure.test.ts 219차)
    expect(guideUndoKey({ key: 'z', code: 'KeyZ', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false })).toBe('undo');
    expect(guideUndoKey({ key: 'y', code: 'KeyY', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false })).toBe('redo');
  });
});

// ── 가짜 WebGL2 위 코어 뷰어(모형: 감싼 그룹 Row 안 상자 Near·Far — rowdoc.ts) ──

let dom: ReturnType<typeof installDom>;
const views: Viewer3d[] = [];
beforeAll(() => {
  dom = installDom();
});
afterAll(() => {
  for (const v of views) v.dispose();
  dom.restore();
});

function setup(): { v: Viewer3d; kp: KeyPick; d: ReturnType<typeof createDoc>; cv: FakeElement; host: FakeElement; picks: [Pick3d | null, PickEvent][] } {
  const d = rowDoc();
  const host = dom.host();
  const v = new Viewer3d(host as unknown as HTMLElement, { animate: false, keyboard: true, viewCube: false, grid: false });
  views.push(v);
  v.setScene(d.scene);
  v.setView('right', false);
  v.fit(false);
  const picks: [Pick3d | null, PickEvent][] = [];
  v.onPick((p, e) => picks.push([p, e]));
  const kp = new KeyPick(v, host as unknown as HTMLElement, () => d);
  return { v, kp, d, cv: v.canvas as unknown as FakeElement, host, picks };
}
const key = (cv: FakeElement, k: string, shiftKey = false): void => cv.fire('keydown', { key: k, shiftKey, defaultPrevented: false });

describe('가짜 WebGL2 코어 뷰어 — 키보드 고르기', () => {
  it('켜면 코어 setKeyboardSnap에 앱 고르기 선택·틀을 주고, 알림 칸(role=status, 번역층 밖)과 캔버스 키 안내를 단다', () => {
    const { v, kp, host, cv } = setup();
    const live = host.children.find((c) => c.className === 'kp-live')!;
    expect(live.getAttribute('role')).toBe('status');
    expect(live.hasAttribute('data-i18n-skip')).toBe(true);
    expect(v.keyboardSnap).toBeNull();
    kp.set(true);
    const ks = v.keyboardSnap!;
    // 59차: 앱 묶음 열쇠(pickGroupKey — tests/app/pickgroup.test.ts), 60차: 그물 면 후보 표식(SketchUp 면 구간)
    expect(ks.pickCycle).toEqual({ ...PICK_CYCLE, group: expect.any(Function), facePreview: true, faceRanges: expect.any(Function) });
    // 63차: 글 전체를 코어가 만든다 — 말 차례 글 함수·그 차례의 앱 이름·모형 단위 수
    expect(ks.messages).toEqual(expect.any(Function));
    expect(ks.pickName).toEqual(expect.any(Function));
    expect(ks.formatNumber).toEqual(expect.any(Function));
    expect(cv.getAttribute('aria-keyshortcuts')).toBe('ArrowLeft ArrowRight ArrowUp ArrowDown Enter');
    kp.set(false);
    expect(v.keyboardSnap).toBeNull();
    expect(cv.getAttribute('aria-keyshortcuts')).toBeNull();
  });

  it('화살표로 켠 커서 자리의 겹친 면을 Tab으로 돌리고 Enter로 고른다 — 둘째부터 onPick e.cycle, 앱은 펼친 단계를 건너뛰어 그 상자를 고른다', () => {
    const { v, kp, d, cv, picks } = setup();
    kp.set(true);
    const t = d.tree!;
    const row = childrenOf(t, -1)[0]!;
    const [far, near] = childrenOf(t, row);
    expect([nodeName(t, row), nodeName(t, far!), nodeName(t, near!)]).toEqual(['Row', 'Far', 'Near']);
    key(cv, 'ArrowLeft');
    const c = v.keyboardCursor!;
    expect(c.mode).toBe('pick');
    // 가운데 시선: Near 앞면(첫 후보 — Row를 고른다), Near 뒷면(가장 안쪽 Near), Far 앞면(Far) — 63차: Far 뒷면은 앞 후보와 고를 것이 같아 묶인다(62차까지 넷)
    expect(c.count).toBe(3);
    expect(kp.text).toMatch(/^가상 커서를 켰습니다\. 그룹 Row의 면 1\/3: X [^,]+, Y [^,]+, Z [^.]+\. 옮기기 ←→↑↓ · 후보 Tab · 고르기 Enter · 끄기 Esc$/);
    key(cv, 'Tab');
    expect(v.keyboardCursor!.index).toBe(1);
    // 둘째 후보 이름은 펼친 단계를 건너뛴 가장 안쪽 노드(Near)
    expect(kp.text).toMatch(/^그룹 Near의 면 2\/3: /);
    key(cv, 'Tab');
    expect(kp.text).toMatch(/^그룹 Far의 면 3\/3: /);
    key(cv, 'Enter');
    expect(picks.length).toBe(1);
    const [p, e] = picks[0]!;
    expect(e.cycle).toEqual({ index: 2, count: 3 });
    expect(e.pointerType).toBe('keyboard');
    // 앱 고르기: 보통(펼친 단계) = Row, 돌린 후보(e.cycle) = Far
    expect(selectionForPick(d, p)).toEqual({ kind: 'outline', index: d.outline.findIndex((r) => r.node === row) });
    expect(selectionForPick(d, p, false, true)).toEqual({ kind: 'node', index: far });
    expect(kp.text).toBe('골랐습니다: 그룹 Far의 면');
    // 면·모서리 방식이면 돌린 후보도 그 면
    d.pickMode = 'face';
    expect(selectionForPick(d, p, false, true)?.kind).toBe('face');
    expect(keyPickName(d, p!, true)).toBe('그룹 Far');
    d.pickMode = 'open';
    // 첫째 후보 Enter는 0.46.0처럼 누르기와 같은 고르기(cycle 없음)
    key(cv, 'Tab', true);
    key(cv, 'Tab', true);
    expect(v.keyboardCursor!.index).toBe(0);
    key(cv, 'Enter');
    expect(picks[1]![1].cycle).toBeUndefined();
    expect(kp.text).toBe('골랐습니다: 그룹 Row의 면');
    // Esc는 커서를 끈다(알림), 그 뒤 Tab은 받지 않는다(초점 이동)
    key(cv, 'Escape');
    expect(v.keyboardCursor).toBeNull();
    expect(kp.text).toBe('가상 커서를 껐습니다');
    key(cv, 'Tab');
    expect(v.keyboardCursor).toBeNull();
  });

  it('63차 알림 글: 네 언어에서 62차까지 앱이 만들던 글과 틀·차례·이름·좌표가 같다(시작·돌리기·Enter 고름·후보 하나 — 코어 뷰어가 만든 글)', () => {
    // 62차까지의 keyPickText 그대로 — 코어 글로 맡긴 뒤에도 글이 같은지 보는 비교 기준
    const before = (
      a: { reason: string; index: number; count: number; pick: Pick3d },
      M: KeySnapMessages,
      items: ReturnType<typeof keyPickItems>,
      name: string,
      num: (v: number) => string,
    ): string => {
      const p = a.pick;
      const label = formatKeySnapMessage(items[p.section ? 'section' : p.kind], [name]);
      if (a.reason === 'commit') return formatKeySnapMessage(M.picked, [label]);
      const body = orderedText(label, a.index, a.count, pointText(p.point, num, M), null, M);
      if (a.reason === 'start') return formatKeySnapMessage(M.start, [body, keySnapHint(KEY_SNAP_KEYS, 'pick', true, M)]);
      if (a.reason === 'cycle' && a.count === 1) return formatKeySnapMessage(M.only, [body]);
      return body;
    };
    for (const code of ['ko', ...CODES]) {
      const tr = (t: string): string => (code === 'ko' ? t : translate(t, code));
      const { v, kp, d, cv } = setup();
      kp.set(true);
      const ks = v.keyboardSnap!;
      const seen: { reason: string; index: number; count: number; pick: Pick3d; text: string }[] = [];
      /** 앱이 켠 그대로(이름·수 꼴·알림), 글 함수만 이 언어로 */
      const on = (pickCycle: typeof ks.pickCycle): void =>
        v.setKeyboardSnap({
          ...ks,
          pickCycle,
          messages: keyPickMessageFn(tr),
          announce: (a) => {
            if (a.pick) seen.push({ reason: a.reason, index: a.index, count: a.count, pick: a.pick, text: a.text });
            ks.announce!(a);
          },
        });
      on(ks.pickCycle);
      const M = keySnapMessages(keyPickMessages(tr));
      const items = keyPickItems(tr);
      const mm = mmPerSceneUnit(d.scene.units);
      const check = (reason: string): void => {
        const a = seen.at(-1)!;
        const name = keyPickName(d, a.pick, a.index > 0);
        expect(a.reason, code).toBe(reason);
        expect(kp.text, code).toBe(a.text);
        expect(a.text, `${code} ${reason}`).toBe(before(a, M, items, name, (x) => formatLength(x * mm, d.units)));
        // 좌표는 모형 단위 글(코어 기본의 장면 수가 아니다), 옮긴 글에는 이름(시험 앱 언어는 한국어) 밖에 한글이 남지 않는다
        if (reason !== 'commit') expect(a.text, code).toContain(formatLength(a.pick.point[0]! * mm, d.units));
        if (code !== 'ko') expect(a.text.replaceAll(name, ''), code).not.toMatch(HANGUL);
      };
      key(cv, 'ArrowLeft');
      check('start');
      expect(seen.at(-1)!.count).toBe(3);
      key(cv, 'Tab');
      check('cycle');
      key(cv, 'Tab');
      check('cycle');
      key(cv, 'Enter');
      check('commit');
      expect(seen.at(-1)!.index).toBe(2);
      key(cv, 'ArrowUp');
      check('move');
      // 후보 하나인 자리(모든 후보를 한 묶음으로): Tab이 그 자리에 머문다
      on({ ...(ks.pickCycle as object), group: () => 'one' });
      key(cv, 'Tab');
      expect(seen.at(-1)!.count).toBe(1);
      check('cycle');
      kp.set(false);
    }
  });

  it('60차 그물 면 후보 표식: 코어가 그릴 때 지금 후보의 SketchUp 면 구간(해석기 면 경계)을 묻고, 면이 아닌 후보·면 경계가 없는 그물은 null(코어 같은 평면 어림) — 줄자·각도기 방식은 묻지 않는다', () => {
    const { v, d, cv, host } = setup();
    let asked = 0;
    const doc = (): typeof d => (asked++, d);
    const measureTool: KeyMeasureHost = { active: true, handleKey: () => false, keyHover: () => '끝점', keyEnd: () => undefined, keyPlace: () => '', keyCycle: () => null };
    const kp = new KeyPick(v, host as unknown as HTMLElement, doc, { measureTool });
    kp.set(true);
    key(cv, 'ArrowLeft');
    const c = v.keyboardCursor!;
    expect(c.count).toBe(3);
    const picks = v.pickCandidates(c.x, c.y, { ...PICK_CYCLE, pointerType: 'keyboard' });
    expect(picks.map((p) => p.kind)).toEqual(['mesh', 'mesh', 'mesh', 'mesh']);
    // 가운데 시선의 상자 면 = 사각형 하나 = 삼각형 둘(해석기 면 경계와 같은 구간)
    for (const p of picks) {
      const f = faceOrEdgeSelection(d, p);
      expect(f?.kind).toBe('face');
      if (f?.kind !== 'face') continue;
      expect(pickFaceRanges(d, p)).toEqual([{ start: f.start, count: 2 }]);
      expect(f.start).toBeLessThanOrEqual(p.index);
      expect(p.index).toBeLessThan(f.start + f.count);
    }
    const fr = (v.keyboardSnap!.pickCycle as { faceRanges: (p: Pick3d) => unknown }).faceRanges;
    expect(fr(picks[2]!)).toEqual(pickFaceRanges(d, picks[2]!));
    // 코어가 덧그림을 그릴 때 지금 후보의 면을 앱에 묻는다(Tab으로 돌린 후보도)
    asked = 0;
    v.renderNow();
    expect(asked).toBeGreaterThan(0);
    key(cv, 'Tab');
    asked = 0;
    v.renderNow();
    expect(asked).toBeGreaterThan(0);
    // 면이 아닌 후보·잘린 면·문서 없음·면 경계가 없는 그물(옛 장면)은 null
    const p = picks[0]!;
    expect(pickFaceRanges(d, { ...p, kind: 'line' })).toBeNull();
    expect(pickFaceRanges(d, { ...p, kind: 'point' })).toBeNull();
    expect(pickFaceRanges(d, { ...p, section: true, index: -1 })).toBeNull();
    expect(pickFaceRanges(null, p)).toBeNull();
    expect(pickFaceRanges({ ...d, faceIndex: { ...d.faceIndex, faceRuns: d.faceIndex.faceRuns.map(() => null) } }, p)).toBeNull();
    // 줄자·각도기(59차 — 후보 돌리기 없음): 켠 커서의 덧그림은 앱 면을 묻지 않는다(측정 도구 표식과 겹치지 않는다)
    kp.setMode('tape');
    expect(v.keyboardSnap!.pickCycle).toBe(false);
    key(cv, 'Enter');
    expect(v.keyboardCursor).not.toBeNull();
    asked = 0;
    v.renderNow();
    expect(asked).toBe(0);
    kp.set(false);
  });

  it('57차 겹친 것 목록 항목: 같은 자리 코어 pickCandidates를 앱 고르기로 묶는다(첫째 펼친 단계, 둘째부터 가장 안쪽·면 방식은 면마다 — 63차 코어 후보 차례)', () => {
    const { v, d } = setup();
    const t = d.tree!;
    const row = childrenOf(t, -1)[0]!;
    const [far, near] = childrenOf(t, row);
    const cx = v.canvas.clientWidth / 2 || 400;
    const cy = v.canvas.clientHeight / 2 || 300;
    const candidates = (): Pick3d[] => v.pickCandidates(cx, cy, { ...PICK_CYCLE, pointerType: 'mouse', max: PICK_LIST_MAX, group: pickGroupKey(() => d) });
    const picks = candidates();
    // 가운데 시선: Near 앞면(Row를 고른다), Near 뒷면(Near), Far 앞면(Far — 뒷면은 같은 고른 것이라 묶인다, 가상 커서 Tab 차례와 같다)
    expect(picks.length).toBe(3);
    const items = pickListItems(d, picks);
    expect(items.map((i) => [i.name, i.kind])).toEqual([
      ['그룹 Row', '면'],
      ['그룹 Near', '면'],
      ['그룹 Far', '면'],
    ]);
    expect(items.map((i) => i.sel)).toEqual([
      { kind: 'outline', index: d.outline.findIndex((r) => r.node === row) },
      { kind: 'node', index: near },
      { kind: 'node', index: far },
    ]);
    // 고를 것은 그 후보로 앱 onPick이 고르는 것과 같다(첫째는 보통, 둘째부터 e.cycle)
    expect(items[0]!.sel).toEqual(selectionForPick(d, items[0]!.pick));
    expect(items[2]!.sel).toEqual(selectionForPick(d, items[2]!.pick, false, true));
    expect(items[2]!.pick).toEqual(picks[2]);
    // 면·모서리 방식: 면마다 하나(넷), 이름은 그 면을 품은 가장 안쪽 그룹
    d.pickMode = 'face';
    const faces = pickListItems(d, candidates());
    expect(faces.map((i) => [i.name, i.sel?.kind])).toEqual([
      ['그룹 Near', 'face'],
      ['그룹 Near', 'face'],
      ['그룹 Far', 'face'],
      ['그룹 Far', 'face'],
    ]);
    d.pickMode = 'open';
    // 잘린 면 후보는 뺀다(앱이 고르지 않는다), 종류는 지금 언어
    const en = pickListItems(d, [{ ...picks[0]!, section: true }, ...picks.slice(1)], (x) => translate(x, 'en'));
    expect(en.map((i) => [i.name, i.kind])).toEqual([
      ['그룹 Near', 'Face'],
      ['그룹 Far', 'Face'],
    ]);
    expect(pickListItems(d, [{ ...picks[0]!, kind: 'line' }], (x) => x)[0]!.kind).toBe('모서리');
  });

  it('줄자·각도기를 켜면(set(false)) 켜진 커서도 끄고 화살표를 받지 않는다(측정 도구의 방향 잠금 몫), 다시 켜면 받는다', () => {
    const { v, kp, cv } = setup();
    kp.set(true);
    key(cv, 'ArrowUp');
    expect(v.keyboardCursor).not.toBeNull();
    kp.set(false);
    expect(v.keyboardCursor).toBeNull();
    expect(kp.text).toBe('');
    key(cv, 'ArrowUp');
    expect(v.keyboardCursor).toBeNull();
    kp.set(true);
    key(cv, 'ArrowUp');
    expect(v.keyboardCursor).not.toBeNull();
    // 언어를 다시 맞춰도 켜진 커서는 그대로
    kp.relocalize();
    expect(v.keyboardCursor).not.toBeNull();
    expect(kp.enabled).toBe(true);
  });

  it('59차 줄자·각도기: Enter로만 커서를 켜고(꺼진 동안 화살표는 측정 도구 몫), 켠 동안 화살표는 커서 옮기기·Enter는 측정 도구로 찍기·Esc는 지울 것이 먼저', () => {
    const { v, cv, picks, d, host: el } = setup();
    const calls: string[] = [];
    let clearable = false;
    const host: KeyMeasureHost = {
      active: true,
      handleKey: (e) => {
        calls.push(`key ${e.key}`);
        if (e.key !== 'Escape' || !clearable) return false;
        clearable = false;
        return true;
      },
      keyHover: (x, y) => {
        calls.push(`hover ${x},${y}`);
        return `끝점: ${x},${y}`;
      },
      keyEnd: (keep) => void calls.push(`end ${keep}`),
      keyPlace: (shift) => {
        calls.push(`place ${shift}`);
        return '시작점을 찍었습니다. 끝점';
      },
      // 125차: 커서 자리 후보가 하나(받지 않음 — Tab은 초점 이동, Esc는 예전 차례)
      keyCycle: () => null,
    };
    /** 앱 창 키 처리기가 handleKey에 넘기는 키 사건(대상 = 3D 보기) */
    const ev = (k: string, o: Record<string, unknown> = {}): KeyboardEvent =>
      ({ key: k, type: 'keydown', target: cv, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, defaultPrevented: false, preventDefault() {}, ...o }) as unknown as KeyboardEvent;
    // 측정 도구를 받기 전에는 줄자 방식이 아니라 끈다(측정 도구 키도 없다)
    const app: { measureTool: KeyMeasureHost | null } = { measureTool: null };
    const kp = new KeyPick(v, el as unknown as HTMLElement, () => d, app);
    kp.follow('tape');
    expect(v.keyboardSnap).toBeNull();
    expect(kp.handleKey(ev('ArrowRight'))).toBe(false);
    // 받는 중(측정 도구가 아직 꺼짐)도 끈다
    app.measureTool = { ...host, active: false };
    kp.follow('tape');
    expect(v.keyboardSnap).toBeNull();
    expect(kp.handleKey(ev('ArrowRight'))).toBe(false);
    app.measureTool = host;
    kp.follow('tape');
    expect(v.keyboardSnap!.pickCycle).toBe(false);
    expect(kp.enabled).toBe(false);
    // 커서가 꺼진 동안 화살표: 측정 도구(방향 잠금)만 — 다루지 않았어도 커서를 켜지 않는다. 목록 안의 화살표는 그쪽 것
    expect(kp.handleKey(ev('ArrowRight'))).toBe(true);
    expect(calls).toEqual(['key ArrowRight']);
    expect(v.keyboardCursor).toBeNull();
    expect(kp.handleKey(ev('ArrowRight', { target: { closest: () => ({}) } }))).toBe(false);
    expect(calls).toEqual(['key ArrowRight']);
    // 다른 키는 측정 도구 키 그대로(다루지 않았으면 앱 차례로 — 꺼진 동안 Enter는 앱이 코어로 넘긴다)
    expect(kp.handleKey(ev('Enter'))).toBe(false);
    expect(calls.at(-1)).toBe('key Enter');
    // 코어 Enter: 가운데에 켜고 측정 도구가 그 자리를 추정, 키 안내는 찍기·방향 잠금
    key(cv, 'Enter');
    expect(v.keyboardCursor).toMatchObject({ x: 400, y: 300, mode: 'pick' });
    expect(kp.text).toBe('가상 커서를 켰습니다. 끝점: 400,300. 옮기기 ←→↑↓ · 찍기 Enter · 방향 잠금 Shift·X·Y·Z·L · 끄기 Esc');
    // 켠 동안 화살표는 코어 커서 옮기기(Shift는 크게) — 측정 도구의 방향 잠금으로 가지 않는다
    calls.length = 0;
    expect(kp.handleKey(ev('ArrowRight'))).toBe(true);
    expect(kp.handleKey(ev('ArrowDown', { shiftKey: true }))).toBe(true);
    expect(v.keyboardCursor).toMatchObject({ x: 405, y: 350 });
    expect(kp.text).toBe('끝점: 405,350');
    expect(calls).toEqual(['hover 405,300', 'hover 405,350']);
    // Tab: 측정 도구가 받지 않으면(커서 자리 후보 하나 — 125차 keyCycle) 앱 → 코어도 받지 않아 초점 이동
    expect(kp.handleKey(ev('Tab'))).toBe(false);
    expect(v.handleKey(ev('Tab'))).toBe(false);
    // Enter: 커서 자리에 측정 도구로 찍기(코어 고르기 onPick 없이), Shift+Enter는 shift
    expect(kp.handleKey(ev('Enter', { shiftKey: true }))).toBe(true);
    expect(calls.at(-1)).toBe('place true');
    expect(kp.text).toBe('시작점을 찍었습니다. 끝점');
    expect(picks).toEqual([]);
    // 3D 보기가 아닌 곳의 Enter는 찍지 않는다
    expect(kp.handleKey(ev('Enter', { target: null }))).toBe(false);
    // Esc: 측정 도구가 지울 것(점·결과)이 먼저, 없으면 커서 끄기 — 초점이 3D 보기에 있으면 표식을 거둔다
    clearable = true;
    expect(kp.handleKey(ev('Escape'))).toBe(true);
    expect(v.keyboardCursor).not.toBeNull();
    cv.focus();
    expect(kp.handleKey(ev('Escape'))).toBe(true);
    expect(v.keyboardCursor).toBeNull();
    expect(calls.at(-1)).toBe('end false');
    expect(kp.text).toBe('가상 커서를 껐습니다');
    // 초점이 다른 곳(측정값 칸)으로 가서 꺼지면 표식을 그 자리에 둔다(친 길이의 방향)
    key(cv, 'Enter');
    expect(v.keyboardCursor).not.toBeNull();
    dom.doc.activeElement = dom.host();
    cv.fire('blur', {});
    expect(v.keyboardCursor).toBeNull();
    expect(calls.at(-1)).toBe('end true');
    // 각도기로 바꾸면 켜진 커서는 알리지 않고 끈다, 고르기 도구로 돌아오면 고르기 선택
    cv.focus();
    key(cv, 'Enter');
    kp.setMode('protractor');
    expect(v.keyboardCursor).toBeNull();
    expect(v.keyboardSnap!.pickCycle).toBe(false);
    kp.setMode('pick');
    expect(kp.enabled).toBe(true);
    expect(v.keyboardSnap!.pickCycle).toEqual({ ...PICK_CYCLE, group: expect.any(Function), facePreview: true, faceRanges: expect.any(Function) });
    expect(kp.handleKey(ev('ArrowRight'))).toBe(false);
  });

  it('125차 줄자·각도기 가상 커서의 Tab·Shift+Tab·돌리는 중 Esc: 측정 도구 keyCycle이 받으면 그 글을 알림 칸에 넣고 다룬 키, 받지 않으면 예전 길(코어는 pickCycle false 그대로 Tab을 넘긴다)', () => {
    const { v, cv, d, host: el } = setup();
    const calls: string[] = [];
    /** 커서 자리 후보 수와 보인 차례(측정 도구 keyCycle 꼴 — 실제 차례·글은 tests/app/measure.test.ts 125차가 본다) */
    let n = 3;
    let i = 0;
    const host: KeyMeasureHost = {
      active: true,
      handleKey: (e) => {
        calls.push(`key ${e.key}`);
        return false;
      },
      keyHover: (x, y) => {
        i = 0;
        return `끝점: ${x},${y}`;
      },
      keyEnd: (keep) => void calls.push(`end ${keep}`),
      keyPlace: () => `찍음 ${i + 1}`,
      keyCycle: (e) => {
        calls.push(`cycle ${e.shiftKey ? 'Shift+' : ''}${e.key}`);
        if (e.key === 'Escape') {
          if (!i) return null;
          i = 0;
          e.preventDefault();
          return '첫 후보';
        }
        if (n < 2) return null;
        i = (i + (e.shiftKey ? n - 1 : 1)) % n;
        e.preventDefault();
        return `후보 ${i + 1}/${n}`;
      },
    };
    let prevented = 0;
    /** 앱 창 키 처리기가 handleKey에 넘기는 키 사건(대상 = 3D 보기) */
    const ev = (k: string, o: Record<string, unknown> = {}): KeyboardEvent =>
      ({
        key: k,
        type: 'keydown',
        target: cv,
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        defaultPrevented: false,
        preventDefault() {
          prevented++;
        },
        ...o,
      }) as unknown as KeyboardEvent;
    const kp = new KeyPick(v, el as unknown as HTMLElement, () => d, { measureTool: host });
    kp.follow('tape');
    expect(v.keyboardSnap!.pickCycle).toBe(false);
    // 커서가 꺼진 동안 Tab은 keyCycle로 가지 않는다(측정 도구 키 — 124차 마우스 Tab 길)
    expect(kp.handleKey(ev('Tab'))).toBe(false);
    expect(calls).toEqual(['key Tab']);
    // Enter로 켠 커서 자리(후보 셋): Tab·Shift+Tab을 keyCycle이 받아 그 글을 알림 칸에 — 다룬 키(앱이 전파를 막는다)
    key(cv, 'Enter');
    expect(v.keyboardCursor).toMatchObject({ x: 400, y: 300 });
    calls.length = 0;
    expect(kp.handleKey(ev('Tab'))).toBe(true);
    expect(kp.text).toBe('후보 2/3');
    expect(kp.handleKey(ev('Tab'))).toBe(true);
    expect(kp.text).toBe('후보 3/3');
    expect(kp.handleKey(ev('Tab', { shiftKey: true }))).toBe(true);
    expect(kp.text).toBe('후보 2/3');
    expect(calls).toEqual(['cycle Tab', 'cycle Tab', 'cycle Shift+Tab']);
    expect(prevented).toBe(3);
    // 코어 커서는 그 자리 그대로(코어 고르기 모드는 후보를 돌리지 않는다)
    expect(v.keyboardCursor).toMatchObject({ x: 400, y: 300 });
    // 돌리는 중 Esc: keyCycle이 돌리기만 풀고 그 글(측정 도구 지우기·커서 끄기로 가지 않는다)
    calls.length = 0;
    expect(kp.handleKey(ev('Escape'))).toBe(true);
    expect(kp.text).toBe('첫 후보');
    expect(calls).toEqual(['cycle Escape']);
    expect(v.keyboardCursor).not.toBeNull();
    // 돌리지 않을 때 Esc: keyCycle이 받지 않으면 예전 차례(측정 도구가 지울 것 → 없으면 커서 끄기)
    cv.focus();
    expect(kp.handleKey(ev('Escape'))).toBe(true);
    expect(calls).toEqual(['cycle Escape', 'cycle Escape', 'key Escape', 'end false']);
    expect(v.keyboardCursor).toBeNull();
    expect(kp.text).toBe('가상 커서를 껐습니다');
    // 후보가 하나면 받지 않고 코어도 넘긴다(초점 이동 — 키보드 덫 없음). 켤 때 키 안내는 그대로(후보 Tab은 늘 되는 키가 아니라 넣지 않는다)
    key(cv, 'Enter');
    expect(kp.text).toBe('가상 커서를 켰습니다. 끝점: 400,300. 옮기기 ←→↑↓ · 찍기 Enter · 방향 잠금 Shift·X·Y·Z·L · 끄기 Esc');
    n = 1;
    expect(kp.handleKey(ev('Tab'))).toBe(false);
    expect(v.handleKey(ev('Tab'))).toBe(false);
    expect(v.keyboardCursor).not.toBeNull();
    // 목록·메뉴 안의 Tab은 그쪽 것(keyCycle로 가지 않는다)
    n = 3;
    calls.length = 0;
    expect(kp.handleKey(ev('Tab', { target: { closest: () => ({}) } }))).toBe(false);
    expect(calls).toEqual(['key Tab']);
    // 고르기 도구로 돌아오면 Tab은 코어 pickCycle(겹친 면·모서리) 그대로
    kp.setMode('pick');
    key(cv, 'ArrowLeft');
    key(cv, 'Tab');
    expect(v.keyboardCursor!.index).toBe(1);
    expect(kp.text).toMatch(/^그룹 Near의 면 2\/3: /);
    expect(calls.filter((c) => c.startsWith('cycle'))).toEqual([]);
  });

  it('127차 줄자·각도기 방식이면 측정 도구 keyWatch에 알림 칸 쓰기를 주고(코어 커서가 켜졌을 때만 씀 — 때·견주기는 tests/app/measure.test.ts 127차), 고르기 도구·끔이면 거둔다', () => {
    const { v, cv, d, host: el } = setup();
    const w: { say: ((text: string) => void) | null; calls: number } = { say: null, calls: 0 };
    const host: KeyMeasureHost = {
      active: true,
      handleKey: () => false,
      keyHover: (x, y) => `끝점: ${x},${y}`,
      keyEnd: () => undefined,
      keyPlace: () => '',
      keyCycle: () => null,
      keyWatch: (say) => {
        w.say = say;
        w.calls++;
      },
    };
    const kp = new KeyPick(v, el as unknown as HTMLElement, () => d, { measureTool: host });
    kp.follow('tape');
    expect(w.say).toEqual(expect.any(Function));
    // 코어 커서가 꺼진 동안은 쓰지 않는다
    w.say?.('모서리에: X 1 mm, Y 0 mm, Z 0 mm');
    expect(kp.text).toBe('');
    key(cv, 'Enter');
    expect(kp.text).toBe('가상 커서를 켰습니다. 끝점: 400,300. 옮기기 ←→↑↓ · 찍기 Enter · 방향 잠금 Shift·X·Y·Z·L · 끄기 Esc');
    w.say?.('모서리에: X 1 mm, Y 0 mm, Z 0 mm');
    expect(kp.text).toBe('모서리에: X 1 mm, Y 0 mm, Z 0 mm');
    // 각도기로 바꿔도 주고, 고르기 도구·끔이면 거둔다
    kp.setMode('protractor');
    expect(w.say).toEqual(expect.any(Function));
    kp.setMode('pick');
    expect(w.say).toBeNull();
    kp.follow('protractor');
    expect(w.say).toEqual(expect.any(Function));
    kp.setMode(null);
    expect(w.say).toBeNull();
    expect(w.calls).toBe(5);
  });

  it('219차 줄자·각도기 가상 커서의 X·Y·Z·L: 코어 커서가 켜진 동안 측정 도구 keyLock이 받으면 그 글을 알림 칸에 넣고(바뀐 것이 없는 빈 글은 넣지 않음) 다룬 키, 받지 않으면 예전 길 — 커서가 꺼진 동안은 묻지 않는다', () => {
    const { v, cv, d, host: el } = setup();
    const calls: string[] = [];
    /** 측정 도구 keyLock의 답(받는 조건·글은 tests/app/measure.test.ts 219차가 실제 측정 도구로 본다) */
    let answer: string | null = '빨강 축으로 잠금';
    const host: KeyMeasureHost = {
      active: true,
      handleKey: (e) => {
        calls.push(`key ${e.key}`);
        return false;
      },
      keyHover: (x, y) => `끝점: ${x},${y}`,
      keyEnd: () => undefined,
      keyPlace: () => '',
      keyCycle: () => null,
      keyLock: (e) => {
        calls.push(`lock ${e.key}`);
        return answer;
      },
    };
    /** 앱 창 키 처리기가 handleKey에 넘기는 키 사건(대상 = 3D 보기) */
    const ev = (k: string, o: Record<string, unknown> = {}): KeyboardEvent =>
      ({ key: k, code: '', type: 'keydown', target: cv, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, defaultPrevented: false, preventDefault() {}, ...o }) as unknown as KeyboardEvent;
    const kp = new KeyPick(v, el as unknown as HTMLElement, () => d, { measureTool: host });
    kp.follow('tape');
    // 코어 커서가 꺼진 동안은 묻지 않는다(그동안 방향 잠금은 화살표 — 측정 도구 handleKey, 다루지 않으면 앱 차례)
    expect(kp.handleKey(ev('x'))).toBe(false);
    expect(calls).toEqual(['key x']);
    // 켤 때 3D 보기 키 안내에 새 키(방향 잠금 Shift·X·Y·Z·L)
    key(cv, 'Enter');
    expect(kp.text).toBe('가상 커서를 켰습니다. 끝점: 400,300. 옮기기 ←→↑↓ · 찍기 Enter · 방향 잠금 Shift·X·Y·Z·L · 끄기 Esc');
    calls.length = 0;
    expect(kp.handleKey(ev('x'))).toBe(true);
    expect(kp.text).toBe('빨강 축으로 잠금');
    // 받았지만 바뀐 것이 없으면(잠글 것이 없음·누른 채 되풀이) 빈 글 — 알림 칸은 그대로
    answer = '';
    expect(kp.handleKey(ev('l'))).toBe(true);
    expect(kp.text).toBe('빨강 축으로 잠금');
    // 받지 않으면(null — 수정 키·방향을 잡지 않는 때 등) 예전 길: 측정 도구 handleKey → 앱 차례
    answer = null;
    expect(kp.handleKey(ev('y', { ctrlKey: true }))).toBe(false);
    expect(calls).toEqual(['lock x', 'lock l', 'lock y', 'key y']);
    // 화살표는 그대로 코어 커서 옮기기(keyLock으로 묻지 않는다), 코어는 X·Y·Z·L을 받지 않는다
    expect(kp.handleKey(ev('ArrowRight'))).toBe(true);
    expect(v.keyboardCursor).toMatchObject({ x: 405, y: 300 });
    expect(kp.text).toBe('끝점: 405,300');
    expect(calls).toEqual(['lock x', 'lock l', 'lock y', 'key y']);
    for (const k of ['x', 'y', 'z', 'l']) expect(v.handleKey(ev(k)), k).toBe(false);
    // 커서를 끄면(Esc — 측정 도구가 지울 것이 없음) 다시 묻지 않는다
    cv.focus();
    expect(kp.handleKey(ev('Escape'))).toBe(true);
    expect(v.keyboardCursor).toBeNull();
    calls.length = 0;
    expect(kp.handleKey(ev('z'))).toBe(false);
    expect(calls).toEqual(['key z']);
  });

  it('220차 캔버스 aria-keyshortcuts는 초점이 3D 보기에 올 때(가상 커서 꺼짐) 받는 키만 — 줄자·각도기 방식도 고르기와 같은 값이고, 커서를 켜도 켠 동안만 받는 X·Y·Z·L·Tab을 더하지 않는다(219차 남은 일 (2) — 둠을 고정)', () => {
    const { v, cv, d, host: el } = setup();
    const host: KeyMeasureHost = { active: true, handleKey: () => false, keyHover: (x, y) => `끝점: ${x},${y}`, keyEnd: () => undefined, keyPlace: () => '', keyCycle: () => null, keyLock: () => null };
    const kp = new KeyPick(v, el as unknown as HTMLElement, () => d, { measureTool: host });
    const KEYS = 'ArrowLeft ArrowRight ArrowUp ArrowDown Enter';
    // 공백으로 가른 낱낱은 KeyboardEvent.key 이름(WAI-ARIA 1.2 꼴) — 켠 동안만 받는 키는 없다
    expect(KEYS.split(' ').filter((k) => /^(?:[XYZLxyzl]|Tab)$/.test(k))).toEqual([]);
    for (const mode of ['tape', 'protractor'] as const) {
      kp.follow(mode);
      expect(v.keyboardCursor, mode).toBeNull();
      expect(cv.getAttribute('aria-keyshortcuts'), mode).toBe(KEYS);
      // 3D 보기의 Enter로 켠 동안도 같은 값(켠 동안의 키는 켤 때 알림 「방향 잠금 Shift·X·Y·Z·L」·바로 가기 안내 창이 말한다)
      cv.focus();
      key(cv, 'Enter');
      expect(v.keyboardCursor, mode).not.toBeNull();
      expect(kp.text, mode).toContain('방향 잠금 Shift·X·Y·Z·L');
      expect(cv.getAttribute('aria-keyshortcuts'), mode).toBe(KEYS);
      kp.setMode(null);
      expect(cv.getAttribute('aria-keyshortcuts'), mode).toBeNull();
    }
  });
});

describe('222차 가상 커서 알림 칸: 같은 자리 Enter(같은 후보를 거듭 고름·같은 점을 거듭 찍음)로 같은 글이 나오면 한 프레임 비웠다 다시 넣고(role=status는 같은 글로 바뀌면 다시 알리지 않음 — WCAG 4.1.3), 앱이 스스로 넣는 같은 글은 그대로', () => {
  /** 다음 프레임 목록(requestAnimationFrame — 시험이 넘긴다, 코어 그리기 프레임도 함께 돈다) */
  const frames = new Map<number, FrameRequestCallback>();
  let ids = 0;
  const flush = (): void => {
    const list = [...frames.values()];
    frames.clear();
    for (const cb of list) cb(0);
  };
  beforeEach(() => {
    frames.clear();
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => (frames.set(++ids, cb), ids));
    vi.stubGlobal('cancelAnimationFrame', (id: number) => void frames.delete(id));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('고르기 도구: 같은 후보를 Enter로 거듭 고르면 「골랐습니다: …」를 비웠다 다음 프레임에(한 프레임 안 거듭은 한 번), 사이에 다른 글이 들면 곧바로, 비운 사이 언어를 바꾸면 다시 넣지 않는다', () => {
    const { v, kp, cv, picks } = setup();
    kp.set(true);
    key(cv, 'ArrowLeft');
    expect(v.keyboardCursor!.count).toBe(3);
    key(cv, 'Enter');
    expect(picks.length).toBe(1);
    expect(kp.text).toBe('골랐습니다: 그룹 Row의 면');
    // 같은 자리 Enter 거듭: 같은 후보를 다시 고르고 같은 글 — 비운다(고치기 전에는 글이 그대로라 다시 읽히지 않았다)
    key(cv, 'Enter');
    expect(picks.length).toBe(2);
    expect(kp.text).toBe('');
    flush();
    expect(kp.text).toBe('골랐습니다: 그룹 Row의 면');
    // 한 프레임 안 거듭은 한 번(비운 채 다음 프레임에 한 번 넣는다)
    key(cv, 'Enter');
    key(cv, 'Enter');
    expect(picks.length).toBe(4);
    expect(kp.text).toBe('');
    flush();
    expect(kp.text).toBe('골랐습니다: 그룹 Row의 면');
    // 커서를 옮기면(다른 글) 곧바로, 그 뒤 Enter도 앞 글과 달라 곧바로
    key(cv, 'ArrowUp');
    expect(kp.text).not.toBe('');
    expect(kp.text).not.toMatch(/^골랐습니다/);
    key(cv, 'Enter');
    expect(kp.text).toMatch(/^골랐습니다: /);
    // 거듭 Enter로 비운 사이 언어를 바꾸면(relocalize — 앱이 비움, 216차) 앞 언어 글을 다시 넣지 않는다
    key(cv, 'Enter');
    expect(kp.text).toBe('');
    kp.relocalize();
    flush();
    expect(kp.text).toBe('');
    expect(v.keyboardCursor).not.toBeNull();
    kp.set(false);
  });

  it('줄자·각도기: 같은 자리 Enter로 측정 도구가 같은 글(「찍을 점이 없습니다」)을 돌려주면 비웠다 다음 프레임에 — 가라앉은 자리 글(keyWatch — 앱 스스로)의 같은 글은 그대로, 비운 사이 옮기면 그 글', () => {
    const { v, cv, d, host: el } = setup();
    let placed: string = KEY_MEASURE_TEXT.noPoint;
    const w: { say: ((text: string) => void) | null } = { say: null };
    /** 측정 도구 꼴(실제 찍기·글은 tests/app/measure.test.ts가 본다) — Enter는 placed를 돌려준다 */
    const host: KeyMeasureHost = {
      active: true,
      handleKey: () => false,
      keyHover: (x, y) => `끝점: ${x},${y}`,
      keyEnd: () => undefined,
      keyPlace: () => placed,
      keyCycle: () => null,
      keyWatch: (say) => {
        w.say = say;
      },
    };
    /** 앱 창 키 처리기가 handleKey에 넘기는 키 사건(대상 = 3D 보기) */
    const ev = (k: string): KeyboardEvent =>
      ({ key: k, type: 'keydown', target: cv, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, defaultPrevented: false, preventDefault() {} }) as unknown as KeyboardEvent;
    const kp = new KeyPick(v, el as unknown as HTMLElement, () => d, { measureTool: host });
    kp.follow('tape');
    key(cv, 'Enter');
    expect(kp.text).toBe('가상 커서를 켰습니다. 끝점: 400,300. 옮기기 ←→↑↓ · 찍기 Enter · 방향 잠금 Shift·X·Y·Z·L · 끄기 Esc');
    expect(kp.handleKey(ev('Enter'))).toBe(true);
    expect(kp.text).toBe('찍을 점이 없습니다');
    // 같은 자리 Enter 거듭: 같은 글 — 비웠다 다음 프레임에
    expect(kp.handleKey(ev('Enter'))).toBe(true);
    expect(kp.text).toBe('');
    flush();
    expect(kp.text).toBe('찍을 점이 없습니다');
    // 앱이 스스로 넣는 같은 글(키 밖의 변화가 가라앉은 뒤 그 자리 글 — 127차)은 그대로 둔다(비우지 않아 다시 알리지 않는다)
    w.say!('찍을 점이 없습니다');
    expect(kp.text).toBe('찍을 점이 없습니다');
    flush();
    expect(kp.text).toBe('찍을 점이 없습니다');
    // 그 뒤 Enter는 사용자 거듭 — 비운다. 비운 사이 커서를 옮기면(코어 move 알림 — 다른 글) 그 글이 남고 앞 글을 다시 넣지 않는다
    expect(kp.handleKey(ev('Enter'))).toBe(true);
    expect(kp.text).toBe('');
    expect(kp.handleKey(ev('ArrowRight'))).toBe(true);
    expect(kp.text).toBe('끝점: 405,300');
    flush();
    expect(kp.text).toBe('끝점: 405,300');
    // 다른 글을 돌려주는 Enter(시작점을 찍음)는 곧바로
    placed = '시작점을 찍었습니다. 끝점';
    expect(kp.handleKey(ev('Enter'))).toBe(true);
    expect(kp.text).toBe('시작점을 찍었습니다. 끝점');
    kp.setMode(null);
  });
});

describe('223차 가상 커서 알림 칸: 3D 보기 끝에 닿아 옮겨지지 않은 화살표·후보 하나인 자리 Tab을 거듭해 같은 글이 나와도 한 프레임 비웠다 다시 넣고(사용자 거듭 — 222차 sayLive again), 옮겨진 화살표는 글이 같아도 그대로', () => {
  /** 다음 프레임 목록(requestAnimationFrame — 시험이 넘긴다, 222차 꼴) */
  const frames = new Map<number, FrameRequestCallback>();
  let ids = 0;
  const flush = (): void => {
    const list = [...frames.values()];
    frames.clear();
    for (const cb of list) cb(0);
  };
  beforeEach(() => {
    frames.clear();
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => (frames.set(++ids, cb), ids));
    vi.stubGlobal('cancelAnimationFrame', (id: number) => void frames.delete(id));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('고르기 도구: 위 끝에 닿은 채 ↑를 거듭하면(코어는 자리를 끝에 맞추고 같은 자리로 move를 알린다) 같은 글을 비웠다 다음 프레임에(한 프레임 안 거듭은 한 번), 옮겨진 ↓는 곧바로', () => {
    const { v, kp, cv } = setup();
    kp.set(true);
    key(cv, 'ArrowLeft');
    expect([v.keyboardCursor!.x, v.keyboardCursor!.y]).toEqual([400, 300]);
    // Shift+↑(50화소)로 위 끝까지 — 끝에 닿는 그 누름은 자리가 바뀌어 곧바로 글
    for (let i = 0; i < 20 && v.keyboardCursor!.y > 0; i++) key(cv, 'ArrowUp', true);
    expect(v.keyboardCursor!.y).toBe(0);
    const top = kp.text;
    expect(top).not.toBe('');
    // 끝에 닿은 채 ↑ 거듭: 커서가 그대로라 같은 글 — 비운다(고치기 전에는 글이 그대로라 다시 읽히지 않았다)
    key(cv, 'ArrowUp');
    expect(v.keyboardCursor!.y).toBe(0);
    expect(kp.text).toBe('');
    flush();
    expect(kp.text).toBe(top);
    // 한 프레임 안 거듭은 한 번(비운 채 다음 프레임에 한 번 넣는다)
    key(cv, 'ArrowUp', true);
    key(cv, 'ArrowUp');
    expect(kp.text).toBe('');
    flush();
    expect(kp.text).toBe(top);
    // 옮겨진 화살표(다른 자리)는 비우지 않는다 — 글이 같아도 그대로(사용자 거듭이 아님)
    key(cv, 'ArrowDown');
    expect(v.keyboardCursor!.y).toBe(5);
    expect(kp.text).not.toBe('');
    kp.set(false);
  });

  it('고르기 도구: 후보 하나인 자리에서 Tab·Shift+Tab을 거듭하면(코어 cycle — 「… (후보 하나)」) 같은 글을 비웠다 다음 프레임에, 비운 사이 옮기면 그 글', () => {
    const { v, kp, cv } = setup();
    kp.set(true);
    key(cv, 'ArrowLeft');
    expect(v.keyboardCursor!.count).toBe(3);
    // 후보 하나인 자리(모든 후보를 한 묶음으로 — 63차 시험 꼴, 앱 알림·글 함수는 그대로)
    const ks = v.keyboardSnap!;
    v.setKeyboardSnap({ ...ks, pickCycle: { ...(ks.pickCycle as object), group: () => 'one' } });
    key(cv, 'Tab');
    expect(v.keyboardCursor!.count).toBe(1);
    const only = kp.text;
    expect(only).toMatch(/^그룹 Row의 면: .+ \(후보 하나\)$/);
    // 같은 자리 Tab 거듭: 같은 글 — 비웠다 다음 프레임에
    key(cv, 'Tab');
    expect(kp.text).toBe('');
    flush();
    expect(kp.text).toBe(only);
    key(cv, 'Tab', true);
    expect(kp.text).toBe('');
    flush();
    expect(kp.text).toBe(only);
    // 비운 사이 커서를 옮기면(다른 글) 그 글이 남고 앞 글을 다시 넣지 않는다
    key(cv, 'Tab');
    expect(kp.text).toBe('');
    key(cv, 'ArrowUp');
    const moved = kp.text;
    expect(moved).not.toBe('');
    expect(moved).not.toBe(only);
    flush();
    expect(kp.text).toBe(moved);
    kp.set(false);
  });

  it('줄자·각도기: 오른 끝에 닿은 채 →를 거듭해 측정 도구가 같은 자리 글을 돌려주면 비웠다 다음 프레임에 — 가라앉은 자리 글(keyWatch — 앱 스스로)의 같은 글은 그대로, 비운 사이 옮기면 그 글', () => {
    const { v, cv, d, host: el } = setup();
    const w: { say: ((text: string) => void) | null } = { say: null };
    /** 측정 도구 꼴(실제 추정·글은 tests/app/measure.test.ts가 본다) — 자리 글은 커서 자리 */
    const host: KeyMeasureHost = {
      active: true,
      handleKey: () => false,
      keyHover: (x, y) => `끝점: ${x},${y}`,
      keyEnd: () => undefined,
      keyPlace: () => KEY_MEASURE_TEXT.noPoint,
      keyCycle: () => null,
      keyWatch: (say) => {
        w.say = say;
      },
    };
    /** 앱 창 키 처리기가 handleKey에 넘기는 키 사건(대상 = 3D 보기) */
    const ev = (k: string, shiftKey = false): KeyboardEvent =>
      ({ key: k, type: 'keydown', target: cv, shiftKey, ctrlKey: false, metaKey: false, altKey: false, defaultPrevented: false, preventDefault() {} }) as unknown as KeyboardEvent;
    const kp = new KeyPick(v, el as unknown as HTMLElement, () => d, { measureTool: host });
    kp.follow('tape');
    key(cv, 'Enter');
    expect(kp.text).toMatch(/^가상 커서를 켰습니다\. 끝점: 400,300\. /);
    // Shift+→(50화소)로 오른 끝까지 — 끝에 닿는 그 누름은 자리가 바뀌어 곧바로 글
    for (let i = 0; i < 20 && v.keyboardCursor!.x < 800; i++) expect(kp.handleKey(ev('ArrowRight', true))).toBe(true);
    expect(kp.text).toBe('끝점: 800,300');
    // 끝에 닿은 채 → 거듭: 같은 자리·같은 글 — 비웠다 다음 프레임에
    expect(kp.handleKey(ev('ArrowRight'))).toBe(true);
    expect(v.keyboardCursor!.x).toBe(800);
    expect(kp.text).toBe('');
    flush();
    expect(kp.text).toBe('끝점: 800,300');
    // 앱이 스스로 넣는 같은 글(키 밖의 변화가 가라앉은 뒤 그 자리 글 — 127차)은 그대로 둔다
    w.say!('끝점: 800,300');
    expect(kp.text).toBe('끝점: 800,300');
    flush();
    expect(kp.text).toBe('끝점: 800,300');
    // 끝에서 거듭해 비운 사이 커서를 옮기면(다른 자리 — 다른 글) 그 글이 남고 앞 글을 다시 넣지 않는다
    expect(kp.handleKey(ev('ArrowRight'))).toBe(true);
    expect(kp.text).toBe('');
    expect(kp.handleKey(ev('ArrowLeft'))).toBe(true);
    expect(kp.text).toBe('끝점: 795,300');
    flush();
    expect(kp.text).toBe('끝점: 795,300');
    kp.setMode(null);
  });
});

describe('224차 가상 커서 알림 칸: 도구를 바꿔 커서를 알림 없이 끈 뒤(setKeyboardSnap(false)) 같은 자리로 다시 켜 같은 켜기 글이 나와도 한 프레임 비웠다 다시 넣고(사용자 거듭 — 코어 start는 키로만 켠다), 칸을 비웠거나 끈 글이 든 뒤의 켜기는 곧바로', () => {
  /** 다음 프레임 목록(requestAnimationFrame — 시험이 넘긴다, 222차 꼴) */
  const frames = new Map<number, FrameRequestCallback>();
  let ids = 0;
  const flush = (): void => {
    const list = [...frames.values()];
    frames.clear();
    for (const cb of list) cb(0);
  };
  beforeEach(() => {
    frames.clear();
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => (frames.set(++ids, cb), ids));
    vi.stubGlobal('cancelAnimationFrame', (id: number) => void frames.delete(id));
  });
  afterEach(() => vi.unstubAllGlobals());
  /** 측정 도구 꼴(실제 추정·글은 tests/app/measure.test.ts가 본다) — 자리 글은 커서 자리라 줄자·각도기가 같은 자리면 같은 글 */
  const measureHost = (): KeyMeasureHost => ({
    active: true,
    handleKey: () => false,
    keyHover: (x, y) => `끝점: ${x},${y}`,
    keyEnd: () => undefined,
    keyPlace: () => KEY_MEASURE_TEXT.noPoint,
    keyCycle: () => null,
  });

  it('고르기 도구: 줄자로 바꿔 켜진 커서를 알림 없이 끈 뒤 돌아와 화살표로 다시 켜면(코어는 늘 가운데에서 켠다 — 같은 켜기 글) 비웠다 다음 프레임에, Esc로 끈 뒤(끈 글)의 켜기는 곧바로', () => {
    const { v, cv, d, host: el } = setup();
    const kp = new KeyPick(v, el as unknown as HTMLElement, () => d, { measureTool: measureHost() });
    kp.follow(null);
    key(cv, 'ArrowLeft');
    const on = kp.text;
    expect(on).toMatch(/^가상 커서를 켰습니다\. 그룹 Row의 면 1\/3: /);
    // 줄자로 바꾸면 켜진 커서는 알리지 않고 끈다 — 알림 칸에는 켜기 글이 남는다(고르기 도구로 돌아와도 그대로)
    kp.follow('tape');
    expect(v.keyboardCursor).toBeNull();
    kp.follow(null);
    expect(kp.enabled).toBe(true);
    expect(kp.text).toBe(on);
    // 같은 자리로 다시 켬: 같은 글 — 비웠다 다음 프레임에(고치기 전에는 글이 그대로라 다시 읽히지 않았다)
    key(cv, 'ArrowLeft');
    expect([v.keyboardCursor!.x, v.keyboardCursor!.y]).toEqual([400, 300]);
    expect(kp.text).toBe('');
    flush();
    expect(kp.text).toBe(on);
    // Esc로 끄면(코어가 알림 — 끈 글) 다음 켜기는 앞 글과 달라 곧바로
    key(cv, 'Escape');
    expect(kp.text).toBe('가상 커서를 껐습니다');
    key(cv, 'ArrowLeft');
    expect(kp.text).toBe(on);
    kp.setMode(null);
  });

  it('줄자·각도기: 각도기로 바꿔 알림 없이 끈 뒤 Enter로 켜 측정 도구가 같은 켜기 글을 돌려주면 비웠다 다음 프레임에(한 프레임 안 거듭은 한 번) — 끔(setMode(null) — 칸을 비움)을 거친 켜기는 곧바로', () => {
    const { v, cv, d, host: el } = setup();
    const kp = new KeyPick(v, el as unknown as HTMLElement, () => d, { measureTool: measureHost() });
    kp.follow('tape');
    key(cv, 'Enter');
    const on = kp.text;
    expect(on).toBe('가상 커서를 켰습니다. 끝점: 400,300. 옮기기 ←→↑↓ · 찍기 Enter · 방향 잠금 Shift·X·Y·Z·L · 끄기 Esc');
    // 각도기로 바꾸면 알리지 않고 끈다(칸에 켜기 글이 남는다) — 각도기의 켜기 글도 같은 자리면 같은 글(키 안내는 두 도구 같음)
    kp.follow('protractor');
    expect(v.keyboardCursor).toBeNull();
    expect(kp.text).toBe(on);
    key(cv, 'Enter');
    expect(v.keyboardCursor).not.toBeNull();
    expect(kp.text).toBe('');
    flush();
    expect(kp.text).toBe(on);
    // 줄자로 되돌아와 켜도 같은 꼴, 한 프레임 안에 바꿔 거듭 켜면 한 번(비운 채 다음 프레임에 한 번 넣는다)
    kp.follow('tape');
    key(cv, 'Enter');
    expect(kp.text).toBe('');
    kp.follow('protractor');
    key(cv, 'Enter');
    expect(kp.text).toBe('');
    flush();
    expect(kp.text).toBe(on);
    // 끔을 거치면 칸을 비우므로(apply) 다음 켜기는 곧바로
    kp.setMode(null);
    expect(kp.text).toBe('');
    kp.follow('tape');
    key(cv, 'Enter');
    expect(kp.text).toBe(on);
    kp.setMode(null);
  });
});
