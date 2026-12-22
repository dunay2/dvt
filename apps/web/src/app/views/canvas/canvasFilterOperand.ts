/** Preserve exact thresholds and admit only value-preserving casts of literals. */
import {
  Expression_Cast_FailureBehavior,
  type Expression,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Type_Decimal } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { SubstraitAnalysisError, decimalLiteralText } from '@dvt/substrait-analysis';
import { decimalThreshold } from './canvasUnaryLiteral';
function supportedLiteral(expression: Expression | undefined) {
  const rex = expression?.rexType;
  if (rex?.case !== 'literal' || rex.value.typeVariationReference !== 0) return;
  return rex.value.literalType;
}

function decimalFromInteger(value: number | bigint, target: Type_Decimal) {
  if (target.typeVariationReference !== 0) return;
  try {
    return readDecimal(decimalThreshold(String(value), target));
  } catch (error) {
    if (!(error instanceof SubstraitAnalysisError)) throw error;
  }
}

function readCast(cast: Extract<Expression['rexType'], { case: 'cast' }>['value']) {
  if (cast.failureBehavior !== Expression_Cast_FailureBehavior.THROW_EXCEPTION) return;
  const literal = supportedLiteral(cast.input);
  if (literal?.case !== 'i32' && literal?.case !== 'i64') return;
  const target = cast.type?.kind;
  if (target?.case === 'decimal') return decimalFromInteger(literal.value, target.value);
  if (target?.case !== 'i64' || target.value.typeVariationReference !== 0) return;
  if (literal.case === 'i32') return { dataType: 'i64', value: String(literal.value) };
}

function readDecimal(decimal: Parameters<typeof decimalLiteralText>[0]) {
  const { scale, precision } = decimal;
  return { dataType: 'decimal', value: decimalLiteralText(decimal), precision, scale };
}
type Threshold = Readonly<{ dataType: string; value: string; precision?: number; scale?: number }>;
export function filterValue(expression: Expression | undefined): Threshold | undefined {
  const rex = expression?.rexType;
  if (rex?.case === 'cast') return readCast(rex.value);
  return readLiteral(supportedLiteral(expression));
}

function readLiteral(literal: ReturnType<typeof supportedLiteral>): Threshold | undefined {
  switch (literal?.case) {
    case 'string':
    case 'i32':
    case 'i64':
      return { dataType: literal.case, value: String(literal.value) };
    case 'decimal':
      return readDecimal(literal.value);
  }
}
