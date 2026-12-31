/** Exercise the same schema for the form, retained chains and selected-relation command. */
import { prepare, read, widened } from './canvasTypedFilter.test-support';
import { buildPostgresScalarCast, resolvePostgresFieldType } from '@dvt/postgres-projection';
import { decimalLiteralText } from '@dvt/substrait-analysis';
import { describe, expect, it } from 'vitest';
import {
  decodeDvtSubstraitSemanticDocument,
  encodeDvtSubstraitSemanticDocument,
} from './canvasDvtSubstraitSemanticDocument';
import { inspectFilterPredicate } from './canvasFilterCapabilities';
import { CanvasRelationAnalysisSession } from './canvasRelationAnalysisSession';
import { applySelectedRelationFilter } from './canvasSelectedRelationFilter';

describe('typed filter threshold', () => {
  it('recognises imported i32 to i64 widening and edits the existing filter in place', async () => {
    const { session, request, schema } = await prepare('bigint');
    const doc = await applySelectedRelationFilter(session, { ...request, value: '2' });
    read(session).rhs.value = widened(2);
    const opened = new CanvasRelationAnalysisSession('report');
    opened.receive(decodeDvtSubstraitSemanticDocument(encodeDvtSubstraitSemanticDocument(doc)));
    const { plan, condition } = read(opened);
    expect(inspectFilterPredicate(plan, condition, schema.fields)).toMatchObject({
      value: '2',
      operator: 'lte',
      dataType: 'i64',
    });
    const relationId = opened.rootId;
    const updated = await applySelectedRelationFilter(opened, {
      ...request,
      relationId,
      intent: 'edit',
      expectedRevision: opened.revision,
      value: '1',
    });
    expect(opened.rootId).toBe(relationId);
    expect(updated.sidecar.fields).toEqual(doc.sidecar.fields);
    expect(read(opened).rhs.value.rexType).toMatchObject({
      case: 'literal',
      value: { literalType: { case: 'i64', value: 1n } },
    });
    session.dispose();
    opened.dispose();
  });

  it('keeps a narrowing cast read-only at the command boundary', async () => {
    const { session, request, schema } = await prepare('bigint');
    await applySelectedRelationFilter(session, { ...request, value: '2' });
    const { plan, condition, rhs } = read(session);
    rhs.value = buildPostgresScalarCast(rhs.value, resolvePostgresFieldType('integer', false));
    expect(inspectFilterPredicate(plan, condition, schema.fields)).toBeNull();
    const expectedRevision = session.revision;
    await expect(
      applySelectedRelationFilter(session, {
        ...request,
        relationId: session.rootId,
        intent: 'edit',
        expectedRevision,
        value: '1',
      })
    ).rejects.toThrow();
    expect(session.revision).toBe(expectedRevision);
    session.dispose();
  });

  it.each([
    [
      'numeric(38,0)',
      '99999999999999999999999999999999999999',
      '99999999999999999999999999999999999999',
    ],
    ['numeric(9,3)', '-1234.5', '-1234.500'],
    ['numeric(5,5)', '0.00001', '0.00001'],
    ['numeric(4,2)', '0', '0.00'],
  ])('round-trips %s %s without a floating point conversion', async (dataType, value, expected) => {
    const { session, request, schema } = await prepare(dataType);
    await applySelectedRelationFilter(session, { ...request, value });
    const { plan, condition, rhs } = read(session);
    const rex = rhs.value.rexType;
    if (rex.case !== 'literal' || rex.value.literalType.case !== 'decimal')
      throw new Error('Expected decimal');
    const decimal = rex.value.literalType.value;
    expect(decimalLiteralText(decimal)).toBe(expected);
    expect(schema.fields[0]!.type.kind.value).toMatchObject({
      precision: decimal.precision,
      scale: decimal.scale,
    });
    expect(inspectFilterPredicate(plan, condition, schema.fields)).toMatchObject({
      value: expected,
      dataType: 'decimal',
    });
    session.dispose();
  });

  it.each(['100', '-100', '0.007', '1e2', '', 'NaN', '--2', '1.2.3'])(
    'rejects %s outside numeric(4,2) without modifying the draft',
    async (value) => {
      const { session, request } = await prepare('numeric(4,2)');
      await expect(applySelectedRelationFilter(session, { ...request, value })).rejects.toThrow();
      expect(session.revision).toBe(request.expectedRevision);
      session.dispose();
    }
  );
});
