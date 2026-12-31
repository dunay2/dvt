// @vitest-environment jsdom
/** Visible titles, raw identifiers and catalogue identity must stay independent. */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { fireEvent, screen } from '@testing-library/dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import { CanvasExplorerList } from './CanvasExplorerList';
import type { CanvasExplorerItem } from './canvasExplorerItems';

const items: readonly CanvasExplorerItem[] = [
  { id: 'alpha', label: 'qa_top5_1312', resourceKind: 'model' },
  { id: 'beta', label: 'qa-top5.1312', resourceKind: 'model' },
  { id: 'gamma', label: 'qa_lider_1412_1344', resourceKind: 'model' },
  { id: 'delta', label: 'dim_product', resourceKind: 'source' },
];

let root: Root;
let container: HTMLDivElement;
const inspect = vi.fn();
const languageBeforeTest = useApplicationLanguageStore.getState().language;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  inspect.mockClear();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  useApplicationLanguageStore.setState({ language: languageBeforeTest });
  vi.unstubAllGlobals();
});

function catalogue(entries: readonly CanvasExplorerItem[] = items): void {
  act(() => root.render(<CanvasExplorerList items={entries} onSelect={inspect} />));
}

function search(query: string): void {
  act(() => {
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: query } });
  });
}

function resultIds(): string[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>('[data-element-id]'),
    (node) => node.dataset.elementId!
  );
}

it.each([
  ['Qa Top5 1312', ['alpha', 'beta']],
  ['  QA   TOP5  13 ', ['alpha', 'beta']],
  ['qa_TOP5_1312', ['alpha']],
  ['Qa Lider 1412 1344', ['gamma']],
  ['lider 1412', ['gamma']],
  ['dim pro', ['delta']],
] as const)('matches a visible identifier or a partial name for %s', (query, expected) => {
  catalogue();
  search(query);
  expect(resultIds()).toEqual(expected);
  expect(inspect).not.toHaveBeenCalled();
});

it('preserves both definitions with identical titles and sends the chosen identity', async () => {
  catalogue();
  search('Qa Top5 1312');
  await act(() => fireEvent.click(screen.getByRole('button', { name: 'qa-top5.1312' })));
  expect(inspect).toHaveBeenCalledExactlyOnceWith('beta');
});

it.each([
  ['es', 'Quitar filtro del proyecto', 'No hay coincidencias.'],
  ['en', 'Clear project filter', 'No matching resources.'],
] as const)(
  'distinguishes an inherited project filter from an empty catalogue in %s',
  (language, label, message) => {
    useApplicationLanguageStore.setState({ language });
    catalogue();
    search('qa_top5_1312');
    catalogue(items.slice(2));
    expect(resultIds()).toEqual([]);
    expect(screen.getByText(message)).toBeTruthy();
    const clear = screen.getByRole('button', { name: label });
    act(() => {
      fireEvent.click(clear);
    });
    expect(resultIds().sort()).toEqual(['delta', 'gamma']);
    expect(document.activeElement).toBe(screen.getByRole('searchbox'));
    expect(screen.queryByRole('button', { name: label })).toBeNull();
    expect(inspect).not.toHaveBeenCalled();
  }
);
