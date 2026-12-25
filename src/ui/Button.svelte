<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import styles from './Button.module.css';

  type Variant = 'primary' | 'secondary';

  let {
    variant = 'primary',
    class: className = '',
    type = 'button',
    children,
    ...rest
  }: HTMLButtonAttributes & { variant?: Variant; children?: Snippet } = $props();
</script>

<button
  {type}
  class={['felt', styles.button, styles[variant], className].filter(Boolean).join(' ')}
  {...rest}
>
  {@render children?.()}
</button>
