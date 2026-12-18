import { createHighlighter, type Highlighter } from 'shiki';

let highlighter: Promise<Highlighter> | null = null;

/**
 * Build-time syntax highlighting. One highlighter is shared across every page of the build;
 * output carries both themes as CSS variables, so switching theme costs no JavaScript.
 */
export async function highlight(code: string, lang: 'ts' | 'tsx') {
  highlighter ??= createHighlighter({ themes: ['github-light-high-contrast', 'github-dark-high-contrast'], langs: ['ts', 'tsx'] });
  return (await highlighter).codeToHtml(code, {
    lang,
    themes: { light: 'github-light-high-contrast', dark: 'github-dark-high-contrast' },
    defaultColor: false,
  });
}
