import type { CanvasStagedOperation } from './canvasStagedOperation';
import { createCanvasStagedOperationActions } from './canvasStagedOperationActions';

export function actionsFor(
  state: {
    operations: readonly CanvasStagedOperation[];
    consumedProducerIds?: readonly string[];
  },
  overrides: Partial<Parameters<typeof createCanvasStagedOperationActions>[0]> = {}
): ReturnType<typeof createCanvasStagedOperationActions> {
  return createCanvasStagedOperationActions({
    editable: true,
    start: () => true,
    operations: state.operations,
    setOperations: (update) => {
      state.operations = update(state.operations);
    },
    selectedId: null,
    setSelectedId: () => undefined,
    producerIds: ['left', 'right', 'join', 'first', 'second'],
    consumedProducerIds: state.consumedProducerIds ?? [],
    ...overrides,
  });
}
