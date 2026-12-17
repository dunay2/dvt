/**
 * @file scripts/planning-db/queries/current-component-files-query.cjs
 * @ownedConcern Resolve current Git files against effective Planning DB ownership.
 * @baseline ADR-0061: Planning DB owns component definitions; Git owns physical inventory.
 * @decision Share one read-only ownership snapshot across file and component-profile queries.
 * @consequence Missing or ambiguous ownership stays visible without importing stale projections.
 * Why: one snapshot can acquire its mandatory blobs and index authority once.
 * Corner: batching retains complete inventory, error ordering and all responsibility checks.
 * @version 1.0.0
 */
const { isStringList, unitPath } = require('../../check-governance-unit-coverage.cjs');
const { projectOwnership } = require('./current-component-ownership.cjs');
const {
  FeatureMechanizationGitDiffReader,
} = require('../../lib/feature-mechanization-git-diff.cjs');
const { schemaName } = require('../../planning-db-schema.cjs');
const { parseLimit } = require('../query-limit.cjs');
const {
  readSourceResponsibilityAuthority,
} = require('../component-source-responsibility-store.cjs');
const {
  validateResponsibilityBindings,
  createSourceResponsibilityReferenceValidator,
} = require('../../lib/component-source-responsibilities.cjs');

function list(value, field, id) {
  if (value == null) return [];
  if (!isStringList(value)) {
    throw new Error(`CURRENT-COMPONENT-AUTHORITY: Invalid ${field} for ${id}.`);
  }
  return [...value];
}

function normalizeUnit(row) {
  if (typeof row.id !== 'string' || !row.id.trim()) {
    throw new Error('CURRENT-COMPONENT-AUTHORITY: Unit identity is missing.');
  }
  return {
    ...row,
    parent: row.parent ?? null,
    owns: list(row.owns, 'owns', row.id),
    excludes: list(row.excludes, 'excludes', row.id),
    responsibilities: list(row.responsibilities, 'responsibilities', row.id),
  };
}

function indexUnits(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error('CURRENT-COMPONENT-AUTHORITY: Planning DB returned no unit authority.');
  }
  const units = rows.map(normalizeUnit);
  const byId = new Map(units.map((unit) => [unit.id, unit]));
  if (byId.size !== units.length) {
    throw new Error('CURRENT-COMPONENT-AUTHORITY: Duplicate unit identity.');
  }
  for (const unit of units) unit.unit_path = unitPath(unit, byId);
  return byId;
}

function bindingMetadata(authority) {
  const shape = validateResponsibilityBindings(
    authority.map(({ responsibilityId, componentId, path, symbol, role, testPaths }) => ({
      responsibilityId,
      componentId,
      path,
      symbol,
      role,
      testPaths,
    }))
  );
  if (shape.errors.length)
    throw new Error('Invalid source responsibility authority: ' + shape.errors.join('; '));
  const responsibilities = authority.map((row) => ({
    responsibilityId: row.responsibilityId,
    componentId: row.responsibilityComponentId,
    description: row.description,
  }));
  const validateReferences = createSourceResponsibilityReferenceValidator(responsibilities);
  const descriptions = new Map(
    responsibilities.map((row) => [row.responsibilityId, row.description]).reverse()
  );
  return { bindings: shape.bindings, validateReferences, descriptions };
}

function indexBindings(authority, allBindings, paths, errors) {
  const byPath = Map.groupBy(allBindings, (binding) => binding.path);
  for (const path of byPath.keys()) {
    if (!paths.has(path)) errors.push('Missing mandatory responsibility source: ' + path);
  }
  for (const row of authority)
    if (!['approved', 'implemented'].includes(row.status))
      errors.push('Noncanonical responsibility status ' + row.status + ': ' + row.responsibilityId);
  return byPath;
}

function createCurrentComponentFilesReadModelComponent(deps = {}) {
  function readGitSourceInventory(
    reader = deps.gitReader || new FeatureMechanizationGitDiffReader()
  ) {
    reader.resolveComparison();
    return [...new Set(reader.readCurrentFiles())].sort();
  }

  async function readCurrentComponentOwnership(
    client,
    reader = deps.gitReader || new FeatureMechanizationGitDiffReader()
  ) {
    const currentFiles = readGitSourceInventory(reader);
    const result = await client.query(`
      select
        definition.unit_id as id,
        definition.name,
        definition.parent_id as parent,
        definition.level,
        definition.root_unit,
        definition.domain_unit,
        coalesce(component.status, definition.status) as status,
        coalesce(component.children_required, definition.children_required) as children_required,
        component.owns,
        component.excludes,
        component.owned_concern,
        component.responsibilities,
        coalesce(component.ddd_owner, definition.ddd_owner) as ddd_owner,
        coalesce(component.cq_rails, definition.cq_rails) as cq_rails,
        component.definition_source
      from ${schemaName}.governance_unit_query definition
      left join ${schemaName}.governance_component_definition_query component
        on component.component_id = definition.unit_id
      order by definition.unit_id
    `);
    return projectOwnership(currentFiles, indexUnits(result.rows));
  }

  async function readCurrentComponentFiles(client, options = {}) {
    const reader = deps.gitReader || new FeatureMechanizationGitDiffReader();
    const { files, units, tree } = await readCurrentComponentOwnership(client, reader);
    const authority = await readSourceResponsibilityAuthority(client);
    const { bindings: allBindings, validateReferences, descriptions } = bindingMetadata(authority);
    const paths = new Set(files.map((file) => file.path));
    const errors = [];
    const included = options.includeResponsibility
      ? allBindings.filter(options.includeResponsibility)
      : allBindings;
    const byPath = indexBindings(authority, included, paths, errors);
    if (typeof reader.readSources === 'function')
      reader.readSources([...byPath.keys()].filter((filePath) => paths.has(filePath)));
    for (const file of files) {
      const bindings = byPath.get(file.path) || [];
      file.responsibility_bindings = bindings.map((binding) => ({
        ...binding,
        description: descriptions.get(binding.responsibilityId),
      }));
      file.responsibility_errors =
        bindings.length === 0
          ? []
          : validateReferences({
              path: file.path,
              content: reader.readSource(file.path),
              bindings,
              ownerComponentId: file.component_unit,
              currentPaths: paths,
            }).errors;
      errors.push(...file.responsibility_errors.map((error) => file.path + ': ' + error));
    }
    return {
      files,
      units,
      errors,
      bindings: included,
      tree,
    };
  }

  return { readCurrentComponentFiles, readCurrentComponentOwnership, readGitSourceInventory };
}

function selectCurrentComponentTreeRows(snapshot, filters = {}) {
  const fields = {
    component: 'component_id',
    parentUnit: 'parent_component_id',
    governanceState: 'governance_state',
    rootUnit: 'root_unit',
    domainUnit: 'domain_unit',
  };
  return snapshot.tree
    .filter((row) =>
      Object.entries(fields).every(
        ([filter, field]) =>
          filters[filter] == null || filters[filter] === '' || row[field] === filters[filter]
      )
    )
    .slice(0, parseLimit(filters.limit, 50));
}

module.exports = {
  createCurrentComponentFilesReadModelComponent,
  selectCurrentComponentTreeRows,
  ...createCurrentComponentFilesReadModelComponent(),
};
