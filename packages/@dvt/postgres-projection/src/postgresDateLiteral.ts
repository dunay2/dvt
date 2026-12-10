/** Substrait DATE literals use whole days from the Unix epoch, in the range 1000–9999. */
const dayMilliseconds = 86_400_000;
const firstDay = Date.UTC(1000, 0, 1) / dayMilliseconds;
const lastDay = Date.UTC(9999, 11, 31) / dayMilliseconds;

export function isoDateForEpochDay(day: number): string | undefined {
  if (!Number.isInteger(day)) return;
  if (day < firstDay || day > lastDay) return;
  return new Date(day * dayMilliseconds).toISOString().slice(0, 10);
}

export function isoDateEpochDay(value: string): number | undefined {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/u.test(value)) return;
  const day = Date.parse(value + 'T00:00:00Z') / dayMilliseconds;
  // The runtime can roll invalid calendar dates into the following month.
  return isoDateForEpochDay(day) === value ? day : undefined;
}
