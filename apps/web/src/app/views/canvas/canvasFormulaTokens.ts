/** Bounded lexical input for the Canvas scalar formula compiler. */
export type FormulaToken = Readonly<{
  kind: 'string' | 'number' | 'name' | 'quoted' | 'symbol';
  value: string;
}>;

function tokenFromMatch(match: RegExpExecArray): FormulaToken {
  const [, text, quoted, number, name, symbol] = match;
  if (text != null) return { kind: 'string', value: text.slice(1, -1).replaceAll("''", "'") };
  if (quoted != null) return { kind: 'quoted', value: quoted.slice(1, -1).replaceAll('""', '"') };
  if (number != null) return { kind: 'number', value: number };
  if (name != null) return { kind: 'name', value: name };
  return { kind: 'symbol', value: symbol! };
}

export function tokenizeFormula(formula: string): FormulaToken[] {
  if (formula.length > 8192) throw new Error('Formula is too long.');
  const source = formula.trimEnd();
  const pattern =
    /\s*(?:('(?:[^']|'')*')|("(?:[^"]|"")*")|(\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|([A-Za-z_][A-Za-z_0-9]*)|(<=|>=|<>|!=|[=<>()+*/,-]))/y;
  const tokens: FormulaToken[] = [];
  while (pattern.lastIndex < source.length) {
    const offset = pattern.lastIndex;
    const match = pattern.exec(source);
    if (match == null) throw new Error('Invalid formula at ' + (offset + 1) + '.');
    tokens.push(tokenFromMatch(match));
  }
  return tokens;
}
