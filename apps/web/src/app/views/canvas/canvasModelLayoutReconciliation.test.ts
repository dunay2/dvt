/** SQL regeneration transfers presentation only when canonical correspondence is unique. */
import { describe, expect, it } from 'vitest';
import {
  compileModelSqlSource,
  pgColumnRef,
  pgComparison,
  pgQualifiedColumnRef,
  pgRangeSubselect,
  pgRangeVar,
  sourceFieldType,
  type ModelSqlSourceContext,
  type PostgresAstNode,
} from '@dvt/postgres-projection';
import {
  deriveSubstraitSchemas,
  type IndexedRelation,
  type SubstraitDocument,
} from '@dvt/substrait-analysis';
import {
  captureCanvasModelLayout,
  reconcileCanvasModelLayout,
} from './canvasModelLayoutReconciliation';
import { buildCanvasRelationalTreeRelation } from './canvasRelationalTreeRelationProjection';
import { CanvasRelationAnalysisSession } from './canvasRelationAnalysisSession';
import { projectCanvasStagedDocument } from './canvasStagedOperationDocument';
import { projectSemanticWorkbenchRelations } from './semanticWorkbenchRelations';
import {
  CANVAS_RELATIONAL_OUTPUT_POSITION_ID,
  layoutCanvasRelationalTree,
} from './canvasRelationalTreeGeometry';

const input: ModelSqlSourceContext['inputs'][number] = {
  nodeId: 'orders',
  sqlName: 'orders',
  columns: ['id', 'country'].map((name) => ({
    id: name,
    name,
    type: sourceFieldType('string', true),
  })),
  source: {
    names: ['public', 'orders'],
    sourceRef: {
      schemaVersion: 'connected-source-ref.v1',
      connectionRef: {
        schemaVersion: 'connection-ref.v1',
        provider: 'postgres',
        connectionId: 'warehouse',
      },
      sourceObjectId: 'public.orders',
    },
  },
};

function generate(
  column: string,
  currentDocument?: SubstraitDocument,
  alias?: string
): SubstraitDocument {
  const retainedRead =
    currentDocument == null
      ? undefined
      : [...deriveSubstraitSchemas(currentDocument).index.relations.values()].find(
          (entry) => entry.relation.relType.case === 'read'
        );
  const ast: PostgresAstNode = {
    SelectStmt: {
      op: 'SETOP_NONE',
      targetList: [{ ResTarget: { val: pgColumnRef(column), ...(alias ? { name: alias } : {}) } }],
      fromClause: [pgRangeVar({ table: 'orders' })],
    },
  };
  return compileModelSqlSource(ast, { inputs: [{ ...input, retainedRead }], currentDocument })
    .document;
}

function branchJoin(columns: readonly [string, string]): SubstraitDocument {
  const branch = (column: string, alias: string): PostgresAstNode =>
    pgRangeSubselect(
      {
        SelectStmt: {
          op: 'SETOP_NONE',
          targetList: [{ ResTarget: { val: pgColumnRef(column) } }],
          fromClause: [pgRangeVar({ table: 'orders' })],
        },
      },
      alias
    );
  return compileModelSqlSource(
    {
      SelectStmt: {
        op: 'SETOP_NONE',
        targetList: [
          { ResTarget: { val: pgQualifiedColumnRef('a', columns[0]), name: 'left_value' } },
          { ResTarget: { val: pgQualifiedColumnRef('b', columns[1]), name: 'right_value' } },
        ],
        fromClause: [
          {
            JoinExpr: {
              jointype: 'JOIN_INNER',
              larg: branch(columns[0], 'a'),
              rarg: branch(columns[1], 'b'),
              quals: pgComparison(
                '=',
                pgQualifiedColumnRef('a', columns[0]),
                pgQualifiedColumnRef('b', columns[1])
              ),
            },
          },
        ],
      },
    },
    { inputs: [input] }
  ).document;
}

describe('canonical Model layout correspondence', () => {
  it('does not promote automatic cards or Output into anchors during an ordinary document transition', () => {
    const old = generate('id');
    const next = generate('country', old);
    const positions = new Map<string, { x: number; y: number }>();
    const result = reconcileCanvasModelLayout(old, next, positions);
    expect(result.size).toBe(0);
    expect(positions.size).toBe(0);
  });

  it('transfers only explicitly settled entries and leaves an automatic Output free to reflow', () => {
    const old = generate('id');
    const next = generate('country', old);
    const readId = deriveSubstraitSchemas(old).index.postorder[0]!;
    const position = { x: -200, y: 80 };
    const result = reconcileCanvasModelLayout(old, next, new Map([[readId, position]]));
    expect([...result]).toEqual([[readId, position]]);
    expect(result.has(CANVAS_RELATIONAL_OUTPUT_POSITION_ID)).toBe(false);
  });

  it('captures compact placement explicitly for an accepted SQL-generated document', () => {
    const old = generate('id');
    const next = generate('id', old);
    expect(next).toBe(old);
    const captured = captureCanvasModelLayout(old, new Map());
    const result = reconcileCanvasModelLayout(old, next, captured);
    expect(captured.size).toBe(3);
    expect(result.size).toBe(captured.size);
    expect(result.get(CANVAS_RELATIONAL_OUTPUT_POSITION_ID)).toEqual(
      captured.get(CANVAS_RELATIONAL_OUTPUT_POSITION_ID)
    );
    const oldRoot = deriveSubstraitSchemas(old).index.rootId;
    const nextRoot = deriveSubstraitSchemas(next).index.rootId;
    expect(result.get(nextRoot)).toEqual(captured.get(oldRoot));
  });

  it('keeps exact input, regenerated operation and Output world coordinates without rewriting either document', () => {
    const old = generate('id');
    const next = generate('id', old, 'order_id');
    const oldIndex = deriveSubstraitSchemas(old).index;
    const nextIndex = deriveSubstraitSchemas(next).index;
    expect(nextIndex.rootId).not.toBe(oldIndex.rootId);
    const readId = oldIndex.postorder[0]!;
    const positions = new Map([
      [readId, { x: -400, y: 250 }],
      [oldIndex.rootId, { x: 700, y: -100 }],
      [CANVAS_RELATIONAL_OUTPUT_POSITION_ID, { x: 1200, y: 500 }],
    ]);
    const before = structuredClone({ old, next, positions });
    const result = reconcileCanvasModelLayout(old, next, positions);
    expect(result.get(readId)).toEqual(positions.get(readId));
    expect(result.get(nextIndex.rootId)).toEqual(positions.get(oldIndex.rootId));
    expect(result.get(CANVAS_RELATIONAL_OUTPUT_POSITION_ID)).toEqual(
      positions.get(CANVAS_RELATIONAL_OUTPUT_POSITION_ID)
    );
    expect(result.has(oldIndex.rootId)).toBe(false);
    const third = generate('id', next);
    const thirdRoot = deriveSubstraitSchemas(third).index.rootId;
    const repeated = reconcileCanvasModelLayout(next, third, result);
    expect(repeated.get(thirdRoot)).toEqual(positions.get(oldIndex.rootId));
    expect(repeated.has(nextIndex.rootId)).toBe(false);
    expect(repeated.size).toBe(result.size);
    expect({ old, next, positions }).toEqual(before);
  });

  it('retains the unique projection when only a SQL display alias changes', () => {
    const initial = generate('country');
    const changed = generate('country', initial, 'region');
    const previous = deriveSubstraitSchemas(initial).index;
    const target = deriveSubstraitSchemas(changed).index;
    expect(target.rootId).not.toEqual(previous.rootId);
    expect(target.relations.get(target.rootId)?.fields[0]?.displayName).toBe('region');
    const position = { x: 362, y: 81 };
    const layout = reconcileCanvasModelLayout(
      initial,
      changed,
      new Map([[previous.rootId, position]])
    );
    expect(layout.get(target.rootId)).toEqual(position);
  });

  it('does not give a changed operation the prior operation coordinates by class, label or ordinal', () => {
    const old = generate('id');
    const next = generate('country', old);
    const oldRoot = deriveSubstraitSchemas(old).index.rootId;
    const nextRoot = deriveSubstraitSchemas(next).index.rootId;
    const result = reconcileCanvasModelLayout(
      old,
      next,
      new Map([
        [oldRoot, { x: 900, y: -200 }],
        ['rel:old-digest:root', { x: 40, y: 80 }],
      ])
    );
    expect(result.has(nextRoot)).toBe(false);
    expect(result.has(oldRoot)).toBe(false);
    expect(result.has('rel:old-digest:root')).toBe(false);
  });

  it('follows two distinct operations of the same class when branches are reordered, rather than swapping by index', () => {
    const old = branchJoin(['id', 'country']);
    const next = branchJoin(['country', 'id']);
    const projects = (document: SubstraitDocument): IndexedRelation[] =>
      [...deriveSubstraitSchemas(document).index.relations.values()].filter(
        (entry) => entry.relation.relType.case === 'project' && entry.fields.length === 1
      );
    const previous = projects(old);
    expect(previous).toHaveLength(2);
    const positions = new Map(
      previous.map((entry, ordinal) => [entry.binding.relationId, { x: 500, y: ordinal * 300 }])
    );
    const result = reconcileCanvasModelLayout(old, next, positions);
    for (const entry of projects(next)) {
      const corresponding = previous.find(
        (candidate) => candidate.fields[0]!.displayName === entry.fields[0]!.displayName
      )!;
      expect(result.get(entry.binding.relationId)).toEqual(
        positions.get(corresponding.binding.relationId)
      );
    }
  });

  it('does not transfer ambiguous duplicate operation or self-join input positions', () => {
    const old = branchJoin(['id', 'id']);
    const next = branchJoin(['id', 'id']);
    const oldIndex = deriveSubstraitSchemas(old).index;
    const nextIndex = deriveSubstraitSchemas(next).index;
    const positions = new Map(
      oldIndex.postorder.map((id, ordinal) => [id, { x: 500, y: ordinal * 300 }])
    );
    const result = reconcileCanvasModelLayout(old, next, positions);
    for (const entry of nextIndex.relations.values()) {
      if (entry.relation.relType.case === 'read')
        expect(result.has(entry.binding.relationId)).toBe(false);
      if (entry.relation.relType.case === 'project' && entry.fields.length === 1)
        expect(result.has(entry.binding.relationId)).toBe(false);
    }
  });
});

function sharedSales(whereClause?: PostgresAstNode): SubstraitDocument {
  const ctequery = {
    SelectStmt: {
      op: 'SETOP_NONE',
      targetList: [{ ResTarget: { val: pgColumnRef('id') } }],
      fromClause: [pgRangeVar({ table: 'orders' })],
    },
  };
  const { document } = compileModelSqlSource(
    {
      SelectStmt: {
        op: 'SETOP_NONE',
        withClause: {
          ctes: [
            {
              CommonTableExpr: {
                ctename: 'sales',
                ctematerialized: 'CTEMaterializeDefault',
                ctequery,
              },
            },
          ],
        },
        targetList: [{ ResTarget: { val: pgQualifiedColumnRef('a', 'id') } }],
        ...(whereClause == null ? {} : { whereClause }),
        fromClause: ['a', 'b'].map((alias) => pgRangeVar({ table: 'sales', alias })),
      },
    },
    { inputs: [input] }
  );
  return document;
}

it.each([
  ['a', 'b', 'L.id = R.id'],
  ['b', 'a', 'R.id = L.id'],
])('distinguishes %s and %s in both filter views', (left, right, expected) => {
  const predicate = pgComparison(
    '=',
    pgQualifiedColumnRef(left, 'id'),
    pgQualifiedColumnRef(right, 'id')
  );
  const document = sharedSales(predicate);
  const { index } = deriveSubstraitSchemas(document);
  const tree = buildCanvasRelationalTreeRelation(
    { index, digest: document.sidecar.semanticPlanSha256 },
    document.plan
  );
  const filter = layoutCanvasRelationalTree(tree).nodes.find((n) => n.node.operator === 'filter');
  const graph = projectSemanticWorkbenchRelations(
    document,
    index.relations.get(index.rootId)!.relation,
    'model'
  );
  expect(filter?.node.predicateSummary).toBe(expected);
  expect(graph.nodes.find((n) => n.data.relationKind === 'filter')?.data.expression).toBe(expected);
});

it('locates the shared Transform and its Read across a switch to an ordinary model', () => {
  const session = new CanvasRelationAnalysisSession('shared-selection');
  const shared = sharedSales();
  try {
    for (const document of [shared, generate('country'), sharedSales()]) {
      session.receive(document);
      const { index } = deriveSubstraitSchemas(document);
      for (const [id, entry] of index.relations) {
        expect(session.locate(id, session.revision).relation).toBe(entry.relation);
      }
    }
  } finally {
    session.dispose();
  }
});

it('keeps the shared definition when opening either CTE occurrence or the whole model for editing', () => {
  const document = sharedSales();
  const { index } = deriveSubstraitSchemas(document);
  const references = [...index.relations.values()].filter(
    (entry) => entry.relation.relType.case === 'reference'
  );
  expect(references).toHaveLength(2);
  for (const { binding, inputs, fields } of references) {
    const branch = projectCanvasStagedDocument(document, binding.relationId)!;
    const { index: staged } = deriveSubstraitSchemas(branch);
    expect(staged.rootId).toBe(binding.relationId);
    expect(staged.relations.get(staged.rootId)).toMatchObject({ inputs, fields });
    expect(staged.relations.has(inputs[0]!)).toBe(true);
  }
  const whole = projectCanvasStagedDocument(document, index.rootId)!;
  expect(deriveSubstraitSchemas(whole).index.postorder).toEqual(index.postorder);
  expect(projectCanvasStagedDocument(document, 'missing')).toBeNull();
});

it('places one CTE definition and both independent reference edges in Canvas', () => {
  const document = sharedSales();
  const { index } = deriveSubstraitSchemas(document);
  const root = buildCanvasRelationalTreeRelation(
    { index, digest: document.sidecar.semanticPlanSha256 },
    document.plan
  );
  const layout = layoutCanvasRelationalTree(root);
  expect(layout.nodes).toHaveLength(index.relations.size);
  expect(new Set(layout.nodes.map((n) => n.node.locator)).size).toBe(index.relations.size);
  const refs = layout.nodes.filter((n) => n.node.substraitKind === 'reference');
  expect(refs.map((n) => n.node.operator)).toEqual(['reference', 'reference']);
  const edges = layout.edges.filter((edge) =>
    refs.some((r) => r.node.locator === edge.parentLocator)
  );
  expect(edges).toHaveLength(2);
  expect(edges[0]?.fromX).toBe(edges[1]?.fromX);
  expect(edges[0]?.fromY).toBe(edges[1]?.fromY);
  const graph = projectSemanticWorkbenchRelations(
    document,
    index.relations.get(index.rootId)!.relation,
    'model'
  );
  expect(graph.relationCount).toBe(index.relations.size);
  expect(graph.edges.filter((edge) => edge.data?.semanticEdgeKind === 'relation')).toHaveLength(
    layout.edges.length
  );
});
