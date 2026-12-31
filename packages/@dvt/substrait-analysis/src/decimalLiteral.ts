/** Encode the pinned Substrait DECIMAL representation without a binary floating-point conversion. */
import {
  Expression_Literal_DecimalSchema,
  type Expression_Literal_Decimal,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { create } from '@bufbuild/protobuf';

import { invalidSchema } from './schemaTypes.js';

const width = 16;
const maximumPrecision = 38;
type Decimal = Pick<Expression_Literal_Decimal, 'value' | 'precision' | 'scale'>;

function encodedValue(integer: bigint): Uint8Array {
  const bytes = new Uint8Array(width);
  const data = new DataView(bytes.buffer);
  data.setBigUint64(0, BigInt.asUintN(64, integer), true);
  data.setBigInt64(8, integer >> 64n, true);
  return bytes;
}

export function decimalLiteralFromText(text: string): Expression_Literal_Decimal {
  const parts = /^(-?)([0-9]{1,38})(?:\.([0-9]{1,38}))?$/.exec(text);
  if (!parts) return invalidSchema('A decimal literal requires a plain, bounded number.');
  const whole = parts[2]!.replace(/^0+/, '');
  const fraction = parts[3] ?? '';
  const digits = whole + fraction || '0';
  if (digits.length > maximumPrecision)
    return invalidSchema('A decimal literal cannot exceed 38 digits.');
  return create(Expression_Literal_DecimalSchema, {
    value: encodedValue(BigInt(parts[1] + digits)),
    precision: digits.length,
    scale: fraction.length,
  });
}

function validShape({ value, precision, scale }: Decimal): boolean {
  return [
    value.length === width,
    Number.isInteger(precision),
    precision >= 1,
    precision <= maximumPrecision,
    Number.isInteger(scale),
    scale >= 0,
    scale <= precision,
  ].every(Boolean);
}

function decode({ value, precision }: Decimal): bigint {
  const data = new DataView(value.buffer, value.byteOffset, width);
  const integer = (data.getBigInt64(8, true) << 64n) + data.getBigUint64(0, true);
  const limit = 10n ** BigInt(precision);
  if (integer <= -limit || integer >= limit)
    return invalidSchema('Decimal magnitude exceeds its precision.');
  return integer;
}

export function decimalLiteralText(decimal: Decimal): string {
  if (!validShape(decimal))
    return invalidSchema('Expected a 16-byte decimal with a valid precision and scale.');
  const value = decode(decimal);
  if (decimal.scale === 0) return value.toString();
  const digits = (value < 0n ? -value : value).toString().padStart(decimal.scale + 1, '0');
  return (
    (value < 0n ? '-' : '') + digits.slice(0, -decimal.scale) + '.' + digits.slice(-decimal.scale)
  );
}
