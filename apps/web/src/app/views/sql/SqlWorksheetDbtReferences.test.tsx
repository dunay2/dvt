// @vitest-environment jsdom
import { fireEvent } from '@testing-library/dom';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, onTestFinished, vi } from 'vitest';
import { SqlWorksheetDbtReferences } from './SqlWorksheetDbtReferences';

it('inserts the logical dbt names, never a physical alias or a stale reference', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const container = document.createElement('div');
  const root = createRoot(container);
  onTestFinished(() => {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  });
  const insert = vi.fn();
  const nodes = [
    {
      resourceType: 'model',
      name: 'orders_stg',
      uniqueId: 'model.demo.orders_stg',
      modelAlias: 'orders_history',
      packageName: 'demo',
    },
    {
      resourceType: 'source',
      name: 'cust',
      sourceName: 'landing',
      uniqueId: 'source.demo.landing.cust',
      identifier: 'customers',
      packageName: 'demo',
    },
  ] as const;
  function render(freshness: 'fresh' | 'invalid'): void {
    act(() =>
      root.render(<SqlWorksheetDbtReferences project={{ nodes, freshness }} insert={insert} />)
    );
  }
  render('fresh');
  const select = container.querySelector('select')!;
  expect(select.textContent).toContain('customers');
  fireEvent.change(select, { target: { value: nodes[1].uniqueId } });
  fireEvent.change(select, { target: { value: nodes[0].uniqueId } });
  expect(insert.mock.calls).toEqual([
    ["{{ source('landing', 'cust') }}"],
    ["{{ ref('orders_stg') }}"],
  ]);
  render('invalid');
  expect(container.querySelector('select')).toBeNull();
});
