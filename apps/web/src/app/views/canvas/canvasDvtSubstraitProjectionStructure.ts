/** Shared structural/type admission rules for canonical field projections. */
import {
  resolvePostgresFieldType,
  inspectPostgresFieldType,
  normalizeProjectionDataType,
  projectHasOnlyFieldSelection,
} from '@dvt/postgres-projection';
import { clone } from '@bufbuild/protobuf';
import { PlanSchema, type Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import type {
  RelRoot,
  ProjectRel,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
export {
  readHasOnlyProjectionSemantics,
  projectHasOnlyFieldSelection,
  sortedRelationFields,
} from '@dvt/postgres-projection';

export function createProjectionType(dataType: string, nullable = true): Type {
  return resolvePostgresFieldType(dataType, nullable);
}

export function projectionOutputMapping(project: ProjectRel): number[] | null {
  if (!projectHasOnlyFieldSelection(project)) return null;
  const emit = project.common?.emitKind;
  return emit?.case === 'emit' ? emit.value.outputMapping : null;
}

export function readRootProject(root: RelRoot): ProjectRel | null {
  const input = root.input?.relType;
  return input?.case === 'project' ? input.value : null;
}

export function canonicalizeDvtSubstraitProjectionDataType(dataType: unknown): string {
  return (
    inspectPostgresFieldType(createProjectionType(normalizeProjectionDataType(dataType))) ??
    'unknown'
  );
}

export function cloneProjectionRoot(original: Plan) {
  const plan = clone(PlanSchema, original);
  const root = plan.relations[0]?.relType;
  if (root?.case !== 'root') return null;
  const project = readRootProject(root.value);
  if (project == null) return null;
  const mapping = projectionOutputMapping(project);
  return mapping == null ? null : { plan, root: root.value, project, mapping };
}
