<script lang="ts">
  import { appState } from '../../app/appState.svelte';
  import { i18n, fmt, captainLabel, DEFAULT_CAPTAIN } from '../../i18n/index.svelte';
  import { NAME_LIMITS, isValidPlayerName } from '../../app/player';
  import { audio, type AudioSettings } from '../../game/audio/AudioEngine';
  import {
    SETTINGS_LIMITS,
    invalidSettings,
    type GameSettings,
  } from '../../game/config/settings';
  import Button from '../../ui/Button.svelte';
  import LanguageSwitcher from '../../ui/LanguageSwitcher.svelte';
  import Letters from '../../ui/Letters.svelte';
  import { molded } from '../../ui/clay/mold';
  import { focusHeading } from '../../ui/focusHeading';
  import { scrollCue } from '../../ui/scrollCue';
  import styles from './OptionsScreen.module.css';

  let sessionTimeSec = $state(String(appState.settings.sessionTimeSec));
  let spawnIntervalSec = $state(String(appState.settings.spawnIntervalSec));
  let playerName = $state(captainLabel(appState.player.playerName));
  /** Which fields are wrong, not the message: the text follows the language chosen on this same screen. */
  let invalid = $state({ session: false, spawn: false, name: false });
  const errors = $derived({
    session: invalid.session ? fmt(i18n.t.options.errSessionRange, SETTINGS_LIMITS.sessionTimeSec) : '',
    spawn: invalid.spawn ? fmt(i18n.t.options.errSpawnRange, SETTINGS_LIMITS.spawnIntervalSec) : '',
    name: invalid.name ? fmt(i18n.t.options.errNameLength, NAME_LIMITS) : '',
  });
  let saved = $state(false);
  let sound = $state<AudioSettings>(audio.getSettings());
  let formEl = $state<HTMLFormElement | null>(null);
  let invalidAttempt = $state(0);

  const uid = $props.id();
  const sessionId = `${uid}-session`;
  const spawnId = `${uid}-spawn`;
  const nameId = `${uid}-name`;
  const masterId = `${uid}-master`;
  const sfxId = `${uid}-sfx`;
  const ambId = `${uid}-amb`;

  $effect(() => {
    if (invalidAttempt > 0) {
      formEl?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus();
    }
  });

  function submit(event: SubmitEvent) {
    event.preventDefault();
    const next: GameSettings = {
      sessionTimeSec: Number(sessionTimeSec),
      spawnIntervalSec: Number(spawnIntervalSec),
    };
    const wrong = invalidSettings(next);
    invalid = {
      session: wrong.includes('sessionTimeSec'),
      spawn: wrong.includes('spawnIntervalSec'),
      name: !isValidPlayerName(playerName),
    };
    saved = false;
    if (invalid.session || invalid.spawn || invalid.name) {
      invalidAttempt += 1;
      return;
    }
    appState.updateSettings(next);
    // The untouched default keeps its stored form, so it goes on being translated.
    appState.renamePlayer(playerName.trim() === i18n.t.menu.defaultCaptain ? DEFAULT_CAPTAIN : playerName);
    saved = true;
  }

  function changeSound(patch: Partial<AudioSettings>) {
    sound = { ...sound, ...patch };
    audio.updateSettings(sound);
  }
</script>

<section class={`clay slap ${styles.panel}`} aria-labelledby="options-title" {@attach molded('navy', 'panel')}>
  <div class={styles.head}>
    <h1 id="options-title" class={styles.heading} {@attach focusHeading}><Letters text={i18n.t.options.title} /></h1>
    <LanguageSwitcher />
  </div>
  <form bind:this={formEl} novalidate onsubmit={submit} class={styles.form}>
    <div class="clay-scroll" {@attach scrollCue}>
      <div class={styles.grid}>
        <div class={styles.field}>
          <label for={sessionId}>{i18n.t.options.sessionTime}</label>
          <input
            id={sessionId}
            class="clay-field"
            type="number"
            inputmode="decimal"
            min={SETTINGS_LIMITS.sessionTimeSec.min}
            max={SETTINGS_LIMITS.sessionTimeSec.max}
            step={SETTINGS_LIMITS.sessionTimeSec.step}
            bind:value={sessionTimeSec}
            aria-invalid={errors.session ? true : undefined}
            aria-describedby={errors.session ? `${sessionId}-hint ${sessionId}-error` : `${sessionId}-hint`}
          />
          <span id={`${sessionId}-hint`} class={styles.hint}>
            {SETTINGS_LIMITS.sessionTimeSec.min}–{SETTINGS_LIMITS.sessionTimeSec.max} {i18n.t.options.seconds}
          </span>
          {#if errors.session}
            <span id={`${sessionId}-error`} role="alert" class={styles.error}>{errors.session}</span>
          {/if}
        </div>

        <div class={styles.field}>
          <label for={spawnId}>{i18n.t.options.spawnInterval}</label>
          <input
            id={spawnId}
            class="clay-field"
            type="number"
            inputmode="decimal"
            min={SETTINGS_LIMITS.spawnIntervalSec.min}
            max={SETTINGS_LIMITS.spawnIntervalSec.max}
            step={SETTINGS_LIMITS.spawnIntervalSec.step}
            bind:value={spawnIntervalSec}
            aria-invalid={errors.spawn ? true : undefined}
            aria-describedby={errors.spawn ? `${spawnId}-hint ${spawnId}-error` : `${spawnId}-hint`}
          />
          <span id={`${spawnId}-hint`} class={styles.hint}>
            {SETTINGS_LIMITS.spawnIntervalSec.min}–{SETTINGS_LIMITS.spawnIntervalSec.max} {i18n.t.options.seconds}
          </span>
          {#if errors.spawn}
            <span id={`${spawnId}-error`} role="alert" class={styles.error}>{errors.spawn}</span>
          {/if}
        </div>

        <div class={styles.field}>
          <label for={nameId}>{i18n.t.options.captainName}</label>
          <input
            id={nameId}
            class="clay-field"
            type="text"
            autocomplete="nickname"
            maxlength={NAME_LIMITS.max + 4}
            bind:value={playerName}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? `${nameId}-hint ${nameId}-error` : `${nameId}-hint`}
          />
          <span id={`${nameId}-hint`} class={`${styles.hint} ${styles.nameHint}`}>
            {fmt(i18n.t.options.nameHint, { min: NAME_LIMITS.min, max: NAME_LIMITS.max })}
          </span>
          {#if errors.name}
            <span id={`${nameId}-error`} role="alert" class={styles.error}>{errors.name}</span>
          {/if}
        </div>

        <fieldset class={styles.sound}>
          <legend class="visually-hidden">{i18n.t.options.sound}</legend>
          <p class={styles.legend} aria-hidden="true">{i18n.t.options.sound}</p>
          <div class={styles.slider}>
            <label for={masterId}>{i18n.t.options.master}</label>
            <input
              id={masterId}
              type="range"
              min="0"
              max="1"
              step="0.05"
              class="clay-range"
              style={`--level: ${sound.master * 100}%`}
              value={sound.master}
              aria-valuetext={`${Math.round(sound.master * 100)}%`}
              oninput={(e) => changeSound({ master: Number((e.currentTarget as HTMLInputElement).value) })}
            />
          </div>
          <div class={styles.slider}>
            <label for={sfxId}>{i18n.t.options.effects}</label>
            <input
              id={sfxId}
              type="range"
              min="0"
              max="1"
              step="0.05"
              class="clay-range"
              style={`--level: ${sound.sfx * 100}%`}
              value={sound.sfx}
              aria-valuetext={`${Math.round(sound.sfx * 100)}%`}
              oninput={(e) => changeSound({ sfx: Number((e.currentTarget as HTMLInputElement).value) })}
            />
          </div>
          <div class={styles.slider}>
            <label for={ambId}>{i18n.t.options.ambience}</label>
            <input
              id={ambId}
              type="range"
              min="0"
              max="1"
              step="0.05"
              class="clay-range"
              style={`--level: ${sound.ambience * 100}%`}
              value={sound.ambience}
              aria-valuetext={`${Math.round(sound.ambience * 100)}%`}
              oninput={(e) => changeSound({ ambience: Number((e.currentTarget as HTMLInputElement).value) })}
            />
          </div>
          <label class={styles.check}>
            <input
              class="clay-check"
              type="checkbox"
              checked={sound.muted}
              onchange={(e) => changeSound({ muted: (e.currentTarget as HTMLInputElement).checked })}
            />
            {i18n.t.options.muteAll}
          </label>
        </fieldset>
      </div>
      <p class={styles.note}>{i18n.t.options.note}</p>
    </div>
    <p role="status" class={styles.status}>{saved ? i18n.t.options.saved : ''}</p>
    <div class={styles.actions}>
      <Button type="submit" text={i18n.t.options.save} />
      <Button variant="secondary" data-back onclick={() => appState.navigate('menu')} text={i18n.t.options.back} />
    </div>
  </form>
</section>
