import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, vi } from 'vitest';

export const BASE_PROPS = {
  cardModel: {
    title: 'Model 1',
    technicalName: 'model_1',
    kindLabel: null,
    subtitle: 'analytics',
    path: 'models/marts/orders.sql',
    health: { label: 'Draft', tone: 'neutral' as const },
    metrics: [],
    operationalMetrics: [],
    operationalDetail: null,
    sourceIdentity: null,
    accentTone: 'model' as const,
    titleDetail: null,
  },
  tags: [],
  columnSection: null,
  selected: false,
  hovered: false,
  dimmed: false,
};

export function setupGraphCard() {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    vi.stubGlobal(
      'ResizeObserver',
      class implements ResizeObserver {
        disconnect(): void {}
        observe(): void {}
        unobserve(): void {}
      }
    );
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    document
      .querySelectorAll('[data-slot="tooltip-content"]')
      .forEach((element) => element.remove());
    vi.unstubAllGlobals();
  });

  return {
    get container(): HTMLDivElement {
      return container;
    },
    part(slot: string, parent: Element = container): HTMLElement {
      const part = parent.querySelector<HTMLElement>(`[data-slot="${slot}"]`);
      if (part == null) throw new Error('Missing card part ' + slot);
      return part;
    },
    render(view: ReactNode): void {
      act(() => root.render(view));
    },
  };
}
