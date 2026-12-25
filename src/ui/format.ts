/** 95000 → "1:35" */
export const formatDuration = (ms: number) => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Numeric and short, so five columns fit a phone. */
export const formatDate = (iso: string, localeTag = 'en-GB') => new Date(iso).toLocaleDateString(localeTag, { dateStyle: 'short' });
