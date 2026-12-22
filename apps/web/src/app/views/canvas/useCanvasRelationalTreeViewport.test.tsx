// @vitest-environment jsdom
/** Owned concern: prove local navigation without relational editing side effects. */
import { act } from 'react';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RelationalLayoutSession } from './relational-layout/RelationalLayoutSession';
import {
  ViewportHarness,
  mountViewportTest,
} from './relational-layout/viewportHarness.test-support';

describe('relational-tree navigation', () => {
  let container: HTMLDivElement;
  let root: Root;
  let viewport: HTMLDivElement;
  let content: HTMLDivElement;
  let resize: () => void;
  let frames: FrameRequestCallback[];
  const zoom = (): number => Number(container.querySelector('output')!.textContent);
  let wheel: ReturnType<typeof mountViewportTest>['wheel'];
  beforeEach(() => {
    ({ container, root, viewport, content, resize, frames, wheel } = mountViewportTest());
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('fits negative world bounds through the same camera without native scrolling', () => {
    const bounds = { origin: { x: -400, y: -200 }, width: 1000, height: 600 };
    act(() =>
      root.render(
        <RelationalLayoutSession>
          <ViewportHarness bounds={bounds} />
        </RelationalLayoutSession>
      )
    );
    Object.defineProperties(viewport, {
      clientWidth: { value: 800 },
      clientHeight: { value: 400 },
    });
    Object.defineProperties(content, {
      offsetWidth: { value: 1000 },
      offsetHeight: { value: 600 },
    });
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="fit"]')!.click());
    act(() => {
      while (frames.length > 0) frames.shift()!(0);
    });
    const [tx, ty] = content.style.translate.split(' ').map(Number.parseFloat);
    const left = (bounds.origin.x + tx!) * zoom();
    const top = (bounds.origin.y + ty!) * zoom();
    expect(left).toBeGreaterThanOrEqual(0);
    expect(top).toBeGreaterThanOrEqual(0);
    expect(left + bounds.width * zoom()).toBeLessThanOrEqual(800);
    expect(top + bounds.height * zoom()).toBeLessThanOrEqual(400);
    expect([viewport.scrollLeft, viewport.scrollTop]).toEqual([0, 0]);
  });

  it('zooms in and out with the wheel and cancels native scrolling', () => {
    expect(wheel(-120).defaultPrevented).toBe(true);
    expect(zoom()).toBeGreaterThan(1);
    wheel(120);
    expect(zoom()).toBeCloseTo(1, 1);
  });
  it('keeps the point under the cursor anchored when changing scale', () => {
    wheel(-120);
    expect(zoom()).toBeGreaterThan(1);
    const bounds = content.getBoundingClientRect();
    expect(bounds.left + 180 * zoom()).toBeCloseTo(200);
    expect(bounds.top + 100 * zoom()).toBeCloseTo(120);
  });
  it('does not overwrite a wheel gesture with a queued initial fit', () => {
    wheel(-120);
    const manual = zoom();
    act(() => {
      frames[0]!(0);
    });
    expect(zoom()).toBe(manual);
  });
  it('normalizes line/page deltas, permits wheel over a card and respects limits', () => {
    wheel(-3, { deltaMode: 1 }, content.querySelector('button')!);
    expect(zoom()).toBeGreaterThan(1);
    wheel(-10000, { deltaMode: 2 });
    expect(zoom()).toBe(2);
    wheel(10000);
    expect(zoom()).toBe(0.35);
  });
  it('ignores form controls, horizontal-only wheel and events outside the viewport', () => {
    expect(wheel(-120, {}, content.querySelector('input')!).defaultPrevented).toBe(false);
    expect(wheel(0, { deltaX: 120 }).defaultPrevented).toBe(false);
    expect(wheel(-120, {}, container).defaultPrevented).toBe(false);
    expect(zoom()).toBe(1);
  });
  it('removes its native wheel listener when the viewport unmounts', () => {
    act(() => root.render(null));
    expect(wheel(-120).defaultPrevented).toBe(false);
  });
  it('leaves nested or already handled wheel input under its own owner', () => {
    const nested = document.createElement('div');
    nested.setAttribute('data-canvas-viewport', '');
    content.append(nested);
    expect(wheel(-120, {}, nested).defaultPrevented).toBe(false);
    const event = new WheelEvent('wheel', { deltaY: -120, bubbles: true, cancelable: true });
    event.preventDefault();
    act(() => {
      viewport.dispatchEvent(event);
    });
    expect(zoom()).toBe(1);
  });
  it('reveals keyboard focus through the camera while leaving native scroll at zero', () => {
    const button = content.querySelector('button')!;
    vi.spyOn(button, 'matches').mockReturnValue(true);
    vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 200,
      bottom: 100,
      width: 200,
      height: 100,
    } as DOMRect);
    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue({
      left: 250,
      top: 150,
      right: 300,
      bottom: 175,
      width: 50,
      height: 25,
    } as DOMRect);
    act(() => {
      button.focus();
    });
    act(() => {
      while (frames.length > 0) frames.shift()!(0);
    });
    expect(content.style.translate).toBe('-100px -75px');
    expect([viewport.scrollLeft, viewport.scrollTop]).toEqual([0, 0]);
  });
  it.each([420, 660])(
    'reveals the focused terminal connection with an inspector at %i px',
    (width) => {
      const button = content.querySelector('button')!;
      button.dataset.slot = 'canvas-relational-tree-node';
      button.dataset.relationId = 'totals';
      const terminal = document.createElement('button');
      terminal.dataset.slot = 'canvas-relational-tree-output-open';
      content.appendChild(terminal);
      vi.spyOn(button, 'matches').mockReturnValue(true);
      vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, width, 180));
      vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(width - 180, 34, 160, 66)
      );
      vi.spyOn(terminal, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(width + 20, 34, 120, 66)
      );
      act(() => button.focus());
      act(() => {
        while (frames.length > 0) frames.shift()!(0);
      });
      const translation = Number.parseFloat(content.style.translate);
      expect(translation).toBeLessThanOrEqual(-140);
      expect(translation).toBeGreaterThanOrEqual(180 - width);
      expect(zoom()).toBe(1);
    }
  );

  it('navigates to terminal and first card without activating them or taking End from a field', () => {
    const first = content.querySelector('button')!;
    first.dataset.slot = 'canvas-relational-tree-node';
    const terminal = document.createElement('button');
    terminal.dataset.slot = 'canvas-relational-tree-output-open';
    content.appendChild(terminal);
    const open = vi.fn();
    terminal.addEventListener('click', open);
    const press = (key: string): void =>
      act(() => {
        document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      });
    first.focus();
    press('End');
    expect(document.activeElement).toBe(terminal);
    expect(open).not.toHaveBeenCalled();
    press('Home');
    expect(document.activeElement).toBe(first);
    const input = content.querySelector('input')!;
    input.focus();
    press('End');
    expect(document.activeElement).toBe(input);
  });

  it('reveals Output at the readability floor without losing automatic fit', () => {
    const button = content.querySelector('button')!;
    button.dataset.slot = 'canvas-relational-tree-node';
    button.setAttribute('aria-selected', 'true');
    button.dataset.relationId = 'totals';
    const terminal = document.createElement('button');
    terminal.dataset.slot = 'canvas-relational-tree-output-open';
    content.appendChild(terminal);
    let width = 620;
    Object.defineProperties(viewport, {
      clientWidth: { get: () => width },
      clientHeight: { value: 480 },
    });
    Object.defineProperties(content, {
      offsetWidth: { value: 3000 },
      offsetHeight: { value: 300 },
    });
    vi.spyOn(viewport, 'getBoundingClientRect').mockImplementation(
      () => new DOMRect(0, 0, width, 480)
    );
    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(new DOMRect(910, 34, 80, 36));
    vi.spyOn(terminal, 'getBoundingClientRect').mockReturnValue(new DOMRect(1010, 34, 54, 36));
    const measure = (): void => {
      act(() => {
        resize();
        while (frames.length > 0) frames.shift()!(0);
      });
    };
    measure();
    expect(zoom()).toBe(0.35);
    expect(Number.parseFloat(content.style.translate) * zoom()).toBeLessThanOrEqual(-444);
    width = 2000;
    measure();
    expect(zoom()).toBeCloseTo((width - 64) / 3000);
  });

  it('keeps camera position when a portalled menu receives keyboard focus', () => {
    const menu = document.querySelector<HTMLElement>('[role="menuitem"]')!;
    vi.spyOn(menu, 'matches').mockReturnValue(true);
    vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 200,
      bottom: 100,
      width: 200,
      height: 100,
    } as DOMRect);
    vi.spyOn(menu, 'getBoundingClientRect').mockReturnValue({
      left: 250,
      top: 150,
      right: 300,
      bottom: 175,
      width: 50,
      height: 25,
    } as DOMRect);
    const before = content.style.translate;
    act(() => {
      menu.focus();
    });
    act(() => {
      while (frames.length > 0) frames.shift()!(0);
    });
    expect(document.activeElement).toBe(menu);
    expect(content.style.translate).toBe(before);
  });
  it('restores the same camera and zoom when inspection remounts inside its layout session', () => {
    wheel(-120);
    const beforeCamera = content.style.translate;
    const beforeZoom = zoom();
    act(() => root.render(<RelationalLayoutSession>{null}</RelationalLayoutSession>));
    act(() =>
      root.render(
        <RelationalLayoutSession>
          <ViewportHarness />
        </RelationalLayoutSession>
      )
    );
    expect(zoom()).toBe(beforeZoom);
    expect(container.querySelector<HTMLElement>('[data-testid="content"]')!.style.translate).toBe(
      beforeCamera
    );
  });
  it('keeps the complete graph in the remaining width when SQL or the inspector opens', () => {
    let width = 1000;
    Object.defineProperties(viewport, {
      clientWidth: { get: () => width },
      clientHeight: { value: 800 },
    });
    Object.defineProperties(content, {
      offsetWidth: { value: 1200 },
      offsetHeight: { value: 300 },
    });
    for (const available of [1000, 620, 420, 1000]) {
      width = available;
      act(() => {
        resize();
        while (frames.length > 0) frames.shift()!(0);
      });
      expect(zoom()).toBeCloseTo(Math.max(0.35, (width - 64) / 1200));
    }
  });

  it('preserves manual zoom on panel resizing and restores complete framing on Fit', () => {
    Object.defineProperties(viewport, {
      clientWidth: { value: 800 },
      clientHeight: { value: 400 },
    });
    Object.defineProperties(content, {
      offsetWidth: { value: 8000 },
      offsetHeight: { value: 4000 },
    });
    const fit = container.querySelector<HTMLButtonElement>('[data-testid="fit"]')!;
    act(() => {
      fit.click();
    });
    expect(zoom()).toBeCloseTo(0.084);
    wheel(-120);
    const enlarged = zoom();
    expect(enlarged).toBeGreaterThan(0.084);
    expect(enlarged).toBeLessThan(0.35);
    act(() => {
      resize();
    });
    expect(zoom()).toBe(enlarged);
    wheel(120);
    expect(zoom()).toBeCloseTo(0.084);
    wheel(-120);
    act(() => {
      fit.click();
    });
    expect(zoom()).toBeCloseTo(0.084);
  });
  it('keeps camera and zoom when only semantic identity changes', () => {
    Object.defineProperties(viewport, {
      clientWidth: { value: 800 },
      clientHeight: { value: 400 },
    });
    Object.defineProperties(content, {
      offsetWidth: { value: 1600 },
      offsetHeight: { value: 800 },
    });
    act(() => {
      while (frames.length > 0) frames.shift()!(0);
    });
    wheel(-120);
    const beforeCamera = content.style.translate;
    const beforeZoom = zoom();

    act(() =>
      root.render(
        <RelationalLayoutSession>
          <ViewportHarness semanticRevision="new-semantic-digest" />
        </RelationalLayoutSession>
      )
    );
    act(() => {
      while (frames.length > 0) frames.shift()!(0);
    });

    expect(zoom()).toBe(beforeZoom);
    expect(content.style.translate).toBe(beforeCamera);
  });
  it('moves fitting content in both axes without relying on native scroll or capturing alternate buttons', () => {
    viewport.setPointerCapture = vi.fn();
    viewport.releasePointerCapture = vi.fn();
    viewport.hasPointerCapture = () => true;
    // A fitting viewport cannot scroll: this reproduces the reported 72% case.
    Object.defineProperties(viewport, {
      scrollLeft: { get: () => 0, set: () => {} },
      scrollTop: { get: () => 0, set: () => {} },
    });
    const event = (name: string, button: number, x: number, y: number): MouseEvent =>
      new MouseEvent(name, { button, clientX: x, clientY: y, bubbles: true, cancelable: true });
    const start = event('pointerdown', 0, 100, 100);
    act(() => {
      viewport.dispatchEvent(start);
    });
    expect(start.defaultPrevented).toBe(true);
    act(() => {
      viewport.dispatchEvent(event('pointermove', 0, 70, 60));
    });
    expect(content.style.translate).toBe('-30px -40px');
    act(() => {
      viewport.dispatchEvent(event('pointermove', 0, 120, 130));
    });
    expect(content.style.translate).toBe('20px 30px');
    expect([viewport.scrollLeft, viewport.scrollTop]).toEqual([0, 0]);
    act(() => {
      viewport.dispatchEvent(event('pointerup', 0, 70, 60));
    });
    expect(viewport.releasePointerCapture).toHaveBeenCalledOnce();
    act(() => {
      viewport.dispatchEvent(event('pointerdown', 1, 100, 100));
      viewport.dispatchEvent(event('pointerdown', 2, 100, 100));
    });
    expect(viewport.setPointerCapture).toHaveBeenCalledOnce();
  });
  it('does not cancel or capture pointer activation from a portalled application menu', () => {
    viewport.setPointerCapture = vi.fn();
    const event = new MouseEvent('pointerdown', { button: 0, bubbles: true, cancelable: true });
    act(() => {
      document.querySelector('[role="menuitem"]')!.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(false);
    expect(viewport.setPointerCapture).not.toHaveBeenCalled();
  });
});
