// @vitest-environment jsdom
/** Target plan inspection is separate from row sampling, plan preview and implicit remeasurement. */
import { act } from 'react';
import { fireEvent, getByRole } from '@testing-library/dom';
import {
  CanvasPostgresPlanEvidenceSchema,
  canvasPostgresPlanSubject,
  type CanvasPostgresPlanEvidence,
} from '@dvt/contracts';
import { describe, expect, it, vi } from 'vitest';
import { CanvasSqlPresentationResult } from './CanvasSqlPresentationResult';
import { response } from './CanvasModelSqlOutput.test-support';
import { container, root, setupWorkbenchTest } from './CanvasRelationalTreeWorkbench.test-support';

function saved(
  source = 'places',
  requestId: string = crypto.randomUUID()
): CanvasPostgresPlanEvidence {
  const subject = canvasPostgresPlanSubject(response);
  return CanvasPostgresPlanEvidenceSchema.parse({
    schemaVersion: 'canvas-postgres-plan.v1',
    subject,
    requestId,
    scope: { tenantId: 'tenant', projectId: 'project', environmentId: 'dev' },
    connectionRef: response.provenance.sourceRefs[0]!.connectionRef,
    explain: 'FORMAT JSON',
    observation: {
      observedAt: '2026-12-20T12:15:00.000Z',
      serverVersion: '160002',
      settings: { randomPageCost: 4, seqPageCost: 1 },
      original: {
        sqlSha256: subject.sqlSha256,
        planSha256: 'd'.repeat(64),
        operators: [{ kind: 'Seq Scan', source, depth: 0, estimatedRows: 13, totalCost: 12.34 }],
      },
    },
  });
}
function mount(): Readonly<{
  list: ReturnType<typeof vi.fn>;
  record: ReturnType<typeof vi.fn<(id: string) => Promise<CanvasPostgresPlanEvidence>>>;
}> {
  const plans = {
    list: vi.fn().mockResolvedValue([]),
    record: vi.fn(async (id: string) => saved('places', id)),
  };
  act(() =>
    root.render(
      <CanvasSqlPresentationResult result={response} plans={plans}>
        {(sql) => <pre>{sql}</pre>}
      </CanvasSqlPresentationResult>
    )
  );
  return plans;
}
async function click(slot: string): Promise<void> {
  const button = document.querySelector<HTMLButtonElement>('[data-slot="' + slot + '"]');
  expect(button).not.toBeNull();
  await act(async () => button!.click());
}
const panel = (): Element | null => document.querySelector('[data-slot="canvas-sql-plans"]');

function delayedHistory(
  plans: ReturnType<typeof mount>
): (rows: CanvasPostgresPlanEvidence[]) => void {
  let complete!: (rows: CanvasPostgresPlanEvidence[]) => void;
  plans.list.mockReturnValue(
    new Promise<CanvasPostgresPlanEvidence[]>((resolve) => {
      complete = resolve;
    })
  );
  return complete;
}

describe('PostgreSQL plan inspection', () => {
  setupWorkbenchTest();
  it('keeps the same named dialog and close action while PostgreSQL estimates arrive', async () => {
    const plans = mount();
    const complete = delayedHistory(plans);
    await click('canvas-sql-compare');
    const dialog = getByRole(document.body, 'dialog', { name: 'PostgreSQL plan' });
    const close = getByRole(dialog, 'button', { name: 'Close' });
    expect(getByRole(dialog, 'status')).toBeTruthy();
    await act(async () => complete([saved()]));
    expect(panel()).toBe(dialog);
    expect(getByRole(dialog, 'table')).toBeTruthy();
    expect(getByRole(dialog, 'button', { name: 'Close' })).toBe(close);
    await act(async () => close.click());
    expect(panel()).toBeNull();
    expect(plans.record).not.toHaveBeenCalled();
  });
  it('obtains an original-only plan on demand and refreshes by explicit intent', async () => {
    const plans = mount();
    expect(plans.list).not.toHaveBeenCalled();
    await click('canvas-sql-compare');
    expect(plans.list).toHaveBeenCalledOnce();
    expect(plans.record).toHaveBeenCalledOnce();
    expect(panel()?.querySelectorAll('table')).toHaveLength(1);
    expect(panel()?.textContent).toContain('places');
    await click('canvas-plan-refresh');
    expect(plans.record).toHaveBeenCalledTimes(2);
    expect(plans.record.mock.calls[0]?.[0]).not.toBe(plans.record.mock.calls[1]?.[0]);
    expect(panel()?.querySelectorAll('option')).toHaveLength(2);
  });
  it('reopens recorded evidence and allows selecting an earlier observation without a write', async () => {
    const plans = mount();
    const prior = saved('prior');
    plans.list.mockResolvedValue([saved(), prior]);
    await click('canvas-sql-compare');
    expect(panel()?.textContent).toContain('places');
    act(() => {
      fireEvent.change(panel()!.querySelector('select')!, { target: { value: prior.requestId } });
    });
    expect(panel()?.textContent).toContain('prior');
    expect(plans.record).not.toHaveBeenCalled();
  });
  it('retains the request key across a lost response and never leaks provider errors', async () => {
    const plans = mount();
    plans.record.mockRejectedValueOnce(new Error('sensitive'));
    await click('canvas-sql-compare');
    expect(panel()?.querySelector('[role=alert]')).not.toBeNull();
    expect(panel()?.textContent).not.toContain('sensitive');
    await click('canvas-plan-retry');
    expect(plans.record.mock.calls[0]?.[0]).toBe(plans.record.mock.calls[1]?.[0]);
    expect(panel()?.textContent).toContain('places');
  });
  it('revokes an outstanding intent before an empty history response can record a stale plan', async () => {
    const plans = mount();
    const complete = delayedHistory(plans);
    await click('canvas-sql-compare');
    expect(panel()?.querySelector('[role=status]')).not.toBeNull();
    act(() => root.render(<div>Another model</div>));
    await act(async () => complete([]));
    expect(container.textContent).toBe('Another model');
    expect(plans.record).not.toHaveBeenCalled();
  });
});
