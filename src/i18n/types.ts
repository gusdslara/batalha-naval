export type Locale = 'pt' | 'en' | 'fr' | 'es';

export interface LocaleOption {
  code: Locale;
  shortLabel: string;
  nativeName: string;
  intlTag: string;
}

export const LOCALE_OPTIONS: readonly LocaleOption[] = [
  { code: 'pt', shortLabel: 'PT', nativeName: 'Português', intlTag: 'pt-BR' },
  { code: 'en', shortLabel: 'EN', nativeName: 'English', intlTag: 'en-GB' },
  { code: 'fr', shortLabel: 'FR', nativeName: 'Français', intlTag: 'fr-FR' },
  { code: 'es', shortLabel: 'ES', nativeName: 'Español', intlTag: 'es-ES' },
];
