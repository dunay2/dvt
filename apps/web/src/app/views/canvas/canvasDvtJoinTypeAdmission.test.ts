import { describe, expect, it, vi } from 'vitest';
import { DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1 } from '@dvt/contracts';
import {
  canComparePostgresFields,
  compileModelSqlSource,
  pgColumnRef,
  pgComparison,
  pgRangeVar,
  projectSubstraitToPostgresSql,
  resolvePostgresFieldType,
  type ModelSqlSourceContext,
} from '@dvt/postgres-projection';

import {
  resolveCanvasDvtJoinDataType,
  resolveCanvasDvtJoinFieldPair,
} from './canvasDvtJoinTypeAdmission';
import { joinPairChoices } from './join-condition/joinPairConversion';
import { compileDerivedOutputFormula } from './canvasDerivedOutputFormula';
import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';
import { create } from '@bufbuild/protobuf';
import { PlanSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { readCanvasCompositionOperand } from './canvasCompositionOperands';
import { unmatchedJoinInputs } from './canvasStagedJoinInputs';

describe('Canvas DVT JOIN type admission', () => {
  it('uses the same catalogue for Canvas, SQL source and a preconstructed plan', async () => {
    const type = resolvePostgresFieldType('integer', false);
    const key = { name: 'id', joinDataType: 'i32' as const, type };
    const scope: ModelSqlSourceContext = {
      inputs: [
        {
          nodeId: 'orders',
          sqlName: 'orders',
          columns: [{ id: 'id', name: 'id', type }],
          source: {
            names: ['public', 'orders'],
            sourceRef: {
              schemaVersion: 'connected-source-ref.v1',
              connectionRef: {
                schemaVersion: 'connection-ref.v1',
                connectionId: 'warehouse',
                provider: 'postgres',
              },
              sourceObjectId: 'orders',
            },
          },
        },
      ],
    };
    const column = pgColumnRef('id');
    const query = {
      SelectStmt: {
        targetList: [{ ResTarget: { val: column } }],
        fromClause: [pgRangeVar({ table: 'orders' })],
        whereClause: pgComparison('=', column, column),
      },
    };
    const compile = (): ReturnType<typeof compileModelSqlSource>['document'] =>
      compileModelSqlSource(query, scope).document;
    const document = compile();
    const operand = readCanvasCompositionOperand(document);
    const blocker = (): ReturnType<typeof unmatchedJoinInputs>['reason'] =>
      unmatchedJoinInputs([operand, operand], []).reason;
    expect(await projectSubstraitToPostgresSql(document)).toHaveProperty('sql');
    expect(canComparePostgresFields(type, type)).toBe(true);
    expect(resolveCanvasDvtJoinFieldPair([key], [key])).not.toBeNull();
    const entries = DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries;
    const remaining = entries.filter(
      (entry) =>
        !(
          entry.kind === 'standard' &&
          entry.identity.sourceKind === 'simple-extension' &&
          entry.identity.urn === 'extension:io.substrait:functions_comparison' &&
          entry.identity.name === 'equal'
        )
    );
    expect(remaining).toHaveLength(entries.length - 1);
    const catalog = vi
      .spyOn(entries, 'find')
      .mockImplementation((predicate) => remaining.find(predicate));
    try {
      expect(canComparePostgresFields(type, type)).toBe(false);
      expect(resolveCanvasDvtJoinFieldPair([key], [key])).toBeNull();
      expect(blocker()).toBe('incompatible-fields');
      expect(compile).toThrow(/outside the admitted Model profile/);
      await expect(projectSubstraitToPostgresSql(document)).rejects.toThrow(
        /no admitted PostgreSQL binding/
      );
    } finally {
      catalog.mockRestore();
    }
    expect(resolveCanvasDvtJoinFieldPair([key], [key])).not.toBeNull();
    expect(blocker()).toBe('choose-join-fields');
  });

  it('offers both explicit decimal casts and compiles the chosen operand in the formula editor', () => {
    const fields = ['numeric(10,2)', 'numeric(12,2)'].map((dataType, index) => ({
      name: index === 0 ? 'amount' : 'total',
      fieldId: String(index),
      dataType,
      joinDataType: 'decimal' as const,
      expression: dvtSubstraitExpression.field(index),
    }));
    expect(resolveCanvasDvtJoinFieldPair([fields[0]!], [fields[1]!])).toBeNull();
    const choices = joinPairChoices(fields[0], fields[1], 'postgres');
    expect(choices.map(({ side, type }) => [side, type])).toEqual([
      [0, 'numeric(12,2)'],
      [1, 'numeric(10,2)'],
    ]);
    for (const choice of choices) {
      const result = compileDerivedOutputFormula({
        formula: choice.formula,
        fields,
        provider: 'postgres',
        plan: create(PlanSchema),
        allowColumnCast: true,
      });
      expect(result.mayRejectValue).toBe(choice.side === 1);
      expect(result.expression.rexType.case).toBe('scalarFunction');
    }
  });
  it('prefers a later same-name compatible pair over the first compatible fields', () => {
    const left = [
      { name: 'client_id', joinDataType: 'string' as const },
      { name: 'order_id', joinDataType: 'i64' as const },
    ];
    const right = [
      { name: 'description', joinDataType: 'string' as const },
      { name: 'order_id', joinDataType: 'i64' as const },
    ];
    expect(resolveCanvasDvtJoinFieldPair(left, right)).toEqual({ left: left[1], right: right[1] });
  });

  it('requires an admitted name match as well as comparable types', () => {
    const left = [
      { name: 'id', joinDataType: 'string' as const },
      { name: 'order_id', joinDataType: 'i64' as const },
    ];
    const right = [{ name: 'id', joinDataType: 'i64' as const }];
    expect(resolveCanvasDvtJoinFieldPair(left, right)).toBeNull();
  });

  it('keeps duplicate exact field names pending regardless of input order', () => {
    const left = [
      { name: 'ORDER_ID', joinDataType: 'string' as const },
      { name: 'order_id', joinDataType: 'string' as const, input: 'first' },
      { name: 'order_id', joinDataType: 'string' as const, input: 'second' },
    ];
    const right = [{ name: 'order_id', joinDataType: 'string' as const }];
    expect(resolveCanvasDvtJoinFieldPair(left, right)).toBeNull();
    expect(resolveCanvasDvtJoinFieldPair(right, [...left].reverse())).toBeNull();
  });

  it.each([
    [
      ['customer_id', 'account_id'],
      ['account_id', 'customer_id'],
    ],
    [['customer-ID', 'Customer Id'], ['customer_id']],
    [['idAccount', 'account_id'], ['account']],
    [['customer_id'], ['store_id']],
  ])(
    'leaves competing aliases and unrelated integer keys for explicit selection',
    (left, right) => {
      const asField = (name: string): { name: string; joinDataType: 'i32' } => ({
        name,
        joinDataType: 'i32',
      });
      expect(resolveCanvasDvtJoinFieldPair(left.map(asField), right.map(asField))).toBeNull();
    }
  );

  it.each([
    ['Customer-ID', 'customer_id'],
    ['IDCustomer', 'customer-id'],
    ['customerId', 'customer'],
    ['id_order', 'orderid'],
  ])('suggests %s = %s before unrelated fields with the same type', (alias, name) => {
    const left = [
      { name: 'other', joinDataType: 'i64' as const },
      { name: alias, joinDataType: 'i64' as const },
    ];
    const right = [{ name, joinDataType: 'i64' as const }];
    expect(resolveCanvasDvtJoinFieldPair(left, right)).toEqual({ left: left[1], right: right[0] });
  });

  it('returns no pair for missing, unknown or incompatible types', () => {
    const left = [{ name: 'id', joinDataType: 'i64' as const }];
    expect(resolveCanvasDvtJoinFieldPair(left, [])).toBeNull();
    expect(resolveCanvasDvtJoinFieldPair([], left)).toBeNull();
    expect(
      resolveCanvasDvtJoinFieldPair(left, [{ name: 'id', joinDataType: 'string' }])
    ).toBeNull();
    expect(
      resolveCanvasDvtJoinFieldPair(
        [{ name: 'id', joinDataType: null }],
        [{ name: 'id', joinDataType: null }]
      )
    ).toBeNull();
  });

  it.each([
    ['text', 'string'],
    ['character varying', 'string'],
    ['boolean', 'bool'],
    ['int8', 'i64'],
    ['integer', 'i32'],
    ['date', 'date'],
    ['numeric(10,2)', 'decimal'],
    ['character(8)', 'fixedChar'],
    ['timestamp(5) without time zone', 'precisionTimestamp'],
    ['double precision', 'fp64'],
    ['timestamp with time zone', 'precisionTimestampTz'],
  ] as const)('maps %s to the existing canonical %s type', (physical, canonical) => {
    expect(resolveCanvasDvtJoinDataType(physical)).toBe(canonical);
  });

  it.each(['numeric', 'jsonb', 'unknown'])('fails closed for the unbound %s type', (physical) => {
    expect(resolveCanvasDvtJoinDataType(physical)).toBeNull();
  });
});
