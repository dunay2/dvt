#!/usr/bin/env node

'use strict';

const dependencies = (() => {
  const path = require('node:path');

  return {
    fs: require('node:fs'),
    path,
    Client: require('pg').Client,
    defaultPgUrl: require('./planning-db-run.cjs').defaultPgUrl,
    schemaName: require('./planning-db-schema.cjs').schemaName,
    repoRoot: path.resolve(__dirname, '..'),
  };
})();

const {
  canonicalArtifactPaths,
  governanceUnitManifestPath,
  governanceUnitNavigationPath,
  planStoreNavigationPath,
  compareProjections,
} = require('./planning-db/export-integrity.cjs');
const { projectArtifacts, renderArtifact } = require('./planning-db/export-projections.cjs');

function utcReviewDate(value) {
  if (value instanceof Date && Number.isFinite(value.getTime()))
    return value.toISOString().slice(0, 10);
  if (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/u.test(value)
  ) {
    const day = value.slice(0, 10);
    if (Number.isFinite(Date.parse(day)) && new Date(day).toISOString().startsWith(day)) {
      return utcReviewDate(new Date(value));
    }
  }
  throw new Error('Cannot publish governance navigation without architecture review state.');
}

class PlanningDbExportRunner {
  constructor(deps = dependencies) {
    this.deps = { ...dependencies, ...deps };
  }

  databaseUrl(value) {
    return (
      value || process.env.DVT_PLANNING_DB_URL || process.env.DATABASE_URL || this.deps.defaultPgUrl
    );
  }

  parseArgs(argv) {
    const { values } = require('node:util').parseArgs({
      args: argv,
      options: {
        check: { type: 'boolean', default: false },
        'output-root': { type: 'string' },
        'database-url': { type: 'string' },
        help: { type: 'boolean', short: 'h' },
      },
    });
    const output = values['output-root'] ?? this.defaultOutput(values.check);
    return {
      check: values.check,
      outputRoot: this.deps.path.resolve(this.deps.repoRoot, output),
      ...(values.help ? { help: true } : {}),
      ...(values['database-url'] ? { databaseUrl: values['database-url'] } : {}),
    };
  }

  defaultOutput(check) {
    return check ? '.' : '.generated-docs/planning-db-export';
  }

  printHelp() {
    console.log('Usage: pnpm planning:db:export [--check] [--output-root <path>]');
  }

  async readPublicationRows(client) {
    const [governanceComponentEffectiveDefinitions, dbGovernanceSurfaces, architectureReview] =
      await Promise.all([
        client.query(`
          select
            definition.unit_id as "componentId",
            definition.name,
            definition.parent_id as "parentComponentId",
            definition.level,
            coalesce(component.status, definition.status) as status,
            coalesce(component.children_required, definition.children_required) as "childrenRequired",
            component.owns,
            component.excludes,
            component.owned_concern as "ownedConcern",
            component.responsibilities,
            component.non_goals as "nonGoals",
            component.reasons_to_change as "reasonsToChange",
            coalesce(component.ddd_owner, definition.ddd_owner) as "dddOwner",
            coalesce(component.cq_rails, definition.cq_rails) as "cqRails",
            component.public_api as "publicApi",
            component.invariants,
            component.transitions,
            component.consumers,
            coalesce(to_jsonb(component.governance_refs), definition.raw_units -> 0 -> 'governance') as governance,
            component.fowler_signals as "fowlerSignals"
          from ${this.deps.schemaName}.governance_unit_query definition
          left join ${this.deps.schemaName}.governance_component_definition_query component
            on component.component_id = definition.unit_id
          order by definition.unit_id collate "C"
        `),
        client.query(`
          select
            surface.surface_name as "surfaceName",
            surface.canonical_source as "canonicalSource",
            surface.write_rail as "writeRail",
            surface.write_rail_kind as "writeRailKind",
            surface.read_query_rail as "readQueryRail",
            surface.projection,
            surface.validation,
            surface.authority_mode as "authorityMode"
          from ${this.deps.schemaName}.db_governance_surfaces surface
          order by surface.surface_name collate "C"
        `),
        client.query(`
          select max(coalesce(design.updated_at, design.created_at)) as "lastReviewedAt"
          from architecture.design design
        `),
      ]);
    const lastReviewed = utcReviewDate(architectureReview.rows[0]?.lastReviewedAt);

    return {
      governanceComponentEffectiveDefinitions: governanceComponentEffectiveDefinitions.rows,
      dbGovernanceSurfaces: dbGovernanceSurfaces.rows,
      lastReviewed,
    };
  }

  async readSnapshot(client) {
    await client.query('begin isolation level repeatable read read only');
    try {
      return await this.readPublicationRows(client);
    } finally {
      await client.query('rollback');
    }
  }

  writeArtifacts(root, artifacts) {
    const files = canonicalArtifactPaths.map((name) => [
      this.deps.path.join(root, name),
      renderArtifact(name, artifacts[name]),
    ]);
    for (const [file, text] of files) {
      this.deps.fs.mkdirSync(this.deps.path.dirname(file), { recursive: true });
      this.deps.fs.writeFileSync(file, text, 'utf8');
    }
  }

  formatDiffReport(report) {
    if (report.ok) {
      return '[planning:db:export] OK';
    }

    const lines = [
      '[planning:db:export] DB-rendered planning artifacts drift from current generated files.',
    ];

    for (const artifactPath of report.missing) {
      lines.push(`- missing: ${artifactPath}`);
    }

    for (const artifactPath of report.changed) {
      lines.push(`- changed: ${artifactPath}`);
    }

    for (const detail of report.units) lines.push('- ' + detail);
    return lines.join('\n');
  }

  publishOrCompare(rows, { check, outputRoot }) {
    const artifacts = projectArtifacts(rows);
    const root = this.deps.path.resolve(
      this.deps.repoRoot,
      outputRoot ?? this.defaultOutput(check)
    );
    if (!check) this.writeArtifacts(root, artifacts);
    const report = compareProjections(root, artifacts);
    if (!report.ok) throw new Error(this.formatDiffReport(report));
    return { outputRoot: root, canonicalArtifactPaths, report };
  }

  async exportPlanningDerivedSurfaces(options = {}) {
    const client =
      options.client ||
      new this.deps.Client({ connectionString: this.databaseUrl(options.databaseUrl) });
    const ownsClient = !options.client;

    if (ownsClient) await client.connect();
    try {
      const rows = ownsClient
        ? await this.readSnapshot(client)
        : await this.readPublicationRows(client);
      return this.publishOrCompare(rows, options);
    } finally {
      if (ownsClient) await client.end();
    }
  }
}

async function main() {
  const runner = new PlanningDbExportRunner();
  const options = runner.parseArgs(process.argv.slice(2));

  if (options.help) {
    runner.printHelp();
    return;
  }

  const result = await runner.exportPlanningDerivedSurfaces(options);
  console.log(
    `[planning:db:export] outputRoot=${dependencies.path.relative(
      dependencies.repoRoot,
      result.outputRoot
    )}`
  );
  console.log(runner.formatDiffReport(result.report));
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = {
  PlanningDbExportRunner,
  canonicalArtifactPaths,
  governanceUnitManifestPath,
  governanceUnitNavigationPath,
  planStoreNavigationPath,
};
