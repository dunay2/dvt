/** Compare a file-backed dbt macro and a reopened Canvas expression on the same PostgreSQL rows. */
import { projectSubstraitToPostgresSql } from '@dvt/postgres-projection';

import {
  decodeDvtSubstraitSemanticDocument,
  encodeDvtSubstraitSemanticDocument,
} from '../../../src/app/views/canvas/canvasDvtSubstraitSemanticDocument';
import { createCanvasRelationalTreeProjectionDraft } from '../../../src/app/views/canvas/canvasRelationalTreeProjectionAuthoring';
import { CanvasRelationAnalysisSession } from '../../../src/app/views/canvas/canvasRelationAnalysisSession';
import { applySelectedRelationDerivedOutput } from '../../../src/app/views/canvas/canvasSelectedRelationDerivedOutput';
import {
  inspectCommandRun,
  readCommandReceipt,
  submitDbtCommand,
} from '../../support/dbtFileProjection/commandRun';
import { verifyWarehouse } from '../../support/dbtFileProjection/verifyWarehouse';
import {
  adoptLiveDbtProjectFileAuthority,
  seedLiveWorkspaceFiles,
} from '../../support/dbtProjectLive';
import { hasLiveProtectedRuntimeEnv } from '../../support/liveProtectedRuntime';
import { livePostgresDatabaseName } from '../../support/liveWarehouseSourceImport';

const root = 'formula_example';
const canvas = 'formula-example';
const schema = String(Cypress.env('postgresTargetSchema'));
const table = 'qa_preferred_names';
const step = `model.${root}.${table}`;
const files = {
  [root + '/dbt_project.yml']: `name: ${root}
version: '1.0.0'
config-version: 2
profile: dvt_live_proof
`,
  [root + '/models/sources.yml']: `version: 2
sources:
  - name: raw
    schema: raw
    tables:
      - name: client
`,
  [root + '/macros/preferred.sql']: `{% macro preferred(value, fallback) %}
  coalesce(trim({{ value }}), {{ fallback }})
{% endmacro %}
`,
  [root + '/models/' + table + '.sql']: `{{ config(materialized='table') }}
with clients as (
  select client_id::text as client_id, country::text as country from {{ source('raw','client') }}
  union all values
    (' X ', 'AR'), (' X ', 'AR'), (null, 'CA'), ('   ', 'FR'), (null, null)
)
select client_id, country, {{ preferred('client_id', 'country') }} as preferred_name
from clients
`,
};

// Deliberately omit the dbt result. Only the two input columns enter the Canvas document.
function inputs(): ReturnType<typeof createCanvasRelationalTreeProjectionDraft> {
  return createCanvasRelationalTreeProjectionDraft({
    targetNodeId: canvas,
    input: {
      nodeId: 'source-clients',
      schema,
      table,
      sourceRef: {
        schemaVersion: 'connected-source-ref.v1',
        sourceObjectId: `relation/${livePostgresDatabaseName()}/${schema}/${table}`,
        connectionRef: {
          schemaVersion: 'connection-ref.v1',
          provider: 'postgres',
          connectionId: 'local-postgres-proof',
        },
      },
      fields: ['client_id', 'country'].map((name) => ({
        name,
        dataType: 'string',
        joinDataType: 'string',
        nullable: true,
      })),
    },
  });
}

async function projectFormula(): Promise<string> {
  const session = new CanvasRelationAnalysisSession(canvas);
  try {
    session.receive(inputs());
    const authored = await applySelectedRelationDerivedOutput(session, {
      intent: 'edit',
      relationId: session.rootId,
      expectedRevision: session.revision,
      alias: 'preferred_name',
      formula: 'COALESCE(TRIM(client_id), country)',
    });
    const saved = encodeDvtSubstraitSemanticDocument(authored);
    const reopened = decodeDvtSubstraitSemanticDocument(JSON.parse(JSON.stringify(saved)));
    expect(reopened.sidecar).to.deep.equal(authored.sidecar);
    const projected = await projectSubstraitToPostgresSql(reopened);
    return projected.sql;
  } finally {
    session.dispose();
  }
}

function verifyNames(from: string): void {
  verifyWarehouse(
    `select client_id, country, preferred_name, pg_typeof(preferred_name)::text
     from ${from} order by country nulls last, client_id nulls last`,
    [
      [' X ', 'AR', 'X', 'text'],
      [' X ', 'AR', 'X', 'text'],
      [null, 'CA', 'CA', 'text'],
      ['C-001', 'ES', 'C-001', 'text'],
      ['   ', 'FR', '', 'text'],
      ['C-014', 'US', 'C-014', 'text'],
      [null, null, null, 'text'],
    ]
  );
}

describe('One PostgreSQL expression under two authoring authorities', () => {
  before(function () {
    if (!hasLiveProtectedRuntimeEnv()) {
      this.skip();
      return;
    }
    expect(schema).to.match(/^dvt_live_selected_closure_[0-9]+_[0-9]+$/u);
    return seedLiveWorkspaceFiles(files).then(() => adoptLiveDbtProjectFileAuthority(root, canvas));
  });

  it('matches a dbt macro and the Canvas projection including blanks, nulls and multiplicity', () => {
    cy.intercept('POST', '**/plans/preview*').as('preview');
    cy.intercept('GET', '**/events/*/dbt-evidence*').as('stepEvidence');
    submitDbtCommand({ root, canvas, operation: { command: 'build', resourceId: step } }).then(
      (path) => {
        inspectCommandRun(path, [step]);
        readCommandReceipt({
          step,
          command: 'build',
          check: (receipt) => {
            expect(receipt.observations.result?.status).to.equal('success');
          },
        });
      }
    );
    verifyNames(`${schema}.${table}`);
    cy.then(projectFormula).then((sql) => verifyNames(`(${sql}) as native_names`));
  });
});
