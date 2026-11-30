/** Verify the persisted Transform definitions and their projection after reopening the Model. */
import {
  DVT_TRANSFORM_AUTHORING_AUTHORITY_METADATA_KEY,
  DvtTransformAuthoringAuthorityV1Schema,
  type WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';
import { indexSubstraitRelations, readSubstraitAuthoringGroup } from '@dvt/substrait-analysis';

import { decodeDvtSubstraitSemanticDocument } from '../../../src/app/views/canvas/canvasDvtSubstraitSemanticDocument';
import { readCanvasTransformDependencyModel } from '../../../src/app/views/canvas/canvasTransformDependencyModel';
import { getE2eApiCalls } from '../e2eApiStub';
import { assertModelDraftIsDurable } from '../modelPersistence';

import { openWorkbenchModel, revisitWorkbenchCanvas } from './navigation';

export const transformInspector = '[data-slot="canvas-transform-inspector"]';
export const projectCard = '[data-slot="canvas-relational-tree-node"][data-operator="project"]';

function expectSavedExpressionCount(count: number): void {
  cy.get(`${transformInspector} [data-slot="relation-output-field"]`).should(($rows) => {
    const saved = getE2eApiCalls('/workspace/graph/draft', 'PUT').at(-1)?.body as {
      draft: WorkspaceGraphAuthoringDraft;
    };
    const authority = DvtTransformAuthoringAuthorityV1Schema.parse(
      saved.draft.nodes.find((node) => node.id === 'join-transform')!.metadata?.[
        DVT_TRANSFORM_AUTHORING_AUTHORITY_METADATA_KEY
      ]
    );
    const indexed = indexSubstraitRelations(
      decodeDvtSubstraitSemanticDocument(authority.semanticDocument)
    );
    if (!indexed.ok) throw indexed.error;
    const group = readSubstraitAuthoringGroup(indexed.index, indexed.index.rootId);
    expect(group, 'explicit Transform ownership').not.to.equal(null);
    const model = readCanvasTransformDependencyModel(group!.root, (id) =>
      indexed.index.relations.get(id)!
    );
    expect(model.definitions, 'saved expression definitions in this Transform').to.have.length(
      count
    );
    for (const definition of model.definitions) {
      const output = definition.output;
      expect(output, 'published calculated definition').not.to.equal(undefined);
      const row = $rows.filter((_, field) => field.dataset.fieldId === output!.fieldId);
      expect(row, 'one published row for the canonical definition').to.have.length(1);
      expect(row.text()).to.contain(output!.displayName ?? output!.fieldId);
    }
  });
}

export function applyRemoval(count: number, inspect?: () => void): void {
  let writesBeforeRemoval = 0;
  cy.then(() => {
    writesBeforeRemoval = getE2eApiCalls('/workspace/graph/draft', 'PUT').length;
  });
  cy.get('[data-slot="canvas-relational-tree-apply"]').should('be.enabled').click();
  inspect?.();
  cy.wrap(null).should(() =>
    expect(getE2eApiCalls('/workspace/graph/draft', 'PUT').length).to.be.greaterThan(
      writesBeforeRemoval
    )
  );
  cy.get('[data-slot="canvas-relational-tree-apply"]').should('not.exist');
  assertModelDraftIsDurable();
  expectSavedExpressionCount(count);
}

export function reopenProjection(removed: string, count: number): void {
  revisitWorkbenchCanvas();
  openWorkbenchModel();
  cy.get(projectCard).click();
  cy.get(transformInspector)
    .find('[data-slot="relation-output-field"]')
    .should('not.contain.text', removed);
  cy.get(transformInspector)
    .find('[data-slot="canvas-relational-edit"]')
    .should('have.attr', 'aria-pressed', 'false');
  expectSavedExpressionCount(count);
}
