<script lang="ts">
  import type { Snippet } from 'svelte';
  import { molded } from './clay/mold';
  import Letters from './Letters.svelte';
  import { scrollCue } from './scrollCue';
  import styles from './Modal.module.css';

  let {
    title,
    children,
    footer,
    onCancel,
    describedBy,
    class: className = '',
    onkeydown,
  }: {
    title: string;
    children?: Snippet;
    /** Stays visible below the scrolling content. */
    footer?: Snippet;
    onCancel?: () => void;
    describedBy?: string;
    class?: string;
    onkeydown?: (event: KeyboardEvent) => void;
  } = $props();

  let dialogEl = $state<HTMLDialogElement | null>(null);
  const titleId = $props.id();

  $effect(() => {
    const dialog = dialogEl;
    if (!dialog) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialog.open) dialog.showModal();
    const onCancelEvent = (event: Event) => {
      event.preventDefault();
      onCancel?.();
    };
    dialog.addEventListener('cancel', onCancelEvent);
    return () => {
      dialog.removeEventListener('cancel', onCancelEvent);
      if (dialog.open) dialog.close();
      if (opener?.isConnected) opener.focus();
    };
  });
</script>

<dialog
  bind:this={dialogEl}
  class={`clay slap ${styles.dialog} ${className}`}
  aria-labelledby={titleId}
  aria-describedby={describedBy}
  {onkeydown}
  {@attach molded('navy', 'panel')}
>
  <h2 id={titleId} class={styles.title}><Letters text={title} /></h2>
  <div class="clay-scroll" {@attach scrollCue}>{@render children?.()}</div>
  {#if footer}<div class={styles.footer}>{@render footer()}</div>{/if}
</dialog>
