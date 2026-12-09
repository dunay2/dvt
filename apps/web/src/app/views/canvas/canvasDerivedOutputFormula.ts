/** Parse a bounded formula directly into canonical Substrait values. */
import { create } from '@bufbuild/protobuf';
import { PlanSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';
import { formulaNull } from './canvasFormulaNull';
import { tokenizeFormula, type FormulaToken } from './canvasFormulaTokens';
import { formulaBoolean, formulaName, formulaNumber, formulaText } from './canvasFormulaAtoms';
import {
  formulaCall,
  formulaCast,
  type FormulaContext,
  type FormulaField,
  type FormulaValue,
} from './canvasFormulaValues';

export type { FormulaField } from './canvasFormulaValues';
export { describeDerivedOutputFormula, formulaFieldReference } from './canvasFormulaDescription';

const comparators = new Map([
  ['=', 'equal'],
  ['<>', 'not_equal'],
  ['!=', 'not_equal'],
  ['>', 'gt'],
  ['>=', 'gte'],
  ['<', 'lt'],
  ['<=', 'lte'],
]);
const product = new Map([
  ['*', 'multiply'],
  ['/', 'divide'],
]);
const sum = new Map([
  ['+', 'add'],
  ['-', 'subtract'],
]);
const conjunction = new Map([['AND', 'and']]);
const disjunction = new Map([['OR', 'or']]);

class FormulaReader {
  private cursor = 0;
  private depth = 0;
  private mayRejectValue = false;
  private readonly tokens: FormulaToken[];

  constructor(
    private readonly context: FormulaContext,
    formula: string
  ) {
    this.tokens = tokenizeFormula(formula);
  }

  private take(value: string, kind: FormulaToken['kind'] = 'symbol'): boolean {
    const token = this.tokens[this.cursor];
    if (token?.kind !== kind) return false;
    const content = kind === 'name' ? token.value.toUpperCase() : token.value;
    if (content !== value) return false;
    this.cursor += 1;
    return true;
  }

  private requireWords(words: readonly string[], message: string): void {
    for (const word of words) {
      if (!this.take(word, 'name')) throw new Error(message);
    }
  }

  private closeParenthesis(): void {
    if (!this.take(')')) throw new Error('Expected closing parenthesis.');
  }

  private requiredToken(): FormulaToken {
    const token = this.tokens[this.cursor++];
    if (token == null) throw new Error('Incomplete formula.');
    return token;
  }

  private operand(): FormulaValue {
    this.depth += 1;
    if (this.depth > 64) throw new Error('Formula nesting is too deep.');
    try {
      if (!this.take('(')) return this.atom();
      const value = this.readDisjunction();
      this.closeParenthesis();
      return value;
    } finally {
      this.depth -= 1;
    }
  }

  private atom(): FormulaValue {
    if (this.take('-')) return this.negativeNumber();
    const token = this.requiredToken();
    switch (token.kind) {
      case 'number':
        return formulaNumber(token.value);
      case 'string':
        return formulaText(token.value);
      case 'quoted':
        return formulaName(token.value, this.context);
      case 'name':
        return this.namedAtom(token.value);
      default:
        throw new Error('Expected a field, constant or function.');
    }
  }

  private negativeNumber(): FormulaValue {
    const token = this.requiredToken();
    if (token.kind !== 'number') throw new Error('A negative literal requires a number.');
    return formulaNumber('-' + token.value);
  }

  private namedAtom(name: string): FormulaValue {
    if (this.take('(')) return this.parseCall(name);
    switch (name.toUpperCase()) {
      case 'TRUE':
        return formulaBoolean(true);
      case 'FALSE':
        return formulaBoolean(false);
      case 'NULL':
        return formulaNull();
      default:
        return formulaName(name, this.context);
    }
  }

  private parseCall(name: string): FormulaValue {
    const upper = name.toUpperCase();
    if (upper === 'CAST') return this.cast();
    if (upper === 'EXTRACT') return this.extractYear();
    if (this.take(')')) return formulaCall(name, [], this.context);
    const operands = [this.readDisjunction()];
    while (this.take(',')) operands.push(this.readDisjunction());
    this.closeParenthesis();
    return formulaCall(name, operands, this.context);
  }

  private casterType(): string {
    const token = this.requiredToken();
    if (token.kind !== 'name') throw new Error('Expected a CAST target type.');
    const type = token.value.toUpperCase();
    if (['NUMERIC', 'DECIMAL'].includes(type) && this.take('(')) {
      const precision = this.numericModifier();
      const scale = this.take(',') ? this.numericModifier() : '0';
      this.closeParenthesis();
      return `NUMERIC(${precision},${scale})`;
    }
    if (type !== 'DOUBLE') return type;
    this.requireWords(['PRECISION'], 'Expected DOUBLE PRECISION.');
    return 'DOUBLE PRECISION';
  }

  private numericModifier(): string {
    const token = this.requiredToken();
    if (token.kind === 'number' && /^\d+$/.test(token.value)) return token.value;
    throw new Error('Expected an unsigned decimal precision or scale.');
  }

  private cast(): FormulaValue {
    const operand = this.readDisjunction();
    this.requireWords(['AS'], 'CAST requires AS and a target type.');
    const type = this.casterType();
    this.closeParenthesis();
    const cast = formulaCast(operand, type, this.context);
    this.mayRejectValue ||= cast.mayRejectValue;
    return cast.value;
  }

  private extractYear(): FormulaValue {
    this.requireWords(['YEAR', 'FROM'], 'EXTRACT requires YEAR FROM.');
    const value = this.readSum();
    this.requireWords(['AT', 'TIME', 'ZONE'], "EXTRACT requires AT TIME ZONE 'UTC'.");
    const zone = this.requiredToken();
    if (zone.kind !== 'string' || zone.value !== 'UTC')
      throw new Error('Only UTC year extraction is admitted.');
    this.closeParenthesis();
    return formulaCall('extract year (UTC)', [value], this.context);
  }

  private operator(operators: ReadonlyMap<string, string>, kind: 'symbol' | 'name') {
    const token = this.tokens[this.cursor];
    if (token?.kind !== kind) return;
    const op = operators.get(kind === 'name' ? token.value.toUpperCase() : token.value);
    if (op != null) this.cursor += 1;
    return op;
  }

  private binary(
    read: () => FormulaValue,
    operators: ReadonlyMap<string, string>,
    kind: 'symbol' | 'name'
  ) {
    let value = read();
    let op = this.operator(operators, kind);
    while (op != null) {
      value = formulaCall(op, [value, read()], this.context);
      op = this.operator(operators, kind);
    }
    return value;
  }

  private readSum() {
    return this.binary(() => this.binary(() => this.operand(), product, 'symbol'), sum, 'symbol');
  }

  private comparison(): FormulaValue {
    const left = this.readSum();
    if (this.take('IS', 'name')) {
      const negated = this.take('NOT', 'name');
      this.requireWords(['NULL'], 'Expected NULL after IS or IS NOT.');
      return formulaCall(negated ? 'is_not_null' : 'is_null', [left], this.context);
    }
    const op = this.operator(comparators, 'symbol');
    return op == null ? left : formulaCall(op, [left, this.readSum()], this.context);
  }

  private readDisjunction() {
    return this.binary(
      () => this.binary(() => this.comparison(), conjunction, 'name'),
      disjunction,
      'name'
    );
  }

  read(): FormulaValue & Readonly<{ mayRejectValue: boolean }> {
    const value = this.readDisjunction();
    if (this.cursor !== this.tokens.length) throw new Error('Unexpected formula suffix.');
    return { ...value, mayRejectValue: this.mayRejectValue };
  }
}

export function compileDerivedOutputFormula(args: FormulaContext & Readonly<{ formula: string }>) {
  return new FormulaReader(args, args.formula).read();
}

export function validateDerivedOutputFormula(
  args: Readonly<{
    formula: string;
    fields: readonly Omit<FormulaField, 'expression'>[];
    provider: string;
  }>
): boolean {
  return inspectDerivedOutputFormula(args).ok;
}

export function inspectDerivedOutputFormula(
  args: Parameters<typeof validateDerivedOutputFormula>[0]
) {
  try {
    const plan = create(PlanSchema);
    const result = compileDerivedOutputFormula({
      ...args,
      plan,
      fields: args.fields.map((field, ordinal) => ({
        ...field,
        expression: dvtSubstraitExpression.field(ordinal),
      })),
    });
    if (result.expression.rexType.case === 'selection')
      return {
        ok: false as const,
        message: 'Use Output to pass through a field, or compose an expression.',
      };
    return { ok: true as const, ...result, plan };
  } catch (error) {
    return {
      ok: false as const,
      error,
      message: error instanceof Error ? error.message : 'Invalid formula.',
    };
  }
}
