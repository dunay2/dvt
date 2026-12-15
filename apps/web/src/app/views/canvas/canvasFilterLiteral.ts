/** Preserve the integer domain of a filter value across authoring and inspection. */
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

export function filterValue(expression: Expression | undefined, allowIntegers: boolean) {
  const rex = expression?.rexType;
  if (rex?.case !== 'literal') return;
  const literal = rex.value.literalType;
  if (literal.case === 'string') return { dataType: literal.case, value: literal.value };
  if (!allowIntegers) return;
  if (literal.case === 'i32' || literal.case === 'i64')
    return { dataType: literal.case, value: String(literal.value) };
}
