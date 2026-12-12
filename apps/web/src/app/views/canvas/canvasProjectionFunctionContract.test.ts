import { describe, expect, it } from 'vitest';
import { create } from '@bufbuild/protobuf';
import {
  FunctionOptionSchema,
  type Expression_ScalarFunction,
  type ProjectRel,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { encodeDvtSubstraitPlanV1 } from '@dvt/contracts/substrait';
import {
  applyDvtSubstraitProjectionFunction,
  createDvtSubstraitProjectionDraft,
  createDvtSubstraitProjectionDraftFromTransform,
  decodeDvtSubstraitProjectionDocument,
  encodeDvtSubstraitProjectionDocument,
  inspectDvtSubstraitProjectionDraft,
  reorderDvtSubstraitProjectionOutputs,
  resolveDvtSubstraitColumnFunctions,
  type DvtSubstraitProjectionDraft,
  type DvtSubstraitProjectionInspection,
} from './canvasDvtSubstraitProjection';
import { createDvtSubstraitProjectionOutput } from './canvasLegacyProjectionOutput.test-support';
import { connectedOrdersProjectionDraft } from './canvasProjectionCommand.test-support';

function changeCustomerFunction(
  draft: DvtSubstraitProjectionDraft,
  name: string
): DvtSubstraitProjectionDraft {
  const capability = resolveDvtSubstraitColumnFunctions({
    dataTypes: ['text'],
    provider: 'postgres',
  }).find((item) => item.name === name);
  if (capability == null) throw new Error(`Expected admitted ${name} capability.`);
  return applyDvtSubstraitProjectionFunction(draft, {
    fieldId: 'output:customer',
    operandFieldIds: ['output:customer'],
    capabilityId: capability.capabilityId,
    alias: 'buyer',
    dataTypes: ['text'],
    provider: 'postgres',
  });
}

function readProject(draft: DvtSubstraitProjectionDraft): ProjectRel {
  const root = draft.plan.relations[0]!.relType;
  if (root.case !== 'root') throw new Error('Expected model root.');
  const project = root.value.input!.relType;
  if (project.case !== 'project') throw new Error('Expected projection root.');
  return project.value;
}

function readScalarFunction(draft: DvtSubstraitProjectionDraft): Expression_ScalarFunction {
  const expression = readProject(draft).expressions[0];
  if (expression?.rexType.case !== 'scalarFunction') {
    throw new Error('Expected one scalar function expression.');
  }
  return expression.rexType.value;
}

function readProjection(
  draft: DvtSubstraitProjectionDraft
): Extract<DvtSubstraitProjectionInspection, { ok: true }>['projection'] {
  const inspection = inspectDvtSubstraitProjectionDraft(draft);
  if (!inspection.ok) throw new Error('Expected admitted scalar projection.');
  return inspection.projection;
}

function shareCustomerExpression(draft: DvtSubstraitProjectionDraft): DvtSubstraitProjectionDraft {
  const sourceFieldId = readProjection(draft).outputs[1]!.sourceFieldId;
  if (sourceFieldId == null) throw new Error('Expected customer source lineage.');
  const emit = readProject(draft).common!.emitKind;
  if (emit.case !== 'emit') throw new Error('Expected projection output mapping.');
  emit.value.outputMapping[2] = emit.value.outputMapping[1]!;
  draft.sidecar.fields.find((field) => field.fieldId === 'output:amount')!.sourceFieldId =
    sourceFieldId;
  return draft;
}

describe('Canonical scalar authoring contract', () => {
  it('retains the declared nullability of a calculated output', () => {
    const projection = readProjection(
      changeCustomerFunction(connectedOrdersProjectionDraft(), 'upper')
    );
    expect(projection.outputs[1]).toMatchObject({ dataType: 'string', nullable: true });
  });

  it('reopens chained output edits with the same FieldIds, lineage and nullability', () => {
    const source = connectedOrdersProjectionDraft();
    const added = createDvtSubstraitProjectionOutput(source, {
      alias: 'channel',
      expression: { kind: 'string-literal', value: 'web' },
    });
    if (added.outcome !== 'applied') throw new Error('Expected the literal output.');
    const chained = createDvtSubstraitProjectionDraftFromTransform({
      source: changeCustomerFunction(added.draft, 'upper'),
      targetNodeId: 'target',
      outputs: [
        { fieldId: 'target:buyer', name: 'buyer', sourceFieldId: 'output:customer' },
        { fieldId: 'target:channel', name: 'channel', sourceFieldId: added.createdFieldId },
      ],
    });
    const reordered = reorderDvtSubstraitProjectionOutputs(chained, {
      fieldId: 'target:channel',
      targetFieldId: 'target:buyer',
      placement: 'before',
    });
    const saved = encodeDvtSubstraitProjectionDocument(reordered);
    expect(saved.semanticPlan).toEqual(encodeDvtSubstraitPlanV1(reordered.plan));
    const reopened = readProjection(decodeDvtSubstraitProjectionDocument(saved));
    expect(reopened.outputs).toMatchObject([
      { fieldId: 'target:channel', sourceFieldId: added.createdFieldId, nullable: false },
      { fieldId: 'target:buyer', sourceFieldId: 'output:customer', nullable: true },
    ]);
  });

  it('keeps the catalog type when reopening a numeric COALESCE', () => {
    const source = readProjection(connectedOrdersProjectionDraft()).source;
    const draft = createDvtSubstraitProjectionDraft({
      source: {
        ...source,
        nodeId: 'source',
        fields: ['order_id', 'fallback'].map((name) => ({ name, dataType: 'integer' })),
      },
      targetNodeId: 'target',
      outputs: [
        { fieldId: 'output:unified', name: 'unified', sourceFieldName: 'order_id' },
        { fieldId: 'output:primary', name: 'order_id', sourceFieldName: 'order_id' },
        { fieldId: 'output:fallback', name: 'fallback', sourceFieldName: 'fallback' },
      ],
    });
    const capability = resolveDvtSubstraitColumnFunctions({
      dataTypes: ['integer', 'integer'],
      provider: 'postgres',
    }).find((function_) => function_.name === 'coalesce');
    expect(capability).toBeDefined();
    const applied = applyDvtSubstraitProjectionFunction(draft, {
      fieldId: 'output:unified',
      capabilityId: capability!.capabilityId,
      alias: 'unified_order',
      operandFieldIds: ['output:primary', 'output:fallback'],
      dataTypes: ['integer', 'integer'],
      provider: 'postgres',
    });
    expect(applied).not.toBe(draft);
    const reopened = readProjection(
      decodeDvtSubstraitProjectionDocument(encodeDvtSubstraitProjectionDocument(applied))
    );
    expect(reopened.outputs[0]).toMatchObject({
      fieldId: 'output:unified',
      dataType: 'integer',
      nullable: true,
      scalarExpression: { kind: 'scalar-function', functionName: 'coalesce' },
    });
  });

  it('rejects false caller type claims against canonical Substrait source types', () => {
    const concat = resolveDvtSubstraitColumnFunctions({
      dataTypes: ['text', 'text'],
      provider: 'postgres',
    }).find((candidate) => candidate.name === 'concat');
    if (concat == null) throw new Error('Expected admitted CONCAT capability.');

    expect(
      createDvtSubstraitProjectionOutput(
        connectedOrdersProjectionDraft(),
        {
          alias: 'invalid_concat',
          expression: {
            kind: 'scalar-function',
            operandFieldIds: ['output:order_id', 'output:amount'],
            capabilityId: concat.capabilityId,
          },
        },
        { inputDataTypes: ['text', 'text'], provider: 'postgres' }
      ).outcome
    ).toBe('rejected');
  });
  it('projects only admitted scalar functions compatible with the field type and target', () => {
    const textFunctions = resolveDvtSubstraitColumnFunctions({
      dataTypes: ['text'],
      provider: 'postgres',
    });

    expect(textFunctions.map((item) => item.name)).toEqual([
      'is_not_null',
      'is_null',
      'lower',
      'trim',
      'upper',
    ]);
    expect(
      textFunctions.filter((item) => item.category === 'text').map((item) => item.name)
    ).toEqual(['lower', 'trim', 'upper']);
    expect(
      textFunctions
        .filter((item) => item.category === 'boolean')
        .every((item) => item.outputType.kind.case === 'bool')
    ).toBe(true);
    expect(textFunctions.every((item) => item.capabilityId.includes('scalar-function'))).toBe(true);
    expect(
      resolveDvtSubstraitColumnFunctions({ dataType: 'integer', provider: 'postgres' }).map(
        (item) => item.name
      )
    ).toEqual(['is_not_null', 'is_null']);
    expect(
      resolveDvtSubstraitColumnFunctions({ dataType: 'numeric', provider: 'postgres' })
    ).toEqual([]);
    expect(resolveDvtSubstraitColumnFunctions({ dataType: 'text', provider: 'duckdb' })).toEqual(
      []
    );
  });
  it('rejects scalar functions whose return type or behavioral options exceed the profile', () => {
    const invalidReturnType = changeCustomerFunction(connectedOrdersProjectionDraft(), 'trim');
    readScalarFunction(invalidReturnType).outputType = undefined;
    expect(inspectDvtSubstraitProjectionDraft(invalidReturnType)).toEqual({ ok: false });

    const unsupportedOptions = changeCustomerFunction(connectedOrdersProjectionDraft(), 'trim');
    readScalarFunction(unsupportedOptions).options.push(
      create(FunctionOptionSchema, { name: 'unsupported', preference: ['enabled'] })
    );
    expect(inspectDvtSubstraitProjectionDraft(unsupportedOptions)).toEqual({ ok: false });
  });
  it('applies a function only to the selected output when expressions are shared', () => {
    const withTrim = changeCustomerFunction(connectedOrdersProjectionDraft(), 'trim');
    const sharedTrim = shareCustomerExpression(withTrim);
    expect(inspectDvtSubstraitProjectionDraft(sharedTrim).ok).toBe(true);

    const { outputs } = readProjection(changeCustomerFunction(sharedTrim, 'upper'));
    expect(outputs[1]?.operations).toEqual(['trim', 'upper']);
    expect(outputs[2]?.operations).toEqual(['trim']);
  });
});
