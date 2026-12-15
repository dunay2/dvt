/** Preserve typed literal values across Filter and Fetch authoring and inspection. */
import { create } from '@bufbuild/protobuf';
import {
  ExpressionSchema,
  type Expression,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { SubstraitAnalysisError } from '@dvt/substrait-analysis';
import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';

function integer(text: string, bits: number) {
  const value = text.trim();
  if (/^[+-]?\d+$/.test(value)) {
    const n = BigInt(value);
    if (BigInt.asIntN(bits, n) === n) return n;
  }
  throw new SubstraitAnalysisError('invalid_binding', 'Invalid integer filter value.');
}

export function filterLiteral(kind: string, text: string): Expression {
  switch (kind) {
    case 'string':
      return dvtSubstraitExpression.literal({ dataType: 'string', value: text });
    case 'i64':
      return dvtSubstraitExpression.literal({ dataType: 'i64', value: integer(text, 64) });
    case 'i32':
      return create(ExpressionSchema, {
        rexType: {
          case: 'literal',
          value: { literalType: { case: 'i32', value: Number(integer(text, 32)) } },
        },
      });
    default:
      throw new SubstraitAnalysisError('invalid_binding', 'Unsupported filter type.');
  }
}

function literalOperand(expression: Expression | undefined) {
  const rex = expression?.rexType;
  return rex?.case === 'literal' ? rex.value.literalType : undefined;
}

export function filterValue(expression: Expression | undefined, allowIntegers: boolean) {
  const literal = literalOperand(expression);
  switch (literal?.case) {
    case 'string':
      return { dataType: literal.case, value: literal.value };
    case 'i32':
    case 'i64':
      if (allowIntegers) return { dataType: literal.case, value: String(literal.value) };
  }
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
