// @vitest-environment jsdom
/** Bind a single native command to a fresh project without losing the user's graph selection. */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { createCanvasExecutionSelectionIntent } from '../../types/canvasExecutionSelection';
import { DbtResourceEvidence } from '../runs/DbtResourceEvidence';
import { dbtEvidenceCopy } from '../runs/dbtStepEvidenceCopy';
import { dbtModelProjection as projection } from './canvasDbtModelReference.test-fixtures';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';
import { DbtFileCommandBar } from './DbtFileCommandBar';
import {
  buildDbtProjectFileExecutionDraftSignature,
  buildDbtProjectFileExecutionStrategy,
  buildDbtProjectFilePreviewProvenance,
  isDbtProjectFilePreviewProvenanceCurrent,
} from './dbtProjectFileExecutionStrategy';
import { useDbtFileCommand } from './useDbtFileCommand';

const model = projection.nodes[0]!;
const id = model.uniqueId;
const selectionIntent = createCanvasExecutionSelectionIntent([id]);
const source = {
  ...model,
  uniqueId: 'source.demo.raw.orders',
  resourceType: 'source' as const,
  sourceName: 'raw',
  name: 'orders',
  sourceLocation: { schema: 'raw' },
  freshnessEnabled: true as const,
  originalFilePath: 'models/checks.yml',
};
const project = {
  ...projection,
  nodes: [
    model,
    source,
    { ...source, uniqueId: 'source.demo.raw.untracked', freshnessEnabled: undefined },
  ],
};
const input = {
  projection: project,
  workspaceNodeIds: project.nodes.map((n) => n.uniqueId),
  selectionIntent,
  environment: 'dev',
};
const copy = resolveCanvasViewCopy('es');

function CommandTest({ environment }: Readonly<{ environment: string }>): JSX.Element {
  const { bar, intent, blocked } = useDbtFileCommand({ ...input, environment });
  return (
    <section data-blocked={blocked} data-selection={intent.nodeIds.join(',')}>
      <DbtFileCommandBar bar={bar} copy={copy} />
    </section>
  );
}

function choose(host: HTMLElement, field: string, value: string): void {
  const item = host.querySelector<HTMLSelectElement>('[data-slot="' + field + '"]')!;
  act(() => {
    item.value = value;
    item.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

it('keeps command targets scoped, prevents implicit writes and restores graph selection', () => {
  const host = document.createElement('div');
  const root = createRoot(host);
  const mount = (environment: string): void =>
    act(() => {
      root.render(<CommandTest environment={environment} />);
    });
  try {
    mount('dev');
    const current = host.querySelector('section')!.dataset;
    expect(current.selection).toBe(id);
    choose(host, 'dbt-file-command', 'source freshness');
    expect(current.blocked).toBe('true');
    expect(current.selection).toBe('');
    expect(
      [...host.querySelectorAll<HTMLOptionElement>('[data-slot="dbt-file-target"] option')].map(
        (o) => o.value
      )
    ).toEqual(['', source.uniqueId]);
    choose(host, 'dbt-file-target', source.uniqueId);
    expect(current.selection).toBe(source.uniqueId);
    expect(current.blocked).toBe('false');
    mount('qa');
    expect(current.blocked).toBe('true');
    choose(host, 'dbt-file-command', 'build');
    expect(current.blocked).toBe('true');
    choose(host, 'dbt-file-target', id);
    expect(current.blocked).toBe('false');
    choose(host, 'dbt-file-command', 'docs generate');
    expect(current.blocked).toBe('true');
    choose(host, 'dbt-file-command', 'workspace');
    expect(current.selection).toBe(id);
    expect(current.blocked).toBe('false');
  } finally {
    act(() => root.unmount());
  }
});

it('shows a selection blocker next to the file command, including the affected resource', () => {
  const reason = 'PostgreSQL no puede ejecutar el modelo Python «model.demo.score».';
  const markup = renderToStaticMarkup(
    <DbtFileCommandBar
      bar={{
        mode: 'build',
        targets: [id],
        resourceId: id,
        changeMode: () => undefined,
        chooseResource: () => undefined,
        blockedReason: reason,
      }}
      copy={copy}
    />
  );
  const host = document.createElement('div');
  host.innerHTML = markup;
  expect(host.querySelector('[role="status"]')?.textContent).toBe(reason);
});

it('binds the command to preview identity even with the same model and revision', () => {
  const build = buildDbtProjectFileExecutionStrategy(project, { command: 'build', resourceId: id });
  const docs = buildDbtProjectFileExecutionStrategy(project, {
    command: 'docs generate',
    resourceId: id,
  });
  if (build.kind !== 'dbt_project_file_preview' || docs.kind !== 'dbt_project_file_preview')
    throw new Error('No preview');
  const original = buildDbtProjectFilePreviewProvenance(build, [id]);
  expect(original.operation).toEqual({ command: 'build', resourceId: id });
  expect(isDbtProjectFilePreviewProvenanceCurrent(build, [id], original)).toBe(true);
  expect(isDbtProjectFilePreviewProvenanceCurrent(docs, [id], original)).toBe(false);
  expect(buildDbtProjectFileExecutionDraftSignature(build, 'same')).not.toBe(
    buildDbtProjectFileExecutionDraftSignature(docs, 'same')
  );
});

describe('historical resource diagnostics', () => {
  it('distinguishes source age from duration and shows the observation times', () => {
    const sourceAge = {
      loadedAt: '2026-12-10T12:23:00Z',
      checkedAt: '2026-12-10T12:24:00Z',
      ageSeconds: 60,
    };
    const view = renderToStaticMarkup(
      <DbtResourceEvidence observations={{ sourceAge }} copy={dbtEvidenceCopy.es} />
    );
    expect(view).toContain('60 s');
    expect(view).toContain(sourceAge.loadedAt);
    expect(view).toContain(sourceAge.checkedAt);
  });
  it('presents physical columns, coverage and a count for fields withheld from the preview', () => {
    const catalog = {
      documented: true,
      documentedColumns: 1,
      columnCount: 3,
      columns: [{ name: 'units', type: 'integer' }],
    };
    const view = renderToStaticMarkup(
      <DbtResourceEvidence observations={{ catalog }} copy={dbtEvidenceCopy.en} />
    );
    expect(view).toContain('1 / 3');
    expect(view).toContain('units');
    expect(view).toContain('integer');
    expect(view).toContain('2');
  });
});
