import type { Attachment } from 'svelte/attachments';

/** Marks a scroll area with `data-more` while something lies below its lower edge (drawn in ui/theme.css). */
export const scrollCue: Attachment<HTMLElement> = (area) => {
  const update = () => area.toggleAttribute('data-more', area.scrollHeight - area.clientHeight - area.scrollTop > 16);
  update();
  const sizes = new ResizeObserver(update);
  sizes.observe(area);
  for (const child of area.children) sizes.observe(child);
  area.addEventListener('scroll', update, { passive: true });
  return () => {
    sizes.disconnect();
    area.removeEventListener('scroll', update);
  };
};
