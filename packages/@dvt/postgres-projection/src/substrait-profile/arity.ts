/* Admitted argument counts at proposal and invocation boundaries. */
export function invocationArgumentRange(
  invocation:
    | Readonly<{
        minimumArgumentCount: number;
        maximumArgumentCount?: number | undefined;
      }>
    | undefined
): Readonly<{ minimumArgumentCount: number; maximumArgumentCount?: number }> {
  return invocation == null
    ? { minimumArgumentCount: 1, maximumArgumentCount: 1 }
    : {
        minimumArgumentCount: invocation.minimumArgumentCount,
        ...(invocation.maximumArgumentCount == null
          ? {}
          : { maximumArgumentCount: invocation.maximumArgumentCount }),
      };
}

export function admitsProposedArgumentCount(
  range: Readonly<{ minimumArgumentCount: number; maximumArgumentCount?: number }>,
  proposedCount: number
): boolean {
  return (
    proposedCount > 0 &&
    (range.maximumArgumentCount == null || proposedCount <= range.maximumArgumentCount)
  );
}

export function admitsCompleteArgumentCount(
  range: Readonly<{ minimumArgumentCount: number; maximumArgumentCount?: number }>,
  completeCount: number
): boolean {
  return (
    completeCount >= range.minimumArgumentCount &&
    (range.maximumArgumentCount == null || completeCount <= range.maximumArgumentCount)
  );
}
