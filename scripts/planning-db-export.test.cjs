const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const yaml = require('js-yaml');

const {
  PlanningDbExportRunner,
  canonicalArtifactPaths,
  governanceUnitManifestPath,
  governanceUnitNavigationPath,
  planStoreNavigationPath,
} = require('./planning-db-export.cjs');
function componentDefinitions() {
  return [
    {
      componentId: 'SYS-DVT',
      name: 'DVT system',
      parentComponentId: null,
      level: 'system',
      status: 'review',
      owns: [],
      childrenRequired: true,
      dddOwner: 'system',
      governance: ['docs/guide.md'],
      cqRails: 'none - root governance unit',
    },
    {
      componentId: 'SYS-PLANSTORE',
      name: 'Plan store',
      parentComponentId: 'SYS-DVT',
      level: 'domain',
      status: 'review',
      owns: [],
      childrenRequired: true,
      dddOwner: 'PORT',
      cqRails: 'PS-Q03',
    },
    {
      componentId: 'SYS-API-DOCS',
      name: 'API local documentation',
      parentComponentId: 'SYS-DVT',
      level: 'component',
      status: 'superseded',
      ownedConcern: 'Retired API-local documentation ownership.',
      owns: null,
      rawUnit: { owns: ['obsolete/**'] },
      childrenRequired: false,
      dddOwner: 'INFRA',
      cqRails: 'none - API local documentation',
    },
  ];
}

function createPublicationFixture(repoRoot, lastReviewedAt = '2026-08-10T12:00:00.000Z') {
  const runner = new PlanningDbExportRunner({
    fs,
    os,
    path,
    repoRoot,
    schemaName: 'planning_query_store',
  });
  const dbGovernanceSurface = {
    surfaceName: 'Governance component definition',
    canonicalSource: 'DB-authored component definitions',
    writeRail: 'pnpm planning:db:operate component create|revise|reparent',
    writeRailKind: 'db_command',
    readQueryRail: 'pnpm planning:db:query component-tree|component-metadata',
    projection: 'Explicit publication',
    validation: 'pnpm planning:db:current-schema:check',
    authorityMode: 'database',
  };
  const effectiveComponentDefinitions = componentDefinitions();
  const client = {
    async query(sql) {
      const text = String(sql);
      if (text.includes('governance_unit_query definition')) {
        return { rows: effectiveComponentDefinitions };
      }
      if (text.includes('db_governance_surfaces surface')) {
        return { rows: [dbGovernanceSurface] };
      }
      if (text.includes('from architecture.design design')) {
        return { rows: [{ lastReviewedAt }] };
      }
      return { rows: [] };
    },
  };

  return {
    client,
    dbGovernanceSurface,
    effectiveComponentDefinitions,
    runner,
  };
}

test('planning DB export exposes only explicit derived publication artifacts', () => {
  const runner = new PlanningDbExportRunner();

  assert.deepEqual(runner.parseArgs(['--check', '--output-root', 'tmp/export']), {
    check: true,
    outputRoot: path.resolve(__dirname, '..', 'tmp/export'),
  });
  assert.throws(() => runner.parseArgs(['--lane', 'E']), /Unknown option.*--lane/);
  assert.deepEqual(canonicalArtifactPaths, [
    'tools/planning-db/state/db-governance-surfaces.json',
    governanceUnitManifestPath,
    governanceUnitNavigationPath,
    planStoreNavigationPath,
  ]);
});

test('governance surface validations never make DB export a routine gate', () => {
  const catalog = JSON.parse(
    fs.readFileSync(
      path.resolve(__dirname, '..', 'tools', 'planning-db', 'state', 'db-governance-surfaces.json'),
      'utf8'
    )
  );

  for (const surface of catalog.surfaces) {
    assert.doesNotMatch(surface.validation, /(?:planning|governance):db:export(?::check)?/u);
    assert.doesNotMatch(surface.writeRail, /then export/iu);
  }
});

test('planning DB export compares governance YAML by structured meaning', () => {
  const { parseContent } = require('./planning-db/export-integrity.cjs');
  const compact = `---\nversion: 1\nrootUnit: SYS-DVT\nunits:\n  - id: SYS-DVT\n    name: DVT system\n    level: system\n    status: review\n`;
  const formatted = `---\nversion: 1\nrootUnit: SYS-DVT\nunits:\n  - id: SYS-DVT\n    name: DVT system\n    level: system\n    status: review\n\n`;

  assert.deepEqual(
    parseContent(governanceUnitManifestPath, compact),
    parseContent(governanceUnitManifestPath, formatted)
  );
});

test('planning DB export reads only the rows required by explicit derived projections', async () => {
  const capturedSql = [];
  const runner = new PlanningDbExportRunner({
    schemaName: 'planning_query_store',
  });
  const client = {
    async query(sql) {
      const text = String(sql);
      capturedSql.push(text);
      if (text.includes('from architecture.design design')) {
        return { rows: [{ lastReviewedAt: '2026-08-10T12:00:00.000Z' }] };
      }
      return { rows: [] };
    },
  };

  await runner.readPublicationRows(client);

  assert.ok(capturedSql.some((sql) => /db_governance_surfaces/u.test(sql)));
  assert.ok(capturedSql.some((sql) => /governance_unit_query/u.test(sql)));
  assert.ok(capturedSql.some((sql) => /architecture\.design/u.test(sql)));
  assert.ok(capturedSql.every((sql) => !/feature_mechanization_local_/u.test(sql)));
  assert.ok(capturedSql.every((sql) => !/governance_component_local_/u.test(sql)));
  assert.ok(capturedSql.every((sql) => !/fowler_analysis_/u.test(sql)));
});

function assertNavigation(outputRoot) {
  const unitNavigation = fs.readFileSync(
    path.join(outputRoot, governanceUnitNavigationPath),
    'utf8'
  );
  assert.match(unitNavigation, /Generated from Planning DB authority/u);
  assert.match(unitNavigation, /last_reviewed: 2026-08-10/u);
  assert.match(unitNavigation, /pnpm planning:db:query units --parent-unit SYS-DVT --no-refresh/u);
  assert.doesNotMatch(unitNavigation, /pnpm planning:db:query component-tree --no-refresh/u);
  assert.doesNotMatch(unitNavigation, /repository tracked files:\s*\d+/iu);
  const planStoreNavigation = fs.readFileSync(
    path.join(outputRoot, planStoreNavigationPath),
    'utf8'
  );
  assert.match(planStoreNavigation, /`SYS-PLANSTORE` — Plan store \(`review`\)/u);
  assert.match(planStoreNavigation, /last_reviewed: 2026-08-10/u);
  assert.match(
    planStoreNavigation,
    /pnpm planning:db:query units --component SYS-PLANSTORE --no-refresh/u
  );
  assert.match(
    planStoreNavigation,
    /pnpm planning:db:query component-tree --parent-unit SYS-PLANSTORE --no-refresh/u
  );
  assert.match(
    planStoreNavigation,
    /pnpm planning:db:query files --domain SYS-PLANSTORE --limit 1000 --no-refresh/u
  );
  assert.doesNotMatch(
    planStoreNavigation,
    /planning:db:query (?:component-tree|component-metadata|files) --component SYS-PLANSTORE/u
  );
  assert.doesNotMatch(planStoreNavigation, /StoredPlanExecutabilityValidator/u);
  assert.doesNotMatch(planStoreNavigation, /Repository tracked files/iu);
}

test('planning DB export writes derived projections without an integral database snapshot', async () => {
  const outputRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'planning-db-publication-'));
  const { client, dbGovernanceSurface, runner } = createPublicationFixture('C:/repo');

  try {
    const result = await runner.exportPlanningDerivedSurfaces({ client, outputRoot });
    const check = runner.parseArgs(['--check', '--output-root', outputRoot]);
    const checked = await runner.exportPlanningDerivedSurfaces({ client, ...check });
    assert.equal(checked.outputRoot, outputRoot);
    assert.equal(
      fs.existsSync(path.join(outputRoot, 'tools', 'planning-db', 'state', 'canonical-state.json')),
      false
    );
    assert.deepEqual(
      JSON.parse(
        fs.readFileSync(
          path.join(outputRoot, 'tools/planning-db/state/db-governance-surfaces.json'),
          'utf8'
        )
      ),
      { schemaVersion: 1, surfaces: [dbGovernanceSurface] }
    );
    assert.deepEqual(result.canonicalArtifactPaths, canonicalArtifactPaths);
    const manifest = yaml.load(
      fs.readFileSync(path.join(outputRoot, governanceUnitManifestPath), 'utf8')
    );
    assert.equal(manifest.version, 1);
    assert.equal(manifest.rootUnit, 'SYS-DVT');
    assert.deepEqual(manifest.units[0].governance, ['docs/guide.md']);
    assert.deepEqual(
      manifest.units.find((unit) => unit.id === 'SYS-API-DOCS'),
      {
        id: 'SYS-API-DOCS',
        name: 'API local documentation',
        parent: 'SYS-DVT',
        level: 'component',
        status: 'superseded',
        ownedConcern: 'Retired API-local documentation ownership.',
        owns: [],
        childrenRequired: false,
        dddOwner: 'INFRA',
        cqRails: 'none - API local documentation',
      }
    );
    assertNavigation(outputRoot);
    assert.equal(
      fs.existsSync(path.join(outputRoot, 'docs', 'planning', 'state', 'agent-lane-e.yaml')),
      false
    );
  } finally {
    fs.rmSync(outputRoot, { recursive: true, force: true });
  }
});

test('planning DB export check rejects derived publication drift', async () => {
  const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'planning-db-export-check-'));
  const { client, runner } = createPublicationFixture(repoRoot);
  const catalogPath = path.join(
    repoRoot,
    'tools',
    'planning-db',
    'state',
    'db-governance-surfaces.json'
  );

  try {
    fs.mkdirSync(path.dirname(catalogPath), { recursive: true });
    fs.writeFileSync(
      catalogPath,
      `${JSON.stringify({ schemaVersion: 1, surfaces: [] }, null, 2)}\n`,
      'utf8'
    );

    await assert.rejects(
      runner.exportPlanningDerivedSurfaces({ check: true, client }),
      /db-governance-surfaces\.json/
    );
  } finally {
    fs.rmSync(repoRoot, { recursive: true, force: true });
  }
});

test('native PostgreSQL dates use the UTC calendar day, with no fallback to the current date', async () => {
  const { client, runner } = createPublicationFixture('.', new Date('2026-08-09T23:15:00-03:00'));
  const publication = await runner.readPublicationRows(client);
  assert.equal(publication.lastReviewed, '2026-08-10');
  for (const value of [null, new Date(NaN), '2026-02-31', '2026-12-01garbage']) {
    await assert.rejects(
      runner.readPublicationRows(createPublicationFixture('.', value).client),
      /architecture review state/
    );
  }
});

test('export checks the four files offline, ignoring only representation differences', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'planning-projection-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const { runner, client } = createPublicationFixture(root);
  await runner.exportPlanningDerivedSurfaces({ client, outputRoot: root });
  const { readVerifiedManifest } = require('./planning-db/export-integrity.cjs');
  for (const name of canonicalArtifactPaths) {
    const file = path.join(root, name);
    const original = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, original.replace(/\r?\n/gu, '\r\n'));
    assert.equal(readVerifiedManifest(root).rootUnit, 'SYS-DVT');
    fs.writeFileSync(
      file,
      original.replace(/Plan store|Governance component definition|System Governance/u, 'Modified')
    );
    assert.throws(() => readVerifiedManifest(root), /planning:db:export/);
    fs.writeFileSync(file, original);
  }
  await runner.exportPlanningDerivedSurfaces({ client, check: true });
});

test('comparison identifies removed, added and changed units without updating the checkout', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'planning-comparison-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const { runner, client, effectiveComponentDefinitions: rows } = createPublicationFixture(root);
  await runner.exportPlanningDerivedSurfaces({ client, outputRoot: root });
  const file = path.join(root, governanceUnitManifestPath);
  const old = fs.readFileSync(file, 'utf8');
  rows[2].componentId = 'SYS-API-REPLACEMENT';
  rows[1].name = 'Updated';
  rows[1].ownedConcern = 'Persist plans.';
  await assert.rejects(runner.exportPlanningDerivedSurfaces({ client, check: true }), (error) => {
    assert.match(error.message, /DB only: SYS-API-REPLACEMENT/u);
    assert.match(error.message, /Git only: SYS-API-DOCS/u);
    assert.match(error.message, /SYS-PLANSTORE \(name, ownedConcern\)/u);
    return true;
  });
  assert.equal(fs.readFileSync(file, 'utf8'), old);
});

test('rejects invalid canonical metadata before overwriting a valid export', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'planning-invalid-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const { client, runner, effectiveComponentDefinitions: rows } = createPublicationFixture(root);
  await runner.exportPlanningDerivedSurfaces({ client, outputRoot: root });
  const read = () =>
    canonicalArtifactPaths.map((name) => fs.readFileSync(path.join(root, name), 'utf8'));
  const original = read();
  rows[2].status = 'canonical';
  await assert.rejects(
    runner.exportPlanningDerivedSurfaces({ client, outputRoot: root }),
    /missing publicApi/u
  );
  assert.deepEqual(read(), original);
});

test('a failed live snapshot is rolled back and its connection is closed', async () => {
  const statements = [];
  class FailingClient {
    async connect() {
      statements.push('connect');
    }
    async query(sql) {
      const command = sql.trim().split(/\s/u)[0];
      statements.push(command === 'begin' ? sql : command);
      if (command === 'select') throw new Error('unavailable authority');
    }
    async end() {
      statements.push('end');
    }
  }
  const runner = new PlanningDbExportRunner({ Client: FailingClient });
  await assert.rejects(
    runner.exportPlanningDerivedSurfaces({ check: true }),
    /unavailable authority/u
  );
  assert.deepEqual(statements.slice(0, 2), [
    'connect',
    'begin isolation level repeatable read read only',
  ]);
  assert.deepEqual(statements.slice(-2), ['rollback', 'end']);
});
