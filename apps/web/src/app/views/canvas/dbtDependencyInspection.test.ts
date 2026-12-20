/** Inspect direct native dependencies without guessing a placement or a file. */
import type { CodeDependencySubject } from '../code/CodeDependencyNavigation';
import { assert, describe, expect, it } from 'vitest';
import { contextFixture } from '../code/codeWorkspaceFileContext.test-support';
import { projectCodeInlineReferences } from '../code/codeInlineReferences';
import { inspectDbtDependencies } from './dbtDependencyInspection';

const report = 'model.demo.ventas';
const clients = 'model.demo.clientes';
const orders = 'model.demo.pedidos';

function fixture(root = 'inline_code_demo'): CodeDependencySubject & { files: Set<string> } {
  const { project, file, analysis } = contextFixture(undefined, root);
  const edges = [clients, orders].map((id) => ({
    sourceUniqueId: id,
    targetUniqueId: report,
    id: id + '->' + report,
    relation: 'dependency' as const,
  }));
  const other = {
    ...project.nodes[1]!,
    uniqueId: 'model.partner.clientes',
    packageName: 'partner',
    originalFilePath: 'packages/partner/models/clientes.sql',
  };
  const complete = {
    ...project,
    nodes: [...project.nodes, other],
    edges: [
      ...edges,
      { ...edges[0]!, id: 'unrelated', sourceUniqueId: other.uniqueId, targetUniqueId: clients },
      {
        ...edges[0]!,
        id: 'consumption',
        sourceUniqueId: other.uniqueId,
        relation: 'exposure' as const,
      },
    ],
  };
  const inline = projectCodeInlineReferences({
    project: complete,
    file,
    analysis,
    value: file.content,
  });
  if (inline.kind !== 'ready') throw new Error('Expected native reference evidence');
  const files = new Set(
    ['ventas', 'clientes', 'pedidos'].map(
      (name) => (root === '.' ? '' : root + '/') + 'models/' + name + '.sql'
    )
  );
  return { project: complete, path: file.path, files, references: inline.details };
}

describe('Code model dependency inspection', () => {
  it.each(['inline_code_demo', '.'])(
    'projects the verified input and its sibling from %s',
    (root) => {
      const input = fixture(root);
      const graph = inspectDbtDependencies(input, input.references[0]);
      assert.isDefined(graph);
      expect(graph.modelId).toBe(report);
      expect(graph.focusId).toBe(clients);
      expect(graph.nodes.map((n) => n.id)).toEqual([report, clients, orders]);
      expect(graph.nodes.map((n) => n.metadata?.resourceType)).toEqual(['model', 'model', 'model']);
      expect(graph.edges.map((e) => [e.sourceId, e.targetId])).toEqual([
        [clients, report],
        [orders, report],
      ]);
      expect(graph.paths.get(orders)).toBe((root === '.' ? '' : root + '/') + 'models/pedidos.sql');
      expect(input.project.nodes).toHaveLength(4);
    }
  );

  it('keeps one isolated model and invents no inputs or analysis', () => {
    const input = fixture();
    const graph = inspectDbtDependencies({
      ...input,
      path: 'inline_code_demo/models/pedidos.sql',
      references: [],
    });
    assert.isDefined(graph);
    expect(graph.focusId).toBe(orders);
    expect(graph.nodes.map((n) => n.id)).toEqual([orders]);
    expect(graph.edges).toEqual([]);
  });

  it('rejects a stale graph, an ambiguous model and a missing input', () => {
    const input = fixture();
    const { project } = input;
    const reject = (changes: Partial<typeof project>): void => {
      expect(
        inspectDbtDependencies({ ...input, project: { ...project, ...changes } })
      ).toBeUndefined();
    };
    reject({ freshness: 'stale-last-valid' });
    reject({ nodes: [...project.nodes, { ...project.nodes[0]!, uniqueId: 'model.demo.other' }] });
    reject({ nodes: project.nodes.filter((n) => n.uniqueId !== orders) });
    reject({
      edges: [...project.edges, { ...project.edges[0]!, id: 'cycle', sourceUniqueId: report }],
    });
    expect(inspectDbtDependencies({ ...input, path: 'other/models/ventas.sql' })).toBeUndefined();
  });
  it('requires an admitted current region and a direct edge before revealing a reference', () => {
    const input = fixture();
    const focus = input.references[0]!;
    expect(inspectDbtDependencies({ ...input, references: [] }, focus)).toBeUndefined();
    expect(inspectDbtDependencies(input, { ...focus, id: 'old' })).toBeUndefined();
    expect(
      inspectDbtDependencies({ ...input, project: { ...input.project, edges: [] } }, focus)
    ).toBeUndefined();
  });

  it('leaves hidden, escaping and external paths out of the navigation targets', () => {
    const input = fixture();
    input.files.delete('inline_code_demo/models/pedidos.sql');
    const target = input.project.nodes[1]!;
    target.visualEditability = { status: 'code_only', reasons: ['external_package'] };
    expect([...inspectDbtDependencies(input)!.paths]).toEqual([[report, input.path]]);
    target.visualEditability = { status: 'code_only', reasons: ['reference-only'] };
    target.originalFilePath = '../models/clientes.sql';
    input.files.add('inline_code_demo/../models/clientes.sql');
    expect(inspectDbtDependencies(input)?.paths.has(clients)).toBe(false);
  });
});
