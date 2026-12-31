/** A real dbt project shared by the file-authoritative Canvas journeys. */
import { adoptLiveDbtProjectFileAuthority, seedLiveWorkspaceFiles } from '../dbtProjectLive';
import { seedLiveSelectedClosureDraft } from '../liveCanvasDraftAuthoring';
import { hasLiveProtectedRuntimeEnv, visitWithLiveWorkspaceSession } from '../liveProtectedRuntime';

// Each spec owns the files and authority it mutates within the shared proof environment.
export const PROJECT_ROOT = Cypress.spec.name.replace(/\.cy\.ts$/, '');
export const INVALID_PROJECT_ROOT = 'analytics-invalid';
export const CANVAS_ID = `${PROJECT_ROOT}-files`;
export const INVALID_CANVAS_ID = 'analytics-invalid-files';

export const INVALID_PROJECT_CONFIG = `
name: analytics_invalid
version: '1.0.0'
config-version: 2
profile: dvt_live_proof
model-paths: ['../outside-project']
`;

export const PROJECT_FILES: Readonly<Record<string, string>> = {
  [`${PROJECT_ROOT}/dbt_project.yml`]: `
name: analytics
version: '1.0.0'
config-version: 2
profile: dvt_live_proof
model-paths: ['models']
seed-paths: ['seeds']
snapshot-paths: ['snapshots']
clean-targets: ['target', 'dbt_packages']
`,
  [`${PROJECT_ROOT}/models/schema.yml`]: `
version: 2
sources:
  - name: raw
    schema: public
    tables:
      - name: orders
        identifier: source_1
        description: Governed order intake
        columns:
          - name: order_id
            data_type: integer
            description: Stable order identifier
          - name: customer
            data_type: text
models:
  - name: orders
    description: Curated orders model
    columns:
      - name: order_id
        data_type: integer
        tests:
          - not_null
          - unique
      - name: customer_id
        data_type: text
exposures:
  - name: orders_dashboard
    label: Orders dashboard
    type: dashboard
    maturity: high
    url: https://example.invalid/orders
    depends_on:
      - ref('orders')
    owner:
      name: Analytics
      email: analytics@example.invalid
`,
  [`${PROJECT_ROOT}/models/orders.sql`]: `
select
  1::integer as order_id,
  'customer-1'::text as customer_id
from {{ source('raw', 'orders') }}
`,
  [`${PROJECT_ROOT}/seeds/country_codes.csv`]: `code,name
ES,Spain
PT,Portugal
`,
  [`${PROJECT_ROOT}/snapshots/orders_snapshot.sql`]: `
{% snapshot orders_snapshot %}
{{ config(target_schema='snapshots', unique_key='order_id', strategy='check', check_cols=['customer_id']) }}
select * from {{ ref('orders') }}
{% endsnapshot %}
`,
};

/** Establish one protected project with both dbt files and a writable main Flow. */
export function prepareFileProjectionProject(): Cypress.Chainable<unknown> {
  if (!hasLiveProtectedRuntimeEnv()) {
    throw new Error('The file-project proof requires its real protected runtime.');
  }
  const environmentId = Cypress.env('projectFilesEnvironmentId');
  if (typeof environmentId !== 'string' || environmentId.trim().length === 0) {
    throw new Error('The file-project proof requires its dedicated fixture environment.');
  }
  Cypress.env('workspaceEnvironmentId', environmentId);

  return seedLiveSelectedClosureDraft()
    .then(() => seedLiveWorkspaceFiles(PROJECT_FILES))
    .then(() => adoptLiveDbtProjectFileAuthority(PROJECT_ROOT, CANVAS_ID));
}

export function visitProjectCanvas(
  url = `/canvas?authority=dbt-project-files&canvasId=${CANVAS_ID}&projectRoot=${PROJECT_ROOT}`
): void {
  visitWithLiveWorkspaceSession(url, {
    onBeforeLoad(window) {
      window.localStorage.setItem(
        'dvt-web-application-language',
        JSON.stringify({ state: { language: 'en' }, version: 0 })
      );
    },
  });
}

export function assertFileAuthority(requests: readonly string[]): void {
  cy.wrap(null).should(() => {
    expect(requests.some((url) => url.includes('/workspace/dbt/graph?'))).to.equal(true);
  });
  cy.window().should((window) => {
    expect(
      window.performance
        .getEntriesByType('resource')
        .some((entry) => entry.name.includes('/workspace/graph/draft')),
      'no graph-draft request during file-authoritative rendering'
    ).to.equal(false);
  });
}
