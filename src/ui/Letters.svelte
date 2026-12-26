<script lang="ts">
  import { lettering, type LetterStyle } from './clay/lettering';

  /** Text made of clay letters. It takes size, spacing and capitals from the element around it. */
  let { text, dye = 'cream', stamped = false, backed = false, tabular = false }: { text: string } & Partial<LetterStyle> = $props();
</script>

<span class="letters" {@attach lettering(text, { dye, stamped, backed, tabular })}><span class="letters-text">{text}</span></span>
