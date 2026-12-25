<script lang="ts">
  import { i18n } from '../i18n/index.svelte';
  import { LOCALE_OPTIONS } from '../i18n/types';
  import styles from './LanguageSwitcher.module.css';
</script>

<div class={`felt ${styles.switcher}`} role="group" aria-label={i18n.t.meta.languageLabel}>
  {#each LOCALE_OPTIONS as opt (opt.code)}
    <button
      type="button"
      class={styles.lang}
      data-active={i18n.locale === opt.code || undefined}
      aria-pressed={i18n.locale === opt.code}
      title={opt.nativeName}
      lang={opt.intlTag}
      onclick={() => i18n.setLocale(opt.code)}
    >
      {opt.shortLabel}
    </button>
  {/each}
</div>
