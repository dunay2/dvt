/** Exact LOCAL values. Only canonical declarations can reach the storage DDL. */
export function localDecimal(type: string): { width: number; scale: number } | undefined {
  if (typeof type !== 'string') return undefined;
  const match = /^DECIMAL\(([1-9]\d?),(0|[1-9]\d?)\)$/u.exec(type);
  if (!match) return undefined;
  const width = Number(match[1]);
  const scale = Number(match[2]);
  return width <= 38 && scale <= width ? { width, scale } : undefined;
}

export function acceptsDecimal(type: string, value: unknown): value is string {
  const shape = localDecimal(type);
  if (!shape) return false;
  if (typeof value !== 'string' || value.length > 41) return false;
  const parts = /^-?(0|[1-9]\d*)(?:\.(\d+))?$/u.exec(value);
  if (!parts) return false;
  const fraction = parts[2] ?? '';
  if (fraction.length !== shape.scale) return false;
  return parts[1] === '0' || parts[1]!.length <= shape.width - shape.scale;
}

export function isLocalDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (!/^(?!0000)\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const epoch = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(epoch) && new Date(epoch).toISOString().slice(0, 10) === value;
}
