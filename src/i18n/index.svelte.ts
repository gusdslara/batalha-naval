import { LOCALE_OPTIONS, type Locale } from './types';
import { TRANSLATIONS, type Messages } from './translations';

const STORAGE_KEY = 'batalha-naval:locale:v1';
const SUPPORTED: readonly Locale[] = ['pt', 'en', 'fr', 'es'];

function isLocale(value: string | null | undefined): value is Locale {
  return value != null && (SUPPORTED as readonly string[]).includes(value);
}

function detectInitialLocale(): Locale {
  try {
    const param = new URLSearchParams(window.location.search).get('lang')?.toLowerCase().slice(0, 2);
    if (isLocale(param)) return param;
  } catch {
    /* ignore */
  }
  try {
    const saved = localStorage.getItem(STORAGE_KEY)?.toLowerCase().slice(0, 2);
    if (isLocale(saved)) return saved;
  } catch {
    /* ignore */
  }
  if (typeof navigator !== 'undefined') {
    const candidates = navigator.languages?.length ? navigator.languages : [navigator.language];
    for (const lang of candidates) {
      const prefix = lang?.toLowerCase().slice(0, 2);
      if (isLocale(prefix)) return prefix;
    }
  }
  return 'pt';
}

function syncDocument(locale: Locale, messages: Messages) {
  if (typeof document === 'undefined') return;
  const opt = LOCALE_OPTIONS.find((o) => o.code === locale);
  document.documentElement.lang = opt?.intlTag ?? locale;
  document.title = messages.meta.title;
  const desc = document.querySelector('meta[name="description"]');
  if (desc) desc.setAttribute('content', messages.meta.description);
}

class I18nStore {
  locale = $state<Locale>(detectInitialLocale());
  t = $derived<Messages>(TRANSLATIONS[this.locale]);
  intlTag = $derived(LOCALE_OPTIONS.find((o) => o.code === this.locale)?.intlTag ?? 'pt-BR');

  constructor() {
    syncDocument(this.locale, TRANSLATIONS[this.locale]);
  }

  setLocale = (next: Locale) => {
    this.locale = next;
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
    syncDocument(next, TRANSLATIONS[next]);
  };
}

export const i18n = new I18nStore();

export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? `{${key}}`));
}

/** Name stored for a player who never chose one (app/player.ts); shown translated until they do. */
export const DEFAULT_CAPTAIN = 'Captain';
export const captainLabel = (name: string): string => (name === DEFAULT_CAPTAIN ? i18n.t.menu.defaultCaptain : name);
