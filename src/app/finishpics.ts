/**
 * 616차: 파일에 없는 재질(finishstore.ts)에 넣은 그림을 이 브라우저의 IndexedDB에 둔다. localStorage에 두기에는 크다. 그림은 이 기기 밖으로 나가지 않는다. 화면은 finishview.ts, 부품에 입히는 것은 finishstand.ts다.
 *
 * - 그림은 긴 쪽 1,024화소까지 줄인 것이다(사진 그대로는 3D 보기에도 저장 공간에도 크다). 크기는 그림 한 장이 실제로 덮는 mm다
 * - 결: 그림의 세로를 따라간다. 가로로 찍은 그림이면 사람이 고친다(side). 부품에서는 재단할 때의 결과 같은 쪽(긴 쪽, 「짧은 쪽이 결」로 고른 부품은 짧은 쪽)에 맞춘다
 * - 저장이 막히면 이 창에서만 쓴다. 읽은 값은 하나씩 확인한다
 */
const [DB, STORE] = ['opencad-skp-finishes', 'pics'];
export interface Pic {
  /** data: 주소(PNG · JPEG) */
  src: string;
  /** 그림 한 장이 덮는 폭과 높이(mm) */
  w: number;
  h: number;
  /** 결이 그림의 가로다 */
  side?: true;
}
/** 그림의 긴 쪽의 화소와, 처음 넣을 때의 폭(mm) */
export const [PIXELS, FIRST] = [1024, 600];
let session = new Map<string, Pic>();
/** 처음으로(시험) */
export const resetPics = (): void => void (session = new Map());

async function run<T>(mode: IDBTransactionMode, go: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((ok, no) => {
    let r: IDBOpenDBRequest;
    try {
      r = indexedDB.open(DB, 1);
    } catch (e) {
      return no(e as Error);
    }
    r.onupgradeneeded = () => { r.result.createObjectStore(STORE); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error ?? new Error('저장소를 열지 못함'));
    r.onblocked = () => no(new Error('저장소가 막힘'));
  });
  try {
    return await new Promise<T>((ok, no) => {
      const t = db.transaction(STORE, mode);
      const r = go(t.objectStore(STORE));
      t.oncomplete = () => ok(r.result);
      t.onerror = t.onabort = () => no(t.error ?? new Error('저장하지 못함'));
    });
  } finally {
    db.close();
  }
}
const size = (v: unknown): v is number => typeof v === 'number' && v > 0 && v < 1e6;
function readPic(v: unknown): Pic | null {
  const { src, w, h, side } = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>;
  return typeof src === 'string' && /^data:image\/(?:png|jpeg);base64,/.test(src) && size(w) && size(h) ? { src, w, h, ...(side === true ? { side } : {}) } : null;
}
/** 재질의 이름마다의 그림 */
export async function loadPics(names: readonly string[]): Promise<Map<string, Pic>> {
  const out = new Map(session);
  for (const name of names) {
    if (out.has(name)) continue;
    try {
      const got = readPic(await run<unknown>('readonly', (s) => s.get(name) as IDBRequest<unknown>));
      if (got) out.set(name, got);
    } catch {
      break;
    }
  }
  return out;
}
/** 적는다(null이면 지운다). 두지 못했으면 false: 이 창에서만 쓴다 */
export async function savePic(name: string, pic: Pic | null): Promise<boolean> {
  if (pic) session.set(name, pic);
  else session.delete(name);
  try {
    await (pic ? run('readwrite', (s) => s.put(pic, name)) : run('readwrite', (s) => s.delete(name)));
    session.delete(name);
    return true;
  } catch {
    return !pic;
  }
}
/** 그림의 바이트 */
export const bytesOf = ({ src }: Pic): { data: Uint8Array; mime: string } => ({ mime: src.slice(5, src.indexOf(';')), data: Uint8Array.from(atob(src.slice(src.indexOf(',') + 1)), (c) => c.charCodeAt(0)) });

/** 고른 파일을 줄여 담고, 평균 색도 준다(3D 보기가 없는 데의 색). 읽지 못하면 던진다 */
export async function takePic(file: Blob): Promise<{ pic: Pic; color: string }> {
  const url = URL.createObjectURL(file);
  try {
    const img = document.createElement('img');
    img.src = url;
    await img.decode();
    const k = Math.min(1, PIXELS / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    [c.width, c.height] = [img.naturalWidth, img.naturalHeight].map((v) => Math.max(1, Math.round(k * v))) as [number, number];
    const g = c.getContext('2d')!;
    // 비치는 데가 있는 그림은 흰 바탕에
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    const src = c.toDataURL('image/jpeg', 0.86);
    const one = document.createElement('canvas');
    one.width = one.height = 1;
    const o = one.getContext('2d')!;
    o.imageSmoothingQuality = 'high';
    o.drawImage(c, 0, 0, 1, 1);
    const [r = 0, gr = 0, b = 0] = o.getImageData(0, 0, 1, 1).data;
    return { pic: { src, w: FIRST, h: Math.round((FIRST * c.height) / c.width) }, color: `#${[r, gr, b].map((v) => v.toString(16).padStart(2, '0')).join('')}` };
  } finally {
    URL.revokeObjectURL(url);
  }
}
