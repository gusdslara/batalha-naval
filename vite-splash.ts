import type { Plugin } from 'vite';

/**
 * Lets the opening screen of index.html paint before anything else has arrived: the stylesheet stops holding
 * back the page, and the files the menu is going to ask for start travelling with the scripts.
 */
export function splashFirst(preload: ReadonlyArray<{ file: RegExp; as: 'font' | 'fetch' }>): Plugin {
  return {
    name: 'splash-first',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        const files = Object.keys(bundle ?? {});
        const hints = preload.map(({ file, as }) => {
          const found = files.find((name) => file.test(name));
          if (!found) throw new Error(`splash-first: no file of the build matches ${file}`);
          return `<link rel="preload" as="${as}" crossorigin href="./${found}">`;
        });
        const sheet = /<link rel="stylesheet" crossorigin href="([^"]+)">/;
        if (!sheet.test(html)) throw new Error('splash-first: the stylesheet was not found in index.html');
        // app/splash.ts waits for it before the menu is mounted.
        return html
          .replace(sheet, (_, href: string) => `<link rel="preload" as="style" crossorigin href="${href}" data-app-css onload="this.onload=null;this.rel='stylesheet'">`)
          .replace('</head>', `  ${hints.join('\n    ')}\n  </head>`);
      },
    },
  };
}
