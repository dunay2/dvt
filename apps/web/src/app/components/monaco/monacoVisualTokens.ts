/**
 * Owned concern: own Monaco visual tokens, theme, and editor option presets.
 * @baseline GH-3578: SQL tokens must remain readable during occurrence highlighting.
 * @decision Reuse string color and mark occurrences with a dark fill and visible border.
 * @consequence Code and Diff register one theme before mounting; lazy loading stays intact.
 * @version 1.0.0
 */
import type { editor } from 'monaco-editor';

type CreateMonacoCodeOptionsInput = Readonly<{
  ariaLabel: string;
  readOnly: boolean;
}>;

type CreateMonacoDiffOptionsInput = Readonly<{
  ariaLabel: string;
}>;

export const monacoVisualClasses = {
  surface:
    'h-[420px] overflow-hidden rounded border border-[color:var(--border-default)] bg-[var(--surface-app)]',
  flexFill: 'h-auto min-h-0 flex-1',
  fallback: 'flex items-center justify-center text-sm text-[var(--text-muted)]',
} as const;

export const monacoTheme = 'dvt-dark' as const;

function tokenPixels(value: string, rootSize: number): number | undefined {
  const match = /^(\d+(?:\.\d+)?)(px|rem)$/.exec(value.trim());
  if (!match) return undefined;
  const size = Number(match[1]) * (match[2] === 'rem' ? rootSize : 1);
  return Number.isFinite(size) && size > 0 ? size : undefined;
}

/** Monaco accepts numeric pixels; the scale itself stays owned by common CSS tokens. */
function commonMonacoTypography() {
  if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') return {};
  const style = getComputedStyle(document.documentElement);
  const rootSize = Number.parseFloat(style.fontSize);
  const fontFamily = style.getPropertyValue('--font-mono').trim();
  const fontSize = tokenPixels(style.getPropertyValue('--text-mono'), rootSize);
  const lineHeight = tokenPixels(style.getPropertyValue('--text-mono-line-height'), rootSize);
  return {
    ...(fontFamily ? { fontFamily } : {}),
    ...(fontSize == null ? {} : { fontSize }),
    ...(lineHeight == null ? {} : { lineHeight }),
  };
}

type MonacoVisualApi = Pick<typeof editor, 'defineTheme' | 'remeasureFonts'>;
const pendingFonts = new WeakSet<FontFaceSet>();

/** Monaco caches fallback glyph widths. Refresh the shared cache once when the code font arrives. */
async function measureCodeFont(api: MonacoVisualApi): Promise<void> {
  const fonts = globalThis.document?.fonts;
  if (!fonts || pendingFonts.has(fonts)) return;
  const { fontSize, fontFamily } = commonMonacoTypography();
  if (!fontSize || !fontFamily) return;
  const font = `${fontSize}px ${fontFamily}`;
  if (fonts.check(font)) return;
  pendingFonts.add(fonts);
  try {
    await fonts.load(font);
  } catch {
    // The fallback is still the rendered font. A later mount can retry.
    return;
  } finally {
    pendingFonts.delete(fonts);
  }
  api.remeasureFonts();
}

export function configureMonacoVisualTheme(monaco: Readonly<{ editor: MonacoVisualApi }>): void {
  void measureCodeFont(monaco.editor);
  monaco.editor.defineTheme(monacoTheme, {
    base: 'vs-dark',
    inherit: true,
    rules: [{ token: 'string.sql', foreground: 'CE9178' }],
    colors: {
      'editor.wordHighlightBackground': '#00000040',
      'editor.wordHighlightBorder': '#707070',
    },
  });
}

export function createMonacoCodeOptions({ ariaLabel, readOnly }: CreateMonacoCodeOptionsInput) {
  return {
    ...commonMonacoTypography(),
    ariaLabel,
    automaticLayout: true,
    codeLens: false,
    contextmenu: !readOnly,
    editContext: false,
    folding: true,
    glyphMargin: false,
    lineNumbersMinChars: 3,
    minimap: { enabled: false },
    domReadOnly: readOnly,
    readOnly,
    renderLineHighlight: readOnly ? 'none' : 'line',
    scrollBeyondLastLine: false,
    smoothScrolling: true,
    wordWrap: 'on',
  } as const;
}

export function createMonacoDiffOptions({ ariaLabel }: CreateMonacoDiffOptionsInput) {
  return {
    ...commonMonacoTypography(),
    ariaLabel,
    automaticLayout: true,
    codeLens: false,
    contextmenu: false,
    diffCodeLens: false,
    glyphMargin: false,
    minimap: { enabled: false },
    originalEditable: false,
    readOnly: true,
    renderSideBySide: true,
    scrollBeyondLastLine: false,
    smoothScrolling: true,
    wordWrap: 'on',
  } as const;
}
