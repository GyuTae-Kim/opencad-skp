/*
 * OpenCAD SketchUp 뷰어 서비스 워커(빌드가 tools/sw-plugin.mjs로 dist/sw.js를 만든다 — VERSION·ASSETS는 빌드 때 채운다).
 *
 * - 오프라인: 설치할 때 앱 파일(쪽·스크립트·스타일·아이콘·앱 정보)을 이 판의 캐시에 담는다.
 *   쪽(HTML)은 네트워크 먼저(새 배포가 곧바로 보이고 막히지 않게 — 안 되면 캐시, 담는 것은 미리 담을 목록의 쪽만),
 *   캐시 먼저는 미리 담을 목록과 빌드 결과(assets/)뿐이다. 그 밖(?open=으로 받는 같은 출처 모형 파일 등)과 앱 범위 밖 주소는
 *   손대지 않고 네트워크로 보낸다(바뀐 파일이 옛것으로 열리거나 연 모형이 캐시에 쌓이지 않게).
 * - 새 판: 새 워커는 설치만 하고 기다린다. 앱이 "새 버전" 알림에서 새로 고침을 고르면 SKIP_WAITING을 보내 바꾼다(처음 설치는 바로).
 * - 공유 받기(Android share_target): POST …/share-target의 파일을 이 브라우저의 최근 문서 IndexedDB(opencad-skp)에 넣고
 *   그 언어 쪽 ?shared=<id>로 보낸다(파일은 서버로 가지 않는다). 60 MB보다 크면 최근 목록에 넣지 않고 한 번 쓸 자리(shared:…)에 둔다.
 *   526차: 한 번에 여럿을 공유하면 첫 파일만 넣고 받은 수를 &files=<n>으로 함께 보낸다(앱이 연 뒤 설치 앱 파일 열기·끌어 놓기와 같은 알림 — 전에는 말없이 첫 파일만).
 */
const VERSION = "7d62f2cf83227f80";
const ASSETS = ["./","apple-touch-icon.png","assets/annotations-CcdsSBjh.js","assets/apartmarks-CJa1Po2s.js","assets/apartview-DyKNTBRz.js","assets/attrview-Dvt877WW.js","assets/backdrop-BATv23F-.js","assets/billboard-CU9kd31K.js","assets/camera-DzYdg9Xp.js","assets/checkjob-Dp0vaBw-.js","assets/checkview-xDJ6HEam.js","assets/clash-DEMHFwzz.js","assets/client-CTJr1vdu.js","assets/compare-CO_yNJ-3.js","assets/compareview-v7hWH7r8.js","assets/costkey-B6l3VbaG.js","assets/costs-lHpMD0Xx.js","assets/coststore-BdDDlAgB.js","assets/costview-RFc3MCX_.js","assets/cut-C-Q4SRBO.js","assets/de-BwpsSoyW.js","assets/dimmarks-Doql3Sg2.js","assets/doc-CBuFc0at.js","assets/dom-DBDAoHkN.js","assets/dxf-CO_nHqgj.js","assets/dxf-ihUOHqWG.js","assets/en-BTQCpwJ5.js","assets/exporter-DN9osbjV.js","assets/exportimage-CK_42V_L.js","assets/exportmesh-BTkutgrQ.js","assets/fill-xrJORxgW.js","assets/finish-BgnT3La3.js","assets/finishjob-CF3ZojXj.js","assets/finishview-CB-8YAnL.js","assets/fit-B_OzsNOI.js","assets/fitstore-CKsv9Tli.js","assets/fitview-GUtSc6wN.js","assets/flash-nqqhQ9_i.js","assets/furnview-drzXIGib.js","assets/glbjob-Dncz6Cjt.js","assets/goodsview-C6YEralt.js","assets/grid-CNvJZKeg.js","assets/grid-DQqvMATn.js","assets/guidestore-BGE_FPj5.js","assets/hide-BKhiLL6i.js","assets/holesets-CS8zR45Z.js","assets/index-CV_Vpqnw.css","assets/index-PJsPk3Nk.js","assets/index-kvuqh4vx.js","assets/inflate.worker-DxC6L_fB.js","assets/infotab-K-3hhtwo.js","assets/installlay-BE0-C2BW.js","assets/installview-B0c2jsGA.js","assets/ja-DfiYf1wW.js","assets/keep-BqibiEP0.js","assets/keypick-C1R2WVaF.js","assets/keys-rwA5dCfn.js","assets/keysnap-BqFNK6ld.js","assets/loads-CsQ7wRG5.js","assets/loadview-CruZtP41.js","assets/loadworld-fcgnNek7.js","assets/make-C5ym1ULw.js","assets/matchview-CSzXd4HC.js","assets/math-CoBEZneH.js","assets/measure-JqOAF9mx.js","assets/measurelabel-BucPvH81.js","assets/mergegl-DSU-p2Wh.js","assets/money-DsjsFaU2.js","assets/orderview-Y0ez0W_-.js","assets/outlinejob-xQLC5XdE.js","assets/overlay-DoWhSyVf.js","assets/packlay-CdHTJiCm.js","assets/packview-D5S6pksw.js","assets/pages-xRAWqACF.js","assets/parse.worker-B_fJ2n8f.js","assets/partscsv-SNKzOqA8.js","assets/picklist-CQlOsq64.js","assets/pickpreview-DrVSIY6X.js","assets/platesjob-C-WcJDpX.js","assets/platesview-dJ_wisRB.js","assets/pointer-nQF6Yz_w.js","assets/pool-C4CmY-vy.js","assets/poolstore-DN-4THdh.js","assets/poolview-DvNs8Gfw.js","assets/print.worker-CC0IAS2f.js","assets/proposalview-CMf5PTZt.js","assets/quotestore-DGMnaPES.js","assets/quoteview-Ca2SM3RM.js","assets/recolor.worker-qneBp3fZ.js","assets/release-DVI3hoig.js","assets/remesh-OpqFDzKC.js","assets/resize-Dg7ktVc7.js","assets/resizeview-NGI0-Ya_.js","assets/rules-DkNPU5ca.js","assets/sample-llJWrK0j.js","assets/scenecam-Cu318-32.js","assets/sections-B8TX3ZNF.js","assets/setjob-MJv0V1lV.js","assets/setstore-WbA0VaDM.js","assets/setsview-Bo3YO_M1.js","assets/sha256-Da9qdCBs.js","assets/sharehtml--f9oeVao.js","assets/sheetlay-BT6r6yD4.js","assets/sheetscene-ZAo1yuI-.js","assets/sheetsview-C447NVmr.js","assets/shopview-Cn7cHcfe.js","assets/shortcuts-sUGqzcNC.js","assets/sizelay-DDzTw0E6.js","assets/sizeview-2a6u--K3.js","assets/skp-stl-converter-CPcFU-GN.css","assets/skp-stl-converter-gTNLodtM.js","assets/skpwrite-DHvSYIgn.js","assets/slides-DRQ8DnBO.js","assets/steplay-CmsiW6cf.js","assets/stepview-DteTAj5o.js","assets/stock-CYoo1BGd.js","assets/stockneeds-NFPdaQK2.js","assets/stockview-DRpcCf5O.js","assets/sun-DZeJpCSj.js","assets/tableread-CUVj-37K.js","assets/texture-CDx7WlCe.js","assets/unmake-CXV3MAa_.js","assets/versus-COu6rc03.js","assets/view-BBkteDkA.js","assets/viewcube-DViiEz4Z.js","assets/wechat-wYAD_Im2.js","assets/xlsx-eE8lMoH9.js","assets/zh-CN-G8huO0GF.js","assets/zip-CXeujpp0.js","assets/zip-CfIHbBHD.js","de/","de/manifest.webmanifest","en/","en/manifest.webmanifest","favicon.svg","guide-sample-scenes-720.webp","icon-192.png","icon-512.png","icon-maskable-512.png","ja/","ja/manifest.webmanifest","manifest.webmanifest","skp-stl-converter/","skp-stl-converter/de/","skp-stl-converter/en/","skp-stl-converter/ja/","skp-stl-converter/zh-CN/","zh-CN/","zh-CN/manifest.webmanifest"];
const PREFIX = 'opencad-skp-';
const CACHE = PREFIX + VERSION;
const SCOPE = self.registration.scope;
/** 캐시 먼저·쪽 담기를 하는 경로(미리 담을 목록) */
const PRECACHE_PATHS = new Set(ASSETS.map((a) => new URL(a, SCOPE).pathname));
const DB = 'opencad-skp';
const STORE = 'recent';
const DATA = 'recent-data';
const RECENT_MAX = 8;
const RECENT_MAX_BYTES = 60 * 1024 * 1024;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(ASSETS.map((a) => new Request(a, { cache: 'reload' })));
      // 처음 설치(앞 판이 없음)면 바로 쓴다 — 새 판은 앱의 "새 버전" 알림을 기다린다
      if (!self.registration.active) await self.skipWaiting();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // 앱 범위 밖(같은 출처의 다른 앱·파일 — GitHub Pages 프로젝트 사이트는 출처 하나를 함께 쓴다)은 손대지 않는다
  if (!url.href.startsWith(SCOPE)) return;
  if (req.method === 'POST' && url.pathname.endsWith('/share-target')) {
    event.respondWith(receiveShare(req));
    return;
  }
  if (req.method !== 'GET') return;
  if (req.mode === 'navigate') {
    event.respondWith(page(req));
    return;
  }
  // 캐시 먼저는 미리 담을 목록(아이콘·앱 정보 등)과 내용 해시 이름의 빌드 결과(assets/)만.
  // 그 밖(?open=으로 받는 모형 파일 등)은 가로채지 않는다 — 브라우저가 네트워크로 받고, 캐시에 담지 않는다
  const rel = url.pathname.slice(new URL(SCOPE).pathname.length);
  if (!PRECACHE_PATHS.has(url.pathname) && !rel.startsWith('assets/')) return;
  event.respondWith(asset(req, url));
});

/** 쪽: 네트워크 먼저(미리 담을 목록의 쪽이면 받은 것으로 캐시를 새로), 안 되면 같은 경로(주소 인자 무시)의 캐시, 그것도 없으면 앱 첫 쪽 */
async function page(req) {
  const url = new URL(req.url);
  const key = url.origin + url.pathname;
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req);
    // 292차: 캐시에 못 넣어도(저장 공간 부족 등) 받은 쪽을 낸다 — 전에는 넣기 거절이 아래 catch로 가 받은 새 쪽 대신 옛 캐시를, 캐시도 없으면 오류(빈 화면)를 냈다
    // 303차: 이 판의 쪽만 넣는다(ownPage) — 새 배포 뒤 옛 워커가 맡은 탭이 받은 새 판 쪽을 옛 캐시에 넣으면, 오프라인에서 옛 캐시가 새 쪽을 내고
    // 그 쪽의 나눠 받는 조각은 옛 캐시에 없어 옛 판이 온전히 열리지 않았다(같은 판 쪽은 넣어 CDN 묵은 쪽으로 담긴 캐시를 고치는 길은 그대로)
    if (res.ok && PRECACHE_PATHS.has(url.pathname) && (await ownPage(res.clone()))) await cache.put(key, res.clone()).catch(() => {});
    return res;
  } catch (e) {
    const hit = (await cache.match(key)) || (await cache.match(key + 'index.html')) || (await cache.match(new URL('./', self.registration.scope).href));
    if (hit) return hit;
    throw e;
  }
}

/**
 * 303차: 받은 쪽이 이 판의 것인지 — 쪽 글이 부르는 빌드 결과 스크립트·스타일(assets/…js·css — 뿌리 쪽은 ./assets/, 언어 쪽은 <base href="../">로 같은 앱 뿌리의 assets/)이
 * 모두 이 판의 미리 담을 목록에 있다(내용 해시 이름이라 다른 판의 쪽이면 없다). 부르는 것이 없으면 그대로 넣고, 글을 못 읽으면 넣지 않는다
 */
async function ownPage(res) {
  try {
    const refs = (await res.text()).match(/assets\/[\w./-]+?\.(?:js|css)\b/g) || [];
    return refs.every((a) => PRECACHE_PATHS.has(new URL(a, SCOPE).pathname));
  } catch {
    return false;
  }
}

/** 미리 담을 목록·빌드 결과: 캐시 먼저, 없으면 네트워크(이 판의 캐시에 더한다). 앱 정보(.webmanifest)는 주소 인자를 무시하고 찾는다 */
async function asset(req, url) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req, { ignoreSearch: url.pathname.endsWith('.webmanifest') });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && res.type === 'basic') cache.put(req, res.clone()).catch(() => {});
  return res;
}

function openDb() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, { keyPath: 'id' });
      if (!d.objectStoreNames.contains(DATA)) d.createObjectStore(DATA);
    };
    r.onsuccess = () => {
      const d = r.result;
      // 288차: 다른 탭이 판을 올리려 하면 닫아 막지 않는다(앱 recent.ts와 같은 꼴 — 전에는 듣지 않아 서비스 워커가 쉬어 끝날 때까지 그 탭이 막혔다).
      // 막힘(onblocked)은 이 연결이 판 1만 열어 생길 길이 없고, 생겨도 다른 탭이 닫으면 풀려 이어 열리므로 실패로 바꾸지 않는다
      d.onversionchange = () => d.close();
      resolve(d);
    };
    r.onerror = () => reject(r.error);
  });
}

function done(t) {
  return new Promise((resolve, reject) => {
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

/** 공유 받은 파일 → 최근 문서(새것부터 8개까지) 또는 한 번 쓸 자리 → 그 언어 쪽으로 */
async function receiveShare(req) {
  const back = new URL('./', req.url);
  let n = 0;
  const go = (q) => Response.redirect(`${back.href}?shared=${encodeURIComponent(q)}${n > 1 ? `&files=${n}` : ''}`, 303);
  let db = null;
  try {
    const form = await req.formData();
    const files = form.getAll('file').filter((f) => f && typeof f === 'object' && typeof f.arrayBuffer === 'function');
    const file = files[0];
    if (!file) return go(':none');
    n = files.length;
    const data = await file.arrayBuffer();
    const name = (file.name || 'shared.skp').replace(/^.*[\\/]/, '');
    db = await openDb();
    if (data.byteLength > RECENT_MAX_BYTES) {
      const key = `shared:${Date.now()}:${name}`;
      const t = db.transaction(DATA, 'readwrite');
      t.objectStore(DATA).put(data, key);
      await done(t);
      return go(key);
    }
    const id = `${name}:${data.byteLength}`;
    const t = db.transaction([STORE, DATA], 'readwrite');
    t.objectStore(STORE).put({ id, name, size: data.byteLength, time: Date.now() });
    t.objectStore(DATA).put(data, id);
    await done(t);
    // 개수 한도: 오래된 것부터 지운다
    const all = await new Promise((resolve, reject) => {
      const r = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
      r.onsuccess = () => resolve(r.result || []);
      r.onerror = () => reject(r.error);
    });
    const extra = all.sort((a, b) => b.time - a.time).slice(RECENT_MAX);
    if (extra.length) {
      const d = db.transaction([STORE, DATA], 'readwrite');
      for (const e of extra) {
        d.objectStore(STORE).delete(e.id);
        d.objectStore(DATA).delete(e.id);
      }
      await done(d);
    }
    return go(id);
  } catch (e) {
    return go(':error');
  } finally {
    // 288차: 공유 하나를 다 넣으면 닫는다(전에는 공유마다 연결을 새로 열고 닫지 않아 서비스 워커가 쉬어 끝날 때까지 쌓였다)
    db?.close();
  }
}
