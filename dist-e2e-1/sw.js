const CACHE = "batalha-naval-1jucowr";
const PREFIX = "batalha-naval-";
const FILES = ["assets/Battle-B40n1KYf.css","assets/Battle-CwRJPobX.js","assets/Modal-C2pvUKw_.css","assets/Modal-Cdt2pZv8.js","assets/NetworkLab-DF0pUaeM.js","assets/NetworkLab-L_hiVtlf.css","assets/browser-BpDv3g1j.js","assets/button-wqTVEj9W.webp","assets/cannon_broadside-DHz2veVv.wav","assets/cannon_fire_1-BxCtBQ6Y.wav","assets/cannon_fire_2-DRDipQ6z.wav","assets/cannon_fire_3-Cs4z8ae4.wav","assets/cannonball_water_hit_1-BpLSwv5t.wav","assets/cannonball_water_hit_2-C3l6DSXM.wav","assets/clock-BZqBsfot.js","assets/data-BhOID0Wr.js","assets/fredoka-hebrew-500-normal-DdMTjgiE.woff2","assets/fredoka-hebrew-700-normal-DBqnFHCe.woff2","assets/fredoka-latin-500-normal-B0JifZgm.woff2","assets/fredoka-latin-700-normal-BOIZVyIN.woff2","assets/game_complete-7EfUevRE.wav","assets/game_over-CeFM6zb0.wav","assets/game_pause-S5EiJ5fs.wav","assets/game_resume-BpX1mHDC.wav","assets/game_start-BC7A7XjW.wav","assets/handlers-DYs-_f_B.js","assets/health_low-Bg1BOilO.wav","assets/icon_fire_left-ChqGJwyO.png","assets/icon_fire_right-BrvzlOIE.png","assets/icon_time-t2dZbWzv.png","assets/index-BxyyQjBU.js","assets/index-QOJ_PFI5.css","assets/inputDevice-CR-hz7PO.js","assets/kiln-BOaVF2DJ.wasm","assets/kiln.worker-BGz0-byp.js","assets/loadGameAssets-DLqW1iYr.js","assets/menuScene-D63uQ8bG.js","assets/msw-C1hk0jRg.js","assets/nextSea-jwZzM7MG.js","assets/ocean_ambience_loop-BCUBiOIj.wav","assets/plate-DjIrKfyc.webp","assets/reducedMotion-DdAG1o5K.js","assets/score_point--Tvk1ukt.wav","assets/ship_collision-BH8_GRBz.wav","assets/ship_explosion_1-Bwx9VfIk.wav","assets/ship_explosion_2-D9xeOBcj.wav","assets/ship_sailing_loop-fJYCg3KC.wav","assets/ship_sinking-DZWI_vG-.wav","assets/ship_wood_hit_1-o3yARAo0.wav","assets/ship_wood_hit_2-DkdamYiI.wav","assets/sign-CA2UZqkb.webp","assets/summary-CAcAHBbR.js","assets/svelte-UQGGiNN-.js","assets/tall-9MKmyMmL.webp","assets/tall-CHmXH5JX.avif","assets/three-Dc7cmcfu.js","assets/time_warning-CMVncTTc.wav","assets/title-DSk34EPZ.webp","assets/ui_back-uJvIEPBn.wav","assets/ui_click-DDd1MmLf.wav","assets/ui_close-BxSuaoYl.wav","assets/ui_hover-D_XYGLh2.wav","assets/ui_open-BmIj-EBb.wav","assets/wide-AYhT3Xq1.avif","assets/wide-DrvJzB0B.webp"];
const BYPASS = /\/api\//;
const BACKGROUND = true;
const HOME = self.registration.scope;
const SHELL = HOME + '__shell';
const known = new Set(FILES.map((f) => new URL(f, HOME).href));

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const page = await fetch(HOME, { cache: 'no-cache' });
    if (!page.ok) throw new Error('página inicial: ' + page.status);
    // Uma resposta redirecionada não pode ser devolvida a uma navegação: guarda uma cópia limpa e o destino
    if (page.redirected && page.url !== HOME) await cache.put(HOME, Response.redirect(page.url));
    await cache.put(SHELL, new Response(await page.blob(), { headers: { 'content-type': 'text/html; charset=utf-8' } }));
    if (!BACKGROUND) await cache.addAll([...known]);
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

/** Completa o que falta da versão, sem repetir o que já está guardado. */
async function fill() {
  const cache = await caches.open(CACHE);
  for (const file of known) if (!(await cache.match(file))) await cache.add(file).catch(() => undefined);
}

self.addEventListener('message', (event) => {
  const type = event.data && event.data.type;
  if (type === 'SKIP_WAITING') self.skipWaiting();
  // Recarga forçada: a página abre fora do controle do worker e pede para voltar a ele
  if (type === 'CLAIM') event.waitUntil(self.clients.claim());
  if (type === 'FILL' && BACKGROUND) event.waitUntil(fill());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || BYPASS.test(url.pathname)) return;
  if (request.headers.has('range') || url.searchParams.has('_glv')) return;
  if (request.mode === 'navigate') {
    event.respondWith(navigate(request));
  }
  else if (known.has(url.origin + url.pathname)) event.respondWith(stored(request, url));
  else if (request.destination === 'image' || request.destination === 'font') event.respondWith(recent(request));
  else return;
  event.stopImmediatePropagation();
});

/** Espera pela rede antes de abrir com a cópia guardada: sem isso, rede ruim é tela em branco. */
const PATIENCE = 3000;

async function navigate(request) {
  const cache = await caches.open(CACHE);
  const stored = (await cache.match(request)) ?? (await cache.match(SHELL));
  const live = fetch(request);
  if (!stored) return live;
  const late = new Promise((resolve) => setTimeout(resolve, PATIENCE));
  const page = await Promise.race([live.catch(() => undefined), late]);
  return page ?? stored;
}

/** Imagens fora do build: rede primeiro, e a última cópia vista quando não há internet. */
async function recent(request) {
  const cache = await caches.open(CACHE);
  try {
    const fresh = await fetch(request);
    if (fresh.status === 200) await cache.put(request, fresh.clone());
    return fresh;
  } catch {
    return (await cache.match(request)) ?? Response.error();
  }
}

async function stored(request, url) {
  const cache = await caches.open(CACHE);
  return (await cache.match(url.origin + url.pathname)) ?? fetch(request);
}
// O MSW se remove quando a última aba fecha, e o app não abriria sem internet na próxima vez
self.registration.unregister = async () => false;
importScripts("./mockServiceWorker.js");
