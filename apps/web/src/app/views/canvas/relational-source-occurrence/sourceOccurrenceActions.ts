/** Owned concern: prepare an explicit occurrence intent in the existing discardable session. */
import type { CanvasDvtCompositionInput } from '../canvasDvtCompositionInputCatalog';
import type { CanvasRelationAnalysisSession } from '../canvasRelationAnalysisSession';
import type { SourceOccurrenceRejection } from './sourceOccurrencePolicy';
import {
  createPendingSourceOccurrence,
  pendingSourceOccurrencePublishedFieldIds,
  type PendingSourceOccurrence,
} from './pendingSourceOccurrence';
import { nextSourceOccurrenceAlias } from './sourceOccurrenceAlias';
import { parseOccurrenceAlias } from './renameSourceOccurrence';

type SourceId = CanvasDvtCompositionInput['nodeId'];
type RelationId = PendingSourceOccurrence['read']['binding']['relationId'];
type OutputId = PendingSourceOccurrence['read']['fields'][number]['fieldId'];

type OccurrenceContext = Readonly<{
  editable: boolean;
  session: CanvasRelationAnalysisSession | null;
  revision: number;
  inputs: readonly CanvasDvtCompositionInput[];
  start: () => boolean;
  pending: readonly PendingSourceOccurrence[];
  setPending: (
    update: (current: readonly PendingSourceOccurrence[]) => readonly PendingSourceOccurrence[]
  ) => void;
  selectedId: RelationId | null;
  setSelectedId: (id: RelationId | null) => void;
}>;

type Preference = Readonly<{ id: RelationId; fieldId: OutputId; included: boolean }>;

function allowsField(
  item: PendingSourceOccurrence,
  input: CanvasDvtCompositionInput,
  fieldId: OutputId
): boolean {
  if (item.initialOutputFieldIds == null || item.sourceNodeId !== input.nodeId) return false;
  try {
    return pendingSourceOccurrencePublishedFieldIds(item, input).includes(fieldId);
  } catch {
    return false;
  }
}

function updatePublishedSelection(
  current: readonly PendingSourceOccurrence[],
  input: CanvasDvtCompositionInput,
  { id, fieldId, included }: Preference
): readonly PendingSourceOccurrence[] {
  const index = current.findIndex((item) => item.read.binding.relationId === id);
  const item = current[index];
  const fields = item?.initialOutputFieldIds;
  if (!item || !fields) return current;
  if (!allowsField(item, input, fieldId)) return current;
  if (fields.includes(fieldId) === included) return current;
  const initialOutputFieldIds = included
    ? [...fields, fieldId]
    : fields.filter((field) => field !== fieldId);
  const updated = [...current];
  updated[index] = { ...item, initialOutputFieldIds };
  return updated;
}

function availableAlias(args: OccurrenceContext, id: RelationId, alias: string): string | null {
  const name = parseOccurrenceAlias(alias);
  if (!args.editable || !name.success) return null;
  if (!args.pending.some((item) => item.read.binding.relationId === id)) return null;
  if (args.session?.sourceAliases(args.revision).has(name.data)) return null;
  const sibling = args.pending.some(
    ({ read }) => read.binding.relationId !== id && read.binding.displayName === name.data
  );
  return sibling ? null : name.data;
}

export function createSourceOccurrenceActions(args: OccurrenceContext) {
  const rejection = (id: SourceId): SourceOccurrenceRejection | null => {
    if (!args.editable) return 'read_only';
    const input = args.inputs.find((candidate) => candidate.nodeId === id);
    return input == null || input.fields.length === 0 ? 'unavailable' : null;
  };
  const drop = (id: SourceId): RelationId | null => {
    const input = args.inputs.find((candidate) => candidate.nodeId === id);
    if (input == null || rejection(id) != null) return null;
    const occurrence = createPendingSourceOccurrence(input);
    if (!args.start()) return null;
    const occupied = args.session?.sourceAliases(args.revision) ?? new Set<string>();
    args.setPending((current) => {
      const aliases = new Set([
        ...occupied,
        ...current.map((item) => item.read.binding.displayName),
      ]);
      const displayName = nextSourceOccurrenceAlias(occurrence.read.binding.displayName, aliases);
      return [
        ...current,
        {
          ...occurrence,
          read: { ...occurrence.read, binding: { ...occurrence.read.binding, displayName } },
        },
      ];
    });
    args.setSelectedId(occurrence.read.binding.relationId);
    return occurrence.read.binding.relationId;
  };
  return {
    pending: args.pending,
    selectedId: args.selectedId,
    rejection,
    drop,
    select: (id: RelationId) => {
      const pending = args.pending.find((item) => item.read.binding.relationId === id);
      if (pending == null) return;
      args.setSelectedId(id);
    },
    clearSelection: () => {
      args.setSelectedId(null);
    },
    setOutputIncluded: (id: RelationId, fieldId: OutputId, included: boolean): boolean => {
      if (!args.editable) return false;
      const occurrence = args.pending.find((item) => item.read.binding.relationId === id);
      const input = args.inputs.find((candidate) => candidate.nodeId === occurrence?.sourceNodeId);
      if (!occurrence || !input) return false;
      if (!allowsField(occurrence, input, fieldId)) return false;
      if (!args.start()) return false;
      args.setPending((current) =>
        updatePublishedSelection(current, input, { id, fieldId, included })
      );
      return true;
    },
    rename: (id: RelationId, alias: string): boolean => {
      const displayName = availableAlias(args, id, alias);
      if (displayName == null) return false;
      args.setPending((current) =>
        current.map((item) =>
          item.read.binding.relationId !== id
            ? item
            : {
                ...item,
                read: { ...item.read, binding: { ...item.read.binding, displayName } },
              }
        )
      );
      return true;
    },
  };
}

export type SourceOccurrenceActions = ReturnType<typeof createSourceOccurrenceActions>;
