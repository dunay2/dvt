/** Move one visible identity without changing the source order or the input array. */
export function reorderCanvasIds(
  orderedIds: readonly string[],
  movedId: string,
  targetId: string,
  placement: 'before' | 'after'
): string[] {
  if (movedId === targetId || !orderedIds.includes(movedId) || !orderedIds.includes(targetId)) {
    return [...orderedIds];
  }

  const next = orderedIds.filter((id) => id !== movedId);
  const targetIndex = next.indexOf(targetId);
  next.splice(placement === 'after' ? targetIndex + 1 : targetIndex, 0, movedId);
  return next;
}
