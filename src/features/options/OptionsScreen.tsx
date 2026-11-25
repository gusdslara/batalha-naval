import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useApp } from '../../app/appState';
import { NAME_LIMITS, validatePlayerName } from '../../app/player';
import { audio, type AudioSettings } from '../../game/audio/AudioEngine';
import { SETTINGS_LIMITS, validateSettings, type GameSettings, type SettingsErrors } from '../../game/config/settings';
import { Button } from '../../ui/Button';
import styles from './OptionsScreen.module.css';

export function OptionsScreen() {
  const { settings, updateSettings, navigate, player, renamePlayer } = useApp();
  const [draft, setDraft] = useState({
    sessionTimeSec: String(settings.sessionTimeSec),
    spawnIntervalSec: String(settings.spawnIntervalSec),
    name: player.playerName,
  });
  const [errors, setErrors] = useState<SettingsErrors & { name?: string }>({});
  const [saved, setSaved] = useState(false);
  const [sound, setSound] = useState<AudioSettings>(audio.getSettings());
  const formRef = useRef<HTMLFormElement>(null);
  const [invalidAttempt, setInvalidAttempt] = useState(0);
  useEffect(() => {
    // Move focus to the first invalid field once the errors are rendered.
    if (invalidAttempt > 0) formRef.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus();
  }, [invalidAttempt]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next: GameSettings = { sessionTimeSec: Number(draft.sessionTimeSec), spawnIntervalSec: Number(draft.spawnIntervalSec) };
    const found: SettingsErrors & { name?: string } = validateSettings(next);
    const nameError = validatePlayerName(draft.name);
    if (nameError) found.name = nameError;
    setErrors(found);
    setSaved(false);
    if (Object.keys(found).length > 0) {
      setInvalidAttempt((n) => n + 1);
      return;
    }
    updateSettings(next);
    renamePlayer(draft.name);
    setSaved(true);
  };

  const changeSound = (patch: Partial<AudioSettings>) => {
    const next = { ...sound, ...patch };
    setSound(next);
    audio.updateSettings(next);
  };

  return (
    <section className={`felt ${styles.panel}`} aria-labelledby="options-title">
      <h1 id="options-title" className={styles.heading}>Options</h1>
      <form ref={formRef} noValidate onSubmit={submit} className={styles.form}>
        <div className={styles.grid}>
          <NumberField
            label="Game session time"
            unit="seconds"
            value={draft.sessionTimeSec}
            limits={SETTINGS_LIMITS.sessionTimeSec}
            error={errors.sessionTimeSec}
            onChange={(v) => setDraft((d) => ({ ...d, sessionTimeSec: v }))}
          />
          <NumberField
            label="Enemy spawn time"
            unit="seconds"
            value={draft.spawnIntervalSec}
            limits={SETTINGS_LIMITS.spawnIntervalSec}
            error={errors.spawnIntervalSec}
            onChange={(v) => setDraft((d) => ({ ...d, spawnIntervalSec: v }))}
          />
          <TextField label="Captain name" hint={`${NAME_LIMITS.min}–${NAME_LIMITS.max} characters, shown in the ranking`} value={draft.name} error={errors.name} onChange={(v) => setDraft((d) => ({ ...d, name: v }))} />
          <fieldset className={styles.sound}>
            <legend>Sound</legend>
            <Slider label="Master" value={sound.master} onChange={(master) => changeSound({ master })} />
            <Slider label="Effects" value={sound.sfx} onChange={(sfx) => changeSound({ sfx })} />
            <Slider label="Ambience" value={sound.ambience} onChange={(ambience) => changeSound({ ambience })} />
            <label className={styles.check}>
              <input type="checkbox" checked={sound.muted} onChange={(e) => changeSound({ muted: e.target.checked })} /> Mute all sound
            </label>
          </fieldset>
        </div>
        <p className={styles.note}>Session and spawn changes apply to the next match you start.</p>
        <p role="status" className={styles.status}>{saved ? 'Options saved.' : ''}</p>
        <div className={styles.actions}>
          <Button type="submit">Save</Button>
          <Button variant="secondary" onClick={() => navigate('menu')}>Back</Button>
        </div>
      </form>
    </section>
  );
}

function Field({ id, label, hint, error, children }: { id: string; label: string; hint: string; error: string | undefined; children: ReactNode }) {
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      {children}
      <span id={`${id}-hint`} className={styles.hint}>{hint}</span>
      {error && (
        <span id={`${id}-error`} role="alert" className={styles.error}>
          {error}
        </span>
      )}
    </div>
  );
}

function NumberField(props: { label: string; unit: string; value: string; limits: { min: number; max: number; step: number }; error: string | undefined; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <Field id={id} label={props.label} hint={`${props.limits.min}–${props.limits.max} ${props.unit}`} error={props.error}>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min={props.limits.min}
        max={props.limits.max}
        step={props.limits.step}
        value={props.value}
        aria-invalid={props.error ? true : undefined}
        aria-describedby={props.error ? `${id}-hint ${id}-error` : `${id}-hint`}
        onChange={(e) => props.onChange(e.target.value)}
      />
    </Field>
  );
}

function TextField(props: { label: string; hint: string; value: string; error: string | undefined; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <Field id={id} label={props.label} hint={props.hint} error={props.error}>
      <input
        id={id}
        type="text"
        autoComplete="nickname"
        maxLength={NAME_LIMITS.max + 4}
        value={props.value}
        aria-invalid={props.error ? true : undefined}
        aria-describedby={props.error ? `${id}-hint ${id}-error` : `${id}-hint`}
        onChange={(e) => props.onChange(e.target.value)}
      />
    </Field>
  );
}

function Slider({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  const id = useId();
  return (
    <div className={styles.slider}>
      <label htmlFor={id}>{label}</label>
      <input id={id} type="range" min={0} max={1} step={0.05} value={value} aria-valuetext={`${Math.round(value * 100)}%`} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}
