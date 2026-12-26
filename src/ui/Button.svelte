<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import type { Dye } from './clay/dye';
  import { molded } from './clay/mold';
  import Letters from './Letters.svelte';
  import styles from './Button.module.css';

  type Variant = 'primary' | 'secondary' | 'small';
  const DYES: Record<Variant, Dye> = { primary: 'brass', secondary: 'wood', small: 'deep' };

  let {
    variant = 'primary',
    dye,
    class: className = '',
    type = 'button',
    text,
    children,
    ...rest
  }: Omit<HTMLButtonAttributes, 'children'> & {
    variant?: Variant;
    /** Another clay than the one of the variant, for example while the button is held in. */
    dye?: Dye;
    /** The label, rolled in clay letters. */
    text: string;
    /** Before the label: an icon. */
    children?: Snippet;
  } = $props();

  const clay = $derived<Dye>(rest.disabled ? 'idle' : dye ?? DYES[variant]);
</script>

<button {type} class={['clay', styles.button, styles[variant], className].filter(Boolean).join(' ')} {...rest} {@attach molded(clay)}>
  {@render children?.()}
  {#if clay === 'brass'}<Letters {text} dye="ink" stamped />{:else}<Letters {text} />{/if}
</button>
