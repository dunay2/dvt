/** Exercise the real plugin via Flow, including the native zero-exit missing catalog case. */
import type { DbtStepEvidence } from '@dvt/contracts';

import {
  inspectCommandRun,
  readCommandReceipt,
  submitDbtCommand,
} from '../../support/dbtFileProjection/commandRun';
import { verifyWarehouse } from '../../support/dbtFileProjection/verifyWarehouse';
import {
  adoptLiveDbtProjectFileAuthority,
  replaceLiveWorkspaceFile,
  seedLiveWorkspaceFiles,
} from '../../support/dbtProjectLive';
import {
  hasLiveProtectedRuntimeEnv,
  visitWithLiveWorkspaceSession,
} from '../../support/liveProtectedRuntime';

const root = 'ops_lab';
const canvas = 'dbt-command-files';
const model = root + '/models/cost_report.sql';
const parent = 'model.ops_lab.stg_costs';
const report = 'model.ops_lab.cost_report';
const source = 'source.ops_lab.reporting.published_report';
const schema = String(Cypress.env('postgresTargetSchema'));

function reportSql(phase: 'invalid' | 'expired' | 'fresh'): string {
  const amount =
    phase === 'invalid' ? "cast(order_id||'oops' as bigint)" : 'cast(amount*100 as bigint)';
  const now = phase === 'expired' ? "current_timestamp - interval '3 days'" : 'current_timestamp';
  return `{{ config(materialized='table') }}
    select order_id, ${amount} as cents, ${now} as loaded_at from {{ ref('stg_costs') }}`;
}

const files = {
  [root + '/dbt_project.yml']: `
name: ops_lab
version: '1.0.0'
config-version: 2
profile: dvt_live_proof
`,
  [root + '/models/stg_costs.sql']: "select order_id, amount from {{ source('raw','orders') }}",
  [root + '/models/unrelated.sql']: 'select 17 as n',
  [model]: reportSql('invalid'),
  [root + '/models/report.md']: '{% docs cost_overview %}Order values in cents.{% enddocs %}',
  [root + '/models/warehouse.yml']: `
version: 2
sources:
  - name: raw
    schema: raw
    tables:
      - name: orders
  - name: reporting
    schema: ${schema}
    tables:
      - name: published_report
        identifier: cost_report
        config:
          loaded_at_field: loaded_at
          freshness:
            warn_after: {count: 1, period: hour}
            error_after: {count: 2, period: hour}
models:
  - name: cost_report
    description: "{{ doc('cost_overview') }}"
    columns:
      - name: cents
        description: Net amount
        data_tests: [not_null]
`,
};

function absent(): void {
  verifyWarehouse(
    `select table_name from information_schema.tables where table_schema='${schema}' and table_name in ('cost_report','unrelated')`,
    []
  );
}

function published(): void {
  verifyWarehouse(`select order_id, cents::text from ${schema}.cost_report order by order_id`, [
    ['1', '12550'],
    ['2', '9800'],
    ['3', '21275'],
  ]);
  verifyWarehouse(
    `select table_name from information_schema.tables where table_schema='${schema}' and table_name='unrelated'`,
    []
  );
}

function checkInvocation(evidence: DbtStepEvidence): void {
  expect(evidence.observations.invocationId).to.match(/^[a-f0-9-]{36}$/u);
}

function build(phase: 'invalid' | 'expired' | 'fresh'): void {
  const failed = phase === 'invalid';
  submitDbtCommand({
    root,
    canvas,
    operation: { command: 'build', resourceId: report },
    dependencies: [parent],
    checkPreview: phase === 'fresh' ? published : absent,
  }).then((path) => {
    inspectCommandRun(path, [parent, report], failed ? 'DBT_CLI_EXIT_NON_ZERO' : undefined);
    readCommandReceipt({ step: parent, command: 'build', check: checkInvocation });
    readCommandReceipt({
      step: report,
      command: 'build',
      failed,
      check: (evidence) => {
        checkInvocation(evidence);
        const result = evidence.observations.result;
        expect(result?.status).to.equal(failed ? 'error' : 'success');
        expect(result?.durationMs).to.be.greaterThan(0);
        if (!failed) expect(result?.rowsAffected).to.equal(3);
      },
    });
    if (failed) absent();
    else published();
  });
}

function inspectSource(path: string, expired: boolean): Cypress.Chainable<string> {
  inspectCommandRun(path, [source], expired ? 'DBT_SOURCE_EXPIRED' : undefined);
  return readCommandReceipt({
    step: source,
    command: 'source freshness',
    failed: expired,
    checkView: () => {
      cy.get('[data-slot="dbt-source-age"]').should('be.visible');
    },
    check: (evidence) => {
      checkInvocation(evidence);
      const { result, sourceAge } = evidence.observations;
      expect(result?.status).to.equal(expired ? 'error' : 'pass');
      expect(result?.durationMs).to.be.greaterThan(0);
      expect(sourceAge?.ageSeconds).to.be.within(expired ? 259000 : -10, expired ? 270000 : 3600);
    },
  });
}

function freshness(expired: boolean): void {
  submitDbtCommand({
    root,
    canvas,
    operation: { command: 'source freshness', resourceId: source },
    checkPreview: published,
  }).then((path) => {
    const receipt = inspectSource(path, expired);
    if (expired) {
      receipt.then((previous) => ({ path, previous })).as('expiredSnapshot', { type: 'static' });
    }
    published();
  });
}

function catalog(missing: boolean): void {
  submitDbtCommand({
    root,
    canvas,
    operation: { command: 'docs generate', resourceId: report },
    checkPreview: missing ? absent : published,
  }).then((path) => {
    inspectCommandRun(path, [report], missing ? 'DBT_CATALOG_MISSING' : undefined);
    readCommandReceipt({
      step: report,
      command: 'docs generate',
      failed: missing,
      checkView: () => {
        if (missing) cy.get('[data-slot="dbt-catalog"]').should('not.exist');
        else
          cy.get('[data-slot="dbt-catalog"]')
            .should('be.visible')
            .and('contain.text', '1 / 3')
            .and('contain.text', 'bigint');
      },
      check: (evidence) => {
        if (missing) return;
        checkInvocation(evidence);
        const facts = evidence.observations.catalog;
        expect(facts?.documented).to.equal(true);
        expect(facts?.columns.map((column) => column.name)).to.deep.equal([
          'order_id',
          'cents',
          'loaded_at',
        ]);
      },
    });
    if (missing) absent();
    else published();
  });
}

describe('native operations in an authorized dbt workspace', () => {
  before(function () {
    if (!hasLiveProtectedRuntimeEnv()) {
      this.skip();
      return;
    }
    expect(schema).to.match(/^[a-zA-Z0-9_]+$/u);
    return seedLiveWorkspaceFiles(files).then(() => adoptLiveDbtProjectFileAuthority(root, canvas));
  });

  it('distinguishes preview from nine real runs, then reopens the original expired observation', () => {
    cy.intercept('GET', '**/events/*/dbt-evidence*').as('stepEvidence');
    catalog(true);
    build('invalid');
    replaceLiveWorkspaceFile(model, reportSql('expired'));
    build('expired');
    freshness(true);
    replaceLiveWorkspaceFile(model, reportSql('fresh'));
    build('fresh');
    freshness(false);
    catalog(false);
    freshness(false);
    catalog(false);
    cy.get<{ path: string; previous: string }>('@expiredSnapshot').then(({ path, previous }) => {
      visitWithLiveWorkspaceSession(path);
      inspectSource(path, true).should('equal', previous);
    });
    published();
  });
});
