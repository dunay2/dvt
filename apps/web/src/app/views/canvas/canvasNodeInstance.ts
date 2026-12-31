/**
 * Owned concern: allocate an independent instance referencing a registered node definition.
 * @baseline GH-3610: a repeated catalogue drop is a new instance, not a duplicate definition.
 * @decision Keep configuration authority on the definition and reuse secure UUID allocation.
 * @consequence The persisted instance has independent position and name but no configuration copy.
 * @version 1.0.1
 */
import { randomUuidV4 } from '@dvt/crypto';
import { readWorkspaceDbtModelReference, workspaceNodeDefinitionId } from '@dvt/contracts';
import type { CanonicalNode } from '../../types/canonical';

export function createCanvasNodeInstance(
  definition: CanonicalNode,
  existingNames: ReadonlySet<unknown>,
  id: string = randomUuidV4()
): CanonicalNode {
  if (
    workspaceNodeDefinitionId(definition) != null ||
    (definition.role !== 'input' && definition.role !== 'transform')
  )
    throw new Error('Only registered Source or Model definitions can be instantiated.');
  let name = definition.name;
  let ordinal = 2;
  while (existingNames.has(name)) name = `${definition.name} ${ordinal++}`;
  return { ...definition, id, name, definitionId: definition.id, status: 'idle' };
}

/** External definitions must identify the published dbt file without local transformation authority. */
export function isCanvasInstanceDefinition(
  definition: CanonicalNode | undefined,
  id: string,
  discovered: boolean
): definition is CanonicalNode {
  if (!definition || definition.id !== id) return false;
  if (workspaceNodeDefinitionId(definition) != null) return false;
  if (!isProjectResource(definition)) return false;
  return discovered ? isPublishedReference(definition) : true;
}

function isProjectResource(definition: CanonicalNode): boolean {
  if (definition.metadata?.authority === 'dbt-project-files') return false;
  return definition.role === 'input' || definition.kind === 'dvt:transform';
}

function isPublishedReference(definition: CanonicalNode): boolean {
  return (
    readWorkspaceDbtModelReference(definition) != null &&
    definition.metadata?.transformAuthoring == null
  );
}
