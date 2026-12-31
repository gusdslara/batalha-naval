import type { Plugin } from 'vite';

/**
 * Gera /sw.js no build, com a lista de arquivos daquela versão: o app abre sem internet e pode ser instalado.
 * Página: rede primeiro, com a cópia guardada como reserva quando ela falha ou demora. Arquivos do build: cópia primeiro.
 * Nunca passa pelo cache: API, WebSocket, downloads parciais e a checagem de versão (_glv).
 */
export function offline(options: { name: string; bypass: RegExp; precache?: RegExp; extra?: string[]; importScript?: string; /** Baixa os arquivos só quando a página manda { type: 'FILL' }: antes disso, a rede é de quem está abrindo o app. */ background?: boolean }): Plugin {
  const precache = options.precache ?? /\.(js|css|woff2|wasm|svg|png|webp)$/;
  return {
    name: 'offline-sw',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = [...Object.keys(bundle).filter((f) => precache.test(f)), ...(options.extra ?? [])].sort();
      // Os nomes já levam o hash do conteúdo: basta resumir a lista
      let hash = 2166136261;
      for (const c of files.join('|')) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619) >>> 0;
      const source = worker
        .replace('__CACHE__', () => JSON.stringify(`${options.name}-${hash.toString(36)}`))
        .replace('__PREFIX__', () => JSON.stringify(`${options.name}-`))
        .replace('__FILES__', () => JSON.stringify(files))
        .replace('__BACKGROUND__', () => String(options.background ?? false))
        .replace('__BYPASS__', () => String(options.bypass))
        .replace('__IMPORT__', () => (options.importScript ? `// O MSW se remove quando a última aba fecha, e o app não abriria sem internet na próxima vez\nself.registration.unregister = async () => false;\nimportScripts(${JSON.stringify(options.importScript)});` : ''));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    }
  };
}

const worker = `const CACHE = __CACHE__;
const PREFIX = __PREFIX__;
const FILES = __FILES__;
const BYPASS = __BYPASS__;
const BACKGROUND = __BACKGROUND__;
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
__IMPORT__
`;
