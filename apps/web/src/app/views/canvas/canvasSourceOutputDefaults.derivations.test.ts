import { assert, describe, expect, it } from 'vitest';
import { initializeCanvasSourceOutputs } from './canvasSourceOutputDefaults';
import { CanvasRelationAnalysisSession } from './canvasRelationAnalysisSession';
import { source } from './canvasRelationalOperator.test-support';
import type { SubstraitDocument, SubstraitRelationIndex } from '@dvt/substrait-analysis';
import { createSourceSet } from './canvasSourceSet';
import { applySelectedRelationAggregate } from './canvasSelectedRelationAggregate';
import { connectedNamesProjectionDraft } from './canvasProjectionCommand.test-support';
import { applySelectedRelationDerivedOutput } from './canvasSelectedRelationDerivedOutput';
import { documentIndex, pending } from './canvasSourceOutputDefaults.test-support';

function expectReadAndProjectExpressions(
  before: SubstraitRelationIndex,
  after: SubstraitRelationIndex
): void {
  for (const [id, entry] of before.relations) {
    const actual = after.relations.get(id)!;
    if (entry.relation.relType.case === 'read') expect(actual.relation).toEqual(entry.relation);
    if (entry.relation.relType.case !== 'project') continue;
    assert(actual.relation.relType.case === 'project', 'Expected retained Project.');
    expect(actual.relation.relType.value.expressions).toEqual(
      entry.relation.relType.value.expressions
    );
  }
}

function expectDerivedFieldIdentity(document: SubstraitDocument, updated: SubstraitDocument): void {
  for (const alias of ['upper_name', 'identity_copy']) {
    const definition = document.sidecar.fields.find((field) => field.displayName === alias)!;
    const actual = updated.sidecar.fields.find((field) => field.fieldId === definition.fieldId);
    expect(actual).toMatchObject({
      fieldId: definition.fieldId,
      displayName: alias,
    });
    expect(actual?.sourceFieldId).toBe(definition.sourceFieldId);
    expect(actual?.operandFieldIds).toEqual(definition.operandFieldIds);
  }
}

describe('calculated and shared outputs with source preferences', () => {
  it.each([
    { kind: 'set', preference: 'empty' },
    { kind: 'set', preference: 'partial' },
    { kind: 'set', preference: 'complete' },
    { kind: 'aggregate', preference: 'empty' },
    { kind: 'aggregate', preference: 'partial' },
    { kind: 'aggregate', preference: 'complete' },
  ] as const)(
    'retains $kind output when initializing a $preference Source preference',
    async ({ kind, preference }) => {
      const preparation = new CanvasRelationAnalysisSession('shared-output-preparation');
      try {
        let document: SubstraitDocument;
        if (kind === 'set')
          document = createSourceSet({
            inputs: [source('left'), source('right')],
            targetNodeId: 'model',
          });
        else {
          preparation.receive(connectedNamesProjectionDraft());
          const input = await preparation.query(null);
          document = await applySelectedRelationAggregate(preparation, {
            relationId: preparation.rootId,
            expectedRevision: preparation.revision,
            intent: 'insert',
            fieldId: input.bindings[0]!.fieldId,
            alias: 'population',
          });
        }
        const before = documentIndex(document);
        const read = [...before.relations.values()].find(
          (entry) => entry.relation.relType.case === 'read'
        )!;
        const selected =
          preference === 'complete'
            ? read.fields
                .filter((field) => field.parentFieldId == null)
                .map((field) => field.fieldId)
            : preference === 'partial'
              ? [read.fields[0]!.fieldId]
              : [];
        const sources = [pending(read, selected)];
        const snapshot = globalThis.structuredClone({ document, sources });
        if (preference === 'complete') {
          const initialized = await initializeCanvasSourceOutputs({ document, sources });
          expect(initialized.document).toBe(document);
          expect(initialized.consumedIds).toEqual([read.binding.relationId]);
        } else {
          await expect(initializeCanvasSourceOutputs({ document, sources })).rejects.toThrow(
            'independent direct contribution'
          );
        }
        expect({ document, sources }).toEqual(snapshot);
        expect(sources[0]!.initialOutputFieldIds).toEqual(selected);
      } finally {
        preparation.dispose();
      }
    }
  );

  it('preserves scalar and identity-copy definitions when excluding their forwarded Source field', async () => {
    const preparation = new CanvasRelationAnalysisSession('calculation-default-preparation');
    try {
      preparation.receive(connectedNamesProjectionDraft());
      await applySelectedRelationDerivedOutput(preparation, {
        relationId: preparation.rootId,
        expectedRevision: preparation.revision,
        intent: 'edit',
        alias: 'upper_name',
        formula: 'UPPER(first_name)',
      });
      const document = await applySelectedRelationDerivedOutput(preparation, {
        relationId: preparation.rootId,
        expectedRevision: preparation.revision,
        intent: 'edit',
        alias: 'identity_copy',
        formula: 'first_name',
      });
      const before = documentIndex(document);
      const read = [...before.relations.values()].find(
        (entry) => entry.relation.relType.case === 'read'
      )!;
      const kept = read.fields.find((field) => field.displayName === 'last_name')!;
      const result = await initializeCanvasSourceOutputs({
        document,
        sources: [pending(read, [kept.fieldId])],
      });
      const after = documentIndex(result.document);
      const oracle = new CanvasRelationAnalysisSession('calculation-default-oracle');
      try {
        oracle.receive(result.document);
        expect((await oracle.query(null)).bindings.map((field) => field.displayName)).toEqual([
          'last_name',
          'upper_name',
          'identity_copy',
        ]);
        expectReadAndProjectExpressions(before, after);
        expectDerivedFieldIdentity(document, result.document);
      } finally {
        oracle.dispose();
      }
    } finally {
      preparation.dispose();
    }
  });
});
