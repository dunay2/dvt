import { filterProjectionInputFixture } from './canvasFilterProjection.test-support';
import { RelSchema, type Rel } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { PlanSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { create } from '@bufbuild/protobuf';
import { createProducerInput, deriveSubstraitSchemas } from '@dvt/substrait-analysis';
import { describe, expect, it } from 'vitest';
import { resolveCanvasSubstraitGraphBindings } from './canvasSubstraitGraphBindings';
import { applyDvtSubstraitSemanticDocument } from './canvasDvtTransformAuthoringAuthority';
import { readDvtTransformAuthoringAuthority } from './canvasDvtTransformAuthoringAuthority';
import {
  decodeDvtSubstraitSemanticDocument,
  encodeDvtSubstraitSemanticDocument,
} from './canvasDvtSubstraitSemanticDocument';
import { projectCanvasFixtureToPostgresSql } from './canvasOutputProjection.test-support';
import { createDvtSubstraitProjectionOutput } from './canvasLegacyProjectionOutput.test-support';
import { createDvtSubstraitProjectionDraft } from './canvasDvtSubstraitProjection';
import { decodeDvtSubstraitProjectionDocument } from './canvasDvtSubstraitProjection';
import { encodeDvtSubstraitProjectionDocument } from './canvasDvtSubstraitProjection';
import { inspectDvtSubstraitProjectionDraft } from './canvasDvtSubstraitProjection';
import { resolveDvtSubstraitColumnFunctions } from './canvasDvtSubstraitProjection';
import { resolveDvtSubstraitProjectionSource } from './canvasDvtSubstraitProjection';
import {
  SOURCE,
  TRANSFORM,
  EDGE,
  buildCanonicalTransform,
} from './canvasOutputProjection.test-support';
import type { SubstraitDocument } from '@dvt/substrait-analysis';
import type { CanonicalNode } from '../../types/canonical';

function calculatedField(
  draft: SubstraitDocument,
  name: string,
  operands: readonly [string, ...string[]]
): SubstraitDocument {
  const inspection = inspectDvtSubstraitProjectionDraft(draft);
  if (!inspection.ok) throw new Error('Expected admitted calculation input.');
  const fieldId = (operand: string): string =>
    inspection.projection.outputs.find((output) => output.name === operand)!.fieldId;
  const capability = resolveDvtSubstraitColumnFunctions({
    dataTypes: operands.map(() => 'text'),
    provider: 'postgres',
  }).find((entry) => entry.name === name)!;
  const result = createDvtSubstraitProjectionOutput(
    draft,
    {
      alias: name,
      expression: {
        kind: 'scalar-function',
        capabilityId: capability.capabilityId,
        operandFieldIds: [fieldId(operands[0]), ...operands.slice(1).map(fieldId)],
      },
    },
    { inputDataTypes: operands.map(() => 'text'), provider: 'postgres' }
  );
  if (result.outcome !== 'applied') throw new Error('Expected admitted calculation.');
  return result.draft;
}

function calculatedDraft(withLiteral: boolean): SubstraitDocument {
  const source = resolveDvtSubstraitProjectionSource(SOURCE)!;
  let draft = createDvtSubstraitProjectionDraft({
    source,
    targetNodeId: TRANSFORM.id,
    outputs: [{ fieldId: 'customer', name: 'customer', sourceFieldName: 'customer' }],
  });
  draft = calculatedField(draft, 'upper', ['customer']);
  draft = calculatedField(draft, 'concat', ['customer', 'upper']);
  if (withLiteral) {
    const literal = createDvtSubstraitProjectionOutput(draft, {
      alias: 'channel',
      expression: { kind: 'string-literal', value: "web's" },
    });
    if (literal.outcome !== 'applied') throw new Error('Expected admitted literal.');
    draft = literal.draft;
  }
  return draft;
}

function mappedInput(
  input: ReturnType<typeof createProducerInput>,
  mapped: readonly string[]
): Rel {
  return create(RelSchema, {
    relType: {
      case: 'project',
      value: {
        common: {
          relAnchor: 2,
          emitKind: {
            case: 'emit',
            value: {
              outputMapping: mapped.map(
                (fieldId) => input.fields.find((field) => field.fieldId === fieldId)!.outputOrdinal
              ),
            },
          },
        },
        input: input.relation,
      },
    },
  });
}

function projectNextLevel(
  draft: SubstraitDocument,
  upstream: CanonicalNode,
  level: string
): Readonly<{
  target: CanonicalNode;
  mapped: readonly string[];
  document: ReturnType<typeof encodeDvtSubstraitSemanticDocument>;
}> {
  const index = deriveSubstraitSchemas(draft).index;
  const selected = index.relations
    .get(index.rootId)!
    .fields.filter((output) => output.displayName !== 'customer')
    .slice()
    .reverse();
  const target = { ...TRANSFORM, id: `transform-${level}` };
  const input = createProducerInput(
    { nodeId: upstream.id, name: upstream.name, document: draft },
    1
  );
  const mapped = selected.map(
    (output) =>
      input.binding.producerRef!.fields.find((field) => field.producerFieldId === output.fieldId)!
        .fieldId
  );
  const projection: SubstraitDocument = {
    plan: create(PlanSchema, {
      version: draft.plan.version,
      relations: [
        {
          relType: {
            case: 'root',
            value: {
              names: selected.map((_, ordinal) => `${level} ${ordinal}`),
              input: mappedInput(input, mapped),
            },
          },
        },
      ],
    }),
    sidecar: {
      ...draft.sidecar,
      relations: [input.binding, { relationId: target.id, relAnchor: 2 }],
      fields: [
        ...input.fields,
        ...mapped.map((sourceFieldId, outputOrdinal) => ({
          fieldId: `${level}:${outputOrdinal}`,
          relationId: target.id,
          sourceFieldId,
          outputOrdinal,
          displayName: `${level} ${outputOrdinal}`,
        })),
      ],
    },
  };
  return { target, mapped, document: encodeDvtSubstraitSemanticDocument(projection) };
}

function replaceUpperWithLower(originalProducer: CanonicalNode): CanonicalNode {
  const authority = readDvtTransformAuthoringAuthority(originalProducer)!;
  const changed = decodeDvtSubstraitProjectionDocument(authority.semanticDocument);
  const functionDeclaration = changed.plan.extensions.find(
    (entry) =>
      entry.mappingType.case === 'extensionFunction' && entry.mappingType.value.name === 'upper:str'
  );
  if (functionDeclaration?.mappingType.case !== 'extensionFunction')
    throw new Error('Expected UPPER declaration');
  functionDeclaration.mappingType.value.name = 'lower:str';
  const changedProducer = applyDvtSubstraitSemanticDocument(
    originalProducer,
    encodeDvtSubstraitSemanticDocument(changed)
  );
  return changedProducer;
}
async function rejectBrokenGraph(
  {
    transformNode: transform,
    nodes,
    edges,
  }: Parameters<typeof projectCanvasFixtureToPostgresSql>[0],
  upstreamId: string
): Promise<void> {
  await expect(
    projectCanvasFixtureToPostgresSql({
      transformNode: transform,
      nodes,
      edges: edges.slice(0, -1),
    })
  ).rejects.toThrow();
  await expect(
    projectCanvasFixtureToPostgresSql({
      transformNode: transform,
      nodes: nodes.map((node) => (node.id === upstreamId ? { ...node, metadata: {} } : node)),
      edges,
    })
  ).rejects.toThrow();
  await expect(
    projectCanvasFixtureToPostgresSql({
      transformNode: transform,
      nodes: nodes.map((node) =>
        node.id === upstreamId ? { ...buildCanonicalTransform(), id: upstreamId } : node
      ),
      edges,
    })
  ).rejects.toThrow();
}

describe('Canonical output projection', () => {
  it.each([false, true])(
    'preserves calculated inputs through B and C (literal: %s)',
    async (withLiteral) => {
      let draft = calculatedDraft(withLiteral);
      let upstream = applyDvtSubstraitSemanticDocument(
        TRANSFORM,
        encodeDvtSubstraitProjectionDocument(draft)
      );
      const nodes = [SOURCE, upstream];
      const edges = [EDGE];
      for (const level of ['B', 'C']) {
        const { document, target, mapped } = projectNextLevel(draft, upstream, level);
        draft = decodeDvtSubstraitSemanticDocument(document);
        const transform = applyDvtSubstraitSemanticDocument(target, document);
        edges.push({ ...EDGE, id: `${level}-edge`, sourceId: upstream.id, targetId: target.id });
        nodes.push(transform);
        const before = JSON.stringify(nodes);
        const sql = await projectCanvasFixtureToPostgresSql({
          transformNode: transform,
          nodes,
          edges,
        });
        expect(sql.length).toBeGreaterThan(0);
        expect(sql).toMatch(/upper\s*\(/i);
        expect(sql).toContain('||');
        if (withLiteral) expect(sql).toContain("web''s");
        const bound = resolveCanvasSubstraitGraphBindings({ node: transform, nodes, edges });
        const schemas = deriveSubstraitSchemas(bound.document);
        expect(
          [...bound.index.relations.values()].map((entry) => entry.relation.relType.case)
        ).toEqual(['project', 'read']);
        expect(
          bound.index.relations.get(bound.index.rootId)!.fields.map((field) => field.sourceFieldId)
        ).toEqual(mapped);
        expect(schemas.schemas.get(bound.index.rootId)).toHaveLength(mapped.length);
        expect(JSON.stringify(nodes)).toBe(before);
        const originalProducer = nodes.find((node) => node.id === TRANSFORM.id)!;
        const changedProducer = replaceUpperWithLower(originalProducer);
        const changedSql = await projectCanvasFixtureToPostgresSql({
          transformNode: transform,
          nodes: nodes.map((node) => (node.id === originalProducer.id ? changedProducer : node)),
          edges,
        });
        expect(changedSql).toMatch(/lower\s*\(/i);
        expect(changedSql).not.toMatch(/upper\s*\(/i);
        expect(JSON.stringify(nodes)).toBe(before);
        await rejectBrokenGraph({ transformNode: transform, nodes, edges }, upstream.id);
        upstream = transform;
      }
    }
  );
});

describe('Canonical output projection fixture boundaries', () => {
  it('projects PostgreSQL SQL from the exact connected canonical revision', async () => {
    const transform = buildCanonicalTransform();

    const sql = await projectCanvasFixtureToPostgresSql({
      transformNode: transform,
      nodes: [SOURCE, transform],
      edges: [EDGE],
    });

    expect(sql.length).toBeGreaterThan(0);
    const bound = resolveCanvasSubstraitGraphBindings({
      node: transform,
      nodes: [SOURCE, transform],
      edges: [EDGE],
    });
    expect(
      bound.index.relations.get(bound.index.rootId)!.fields.map((field) => field.fieldId)
    ).toEqual(['output:order_id', 'output:customer']);
  });
  it('fails closed when the connected source no longer matches the canonical sidecar', async () => {
    const transform = buildCanonicalTransform();

    await expect(
      projectCanvasFixtureToPostgresSql({
        transformNode: transform,
        nodes: [
          {
            ...SOURCE,
            metadata: { ...SOURCE.metadata, tableName: 'other_orders' },
          },
          transform,
        ],
        edges: [EDGE],
      })
    ).rejects.toThrow('source identities do not match');
  });
  it('projects a connected FilterRel from the exact canonical revision', async () => {
    const source = resolveDvtSubstraitProjectionSource(SOURCE);

    if (source == null) throw new Error('Expected admitted filter fixtures.');
    const filtered = await filterProjectionInputFixture(
      createDvtSubstraitProjectionDraft({
        source,
        targetNodeId: TRANSFORM.id,
        outputs: [
          { fieldId: 'output:order_id', name: 'order_id', sourceFieldName: 'order_id' },
          { fieldId: 'output:customer', name: 'customer', sourceFieldName: 'customer' },
        ],
      }),
      {
        fieldId: 'output:customer',

        value: 'Ada',
      }
    );
    const transform = applyDvtSubstraitSemanticDocument(
      TRANSFORM,
      encodeDvtSubstraitSemanticDocument(filtered)
    );

    const sql = await projectCanvasFixtureToPostgresSql({
      transformNode: transform,
      nodes: [SOURCE, transform],
      edges: [EDGE],
    });
    expect(sql.length).toBeGreaterThan(0);
    const bound = resolveCanvasSubstraitGraphBindings({
      node: transform,
      nodes: [SOURCE, transform],
      edges: [EDGE],
    });
    expect(
      [...bound.index.relations.values()].filter(
        (entry) => entry.relation.relType.case === 'filter'
      )
    ).toHaveLength(1);
  });
});
