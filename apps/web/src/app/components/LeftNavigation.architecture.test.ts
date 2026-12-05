/**
 * Owned concern: guard navigation stylesheet ownership and accessible interaction tokens.
 * @baseline GH-3629: source ownership checks do not prove rendered browser geometry.
 * @decision Read the actual component and stylesheet; reject legacy, inline and undeclared bindings.
 * @consequence Navigation behavior stays in Root tests and dimensions in native layout evidence.
 * @version 1.0.0
 */
import { describe, expect, it } from 'vitest';
import { assertComponentStyleOwnership } from '../../testing/componentStyleOwnership.test.support';
import { readArchitectureSiblingSource } from '../views/architecture.test.support';

const NAVIGATION_SOURCE = readArchitectureSiblingSource(import.meta.dirname, 'LeftNavigation.tsx');
const NAVIGATION_STYLESHEET = readArchitectureSiblingSource(
  import.meta.dirname,
  'LeftNavigation.module.css'
);

function readNavigationRule(selector: string): string | undefined {
  return [...NAVIGATION_STYLESHEET.matchAll(/([^{}]+)\{([^{}]*)\}/gu)].find((match) =>
    match[1]!.split(',').some((candidate) => candidate.trim() === selector)
  )?.[2];
}

describe('LeftNavigation stylesheet ownership', () => {
  it('consumes only declared classes from its direct stylesheet', () => {
    assertComponentStyleOwnership({
      componentSource: NAVIGATION_SOURCE,
      stylesheetSource: NAVIGATION_STYLESHEET,
      stylesheetImport: './LeftNavigation.module.css',
    });
  });

  it.each([
    [
      'legacy chrome import',
      NAVIGATION_SOURCE.replace(
        "import styles from './LeftNavigation.module.css'",
        "import { leftNavigationRailClasses } from './shell/chrome'"
      ),
    ],
    ['inline class', `${NAVIGATION_SOURCE}\n<div className="legacy-appearance" />`],
    ['inline style', `${NAVIGATION_SOURCE}\n<div style={{ display: 'grid' }} />`],
    ['undeclared class', NAVIGATION_SOURCE.replace('styles.rail', 'styles.undeclaredRail')],
  ] as const)('rejects %s rather than admitting an invalid style owner', (_reason, source) => {
    expect(() =>
      assertComponentStyleOwnership({
        componentSource: source,
        stylesheetSource: NAVIGATION_STYLESHEET,
        stylesheetImport: './LeftNavigation.module.css',
      })
    ).toThrow();
  });

  it('keeps focus, active and hover appearance tied to semantic tokens', () => {
    const focus = readNavigationRule('.linkInteractive:focus-visible');
    const active = readNavigationRule(".link[aria-current='page']:not([data-active='false'])");
    const hover = readNavigationRule('.linkInteractive:hover');
    expect(active).toBe(readNavigationRule(".link[data-active='true']"));
    expect(readNavigationRule(".link[aria-expanded='true']")).toBeUndefined();
    expect(focus).toContain('var(--focus-ring)');
    expect(active).toContain('var(--text-strong)');
    expect(active).toContain('var(--surface-selected)');
    expect(hover).toContain('var(--surface-elevated)');
    expect(hover).toContain('var(--text-strong)');
    expect(readNavigationRule('.link')).toContain('var(--text-muted)');
    expect(readNavigationRule('.icon')).not.toContain('color:');
    const indicator = readNavigationRule(".link[data-active='true']::before");
    expect(indicator).toContain('solid var(--primary)');
    expect(indicator).toContain('inset-inline-start: 0');
    expect(indicator).toBe(
      readNavigationRule(".link[aria-current='page']:not([data-active='false'])::before")
    );
    expect(readNavigationRule(".link[aria-disabled='true']")).toContain('var(--text-disabled)');
  });
});
