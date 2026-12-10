/** Bind the selected file publication to the existing Canvas relation and field identities. */
import {
  hasSameDbtModelFieldDeclarations,
  readWorkspaceDbtModelReference,
  WorkspaceDbtModelReferenceSchema,
  hasSameDbtModelOutput,
  type DbtSelectedModelExecutionSql,
  type WorkspaceDbtModelReference,
} from '@dvt/contracts';
import { hasSameConnectionRef } from '@dvt/postgres-projection';
import type { CanonicalNode } from '../../types/canonical';

export function assertLinkedDbtOutput(definition: CanonicalNode, admitted: CanonicalNode): void {
  const observed = readWorkspaceDbtModelReference(admitted)?.observedOutput;
  if (observed == null) throw new Error('Linked Model evidence is unavailable.');
  const current = readWorkspaceDbtModelReference(definition)?.observedOutput;
  if (current != null && !hasSameDbtModelOutput(current, observed))
    throw new Error('Linked Model output has changed.');
}

function assertSelectedModel(
  reference: WorkspaceDbtModelReference,
  selected: WorkspaceDbtModelReference
): void {
  if (reference.canvasId !== selected.canvasId || reference.uniqueId !== selected.uniqueId)
    throw new Error('The dbt output descriptor belongs to another Model.');
  if (!hasSameConnectionRef(reference.connectionRef, selected.connectionRef))
    throw new Error('The dbt Model connection changed.');
  if (!hasSameDbtModelFieldDeclarations(reference.fields, selected.fields))
    throw new Error('The declared dbt Model output changed.');
}

export function bindCanvasDbtOutput(
  definition: CanonicalNode,
  receipt: DbtSelectedModelExecutionSql
): CanonicalNode {
  const reference = readWorkspaceDbtModelReference(definition);
  const { reference: selected, projectRevisionSha256, analysisSha256 } = receipt;
  const { observedOutput } = selected;
  if (reference == null || observedOutput == null)
    throw new Error('The authorized dbt output descriptor is unavailable.');
  if (
    observedOutput.projectRevisionSha256 !== projectRevisionSha256 ||
    observedOutput.analysisSha256 !== analysisSha256
  )
    throw new Error('The dbt output descriptor belongs to another revision.');
  assertSelectedModel(reference, selected);
  return {
    ...definition,
    metadata: {
      ...definition.metadata,
      dbtModelReference: WorkspaceDbtModelReferenceSchema.parse({ ...reference, observedOutput }),
    },
  };
}
