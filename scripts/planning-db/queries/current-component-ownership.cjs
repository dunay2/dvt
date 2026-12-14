/**
 * @file scripts/planning-db/queries/current-component-ownership.cjs
 * @ownedConcern Project normalized units and Git paths to one effective ownership tree.
 * @baseline ADR-0061: Git owns paths and Planning DB owns the component hierarchy.
 * @decision Keep all candidate owners on unresolved files for diagnostics.
 * @consequence Ownership can be computed without performing any store or Git reads.
 * @version 1.0.0
 */
const { buildOwnerCandidateMatcher } = require('../../check-governance-unit-coverage.cjs');
const { deriveGovernanceSemantics } = require('../../generate-governance-file-component-index.cjs');

const compareText = (left, right) => (left === right ? 0 : left < right ? -1 : 1);

function unresolvedFile(filePath, owners) {
  const state = owners.length ? 'ambiguous' : 'unowned';
  const identity = state.toUpperCase();
  return {
    path: filePath,
    component_unit: identity,
    owning_unit: identity,
    root_unit: null,
    domain_unit: null,
    governance_state: state,
    is_drift: true,
    is_legacy: false,
    ddd_owner: null,
    cq_rails: null,
    unit_path: [],
    owned_concern: null,
    responsibilities: [],
    candidate_component_ids: owners.map((owner) => owner.id).sort(compareText),
    candidate_unit_paths: owners.map((owner) => [...owner.unit_path]),
  };
}
function inheritedId(value, ancestors, level) {
  return value || ancestors.find((item) => item.level === level)?.id || null;
}

function contextFields(unit, ancestors) {
  return {
    root_unit: inheritedId(unit.root_unit, ancestors, 'system'),
    domain_unit: inheritedId(unit.domain_unit, ancestors, 'domain'),
  };
}

function resolveFile(filePath, owners, byId) {
  if (owners.length !== 1) return unresolvedFile(filePath, owners);
  const owner = owners[0];
  const ancestors = owner.unit_path.map((id) => byId.get(id));
  const component = ancestors.findLast((unit) => unit.level === 'component');
  return {
    path: filePath,
    component_unit: component?.id || owner.id,
    owning_unit: owner.id,
    ...contextFields(owner, ancestors),
    governance_state: deriveGovernanceSemantics(owner.status, owner.level).governanceState,
    is_drift: owner.status === 'drift',
    is_legacy: owner.status === 'legacy',
    ddd_owner: owner.ddd_owner ?? null,
    cq_rails: owner.cq_rails ?? null,
    unit_path: [...owner.unit_path],
    owned_concern: owner.owned_concern ?? null,
    responsibilities: [...owner.responsibilities],
  };
}

function countFile(rows, file) {
  const owner = rows.get(file.owning_unit);
  if (owner) owner.direct_file_count++;
  const affected = new Set([...file.unit_path, ...(file.candidate_unit_paths || []).flat()]);
  for (const id of affected) {
    const row = rows.get(id);
    row.descendant_file_count++;
    if (file.governance_state === 'ambiguous') row.ambiguous_file_count++;
    if (/(^|\/)(test|tests|__tests__)\/|\.(test|spec)\.[cm]?[jt]sx?$/.test(file.path))
      row.test_file_count++;
  }
}

function buildCurrentComponentTree(units, files, byId) {
  const rows = new Map(
    units.map((unit) => {
      const ancestors = unit.unit_path.map((id) => byId.get(id));
      return [
        unit.id,
        {
          component_id: unit.id,
          name: unit.name,
          component_level: unit.level,
          parent_component_id: unit.parent,
          ...contextFields(unit, ancestors),
          status: unit.status,
          governance_state: deriveGovernanceSemantics(unit.status, unit.level).governanceState,
          children_required: unit.children_required,
          ddd_owner: unit.ddd_owner,
          cq_rails: unit.cq_rails,
          is_materialized_component: unit.level === 'component',
          has_children: false,
          is_leaf_component: true,
          direct_file_count: 0,
          descendant_component_count: 0,
          descendant_file_count: 0,
          ambiguous_file_count: 0,
          test_file_count: 0,
        },
      ];
    })
  );
  for (const unit of units) {
    if (unit.parent) {
      rows.get(unit.parent).has_children = true;
      rows.get(unit.parent).is_leaf_component = false;
    }
    for (const id of unit.unit_path.slice(0, -1)) rows.get(id).descendant_component_count++;
  }
  for (const file of files) {
    countFile(rows, file);
  }
  return [...rows.values()];
}

function projectOwnership(currentFiles, byId) {
  const units = [...byId.values()].sort((left, right) => compareText(left.id, right.id));
  const matchOwners = buildOwnerCandidateMatcher(units);
  const files = currentFiles
    .map((filePath) => resolveFile(filePath, matchOwners(filePath), byId))
    .sort(
      (left, right) =>
        Number(right.is_drift) - Number(left.is_drift) ||
        compareText(left.component_unit, right.component_unit) ||
        compareText(left.path, right.path)
    );
  return { files, units, tree: buildCurrentComponentTree(units, files, byId) };
}

module.exports = { projectOwnership };
