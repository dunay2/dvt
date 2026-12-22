/** Build typed Filter literals and decode Fetch bounds for the unary editor. */
import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Type_Decimal } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { SubstraitAnalysisError, decimalLiteralFromText } from '@dvt/substrait-analysis';

export function integerThreshold(text: string, bits: number) {
  const value = text.trim();
  if (/^[+-]?\d+$/.test(value)) {
    const n = BigInt(value);
    if (BigInt.asIntN(bits, n) === n) return n;
  }
  throw new SubstraitAnalysisError('invalid_binding', 'Invalid integer filter value.');
}

function scaledText(text: string, scale: number) {
  const match = /^([+-]?\d{1,38})(?:\.(\d{1,38}))?$/.exec(text.trim());
  if (!match) throw new SubstraitAnalysisError('invalid_binding', 'Use a plain decimal value.');
  const fraction = match[2] ?? '';
  if (fraction.length > scale || scale > 38)
    throw new SubstraitAnalysisError('invalid_binding', 'Use a decimal within the selected scale.');
  const whole = match[1]!.replace(/^\+/, '');
  return scale === 0 ? whole : whole + '.' + fraction.padEnd(scale, '0');
}
export function decimalThreshold(text: string, { precision, scale }: Type_Decimal) {
  const decimal = decimalLiteralFromText(scaledText(text, scale));
  if (decimal.precision > precision)
    throw new SubstraitAnalysisError('invalid_binding', 'Value exceeds the selected precision.');
  decimal.precision = precision;
  return decimal;
}

function literalOperand(expression: Expression | undefined) {
  const rex = expression?.rexType;
  return rex?.case === 'literal' ? rex.value.literalType : undefined;
}

function nonnegativeInt64(value: bigint): bigint | undefined {
  return value >= 0n && BigInt.asIntN(64, value) === value ? value : undefined;
}

/** Missing bounds and typed NULL are unset. Malformed bounds cannot be edited. */
export function fetchValue(expression: Expression | undefined): bigint | null | undefined {
  if (expression == null) return null;
  const literal = literalOperand(expression);
  switch (literal?.case) {
    case 'i64':
      return nonnegativeInt64(literal.value);
    case 'null':
      return literal.value.kind.case === 'i64' ? null : undefined;
  }
}
