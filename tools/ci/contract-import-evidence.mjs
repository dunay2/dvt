/** Classify literal package references by their TypeScript syntax and original imported name. */
import { dependencySymbols } from './architecture-dependency-guard/module-symbol-references.mjs';
import { collectDescendants, ts } from './architecture-dependency-guard/typescript-source.mjs';

function isModuleLoad(call) {
  const expression = call.expression;
  return (
    expression.kind === ts.SyntaxKind.ImportKeyword ||
    (ts.isIdentifier(expression) && expression.text === 'require')
  );
}

function typeBindings(owner) {
  if (!ts.isImportTypeNode(owner.parent)) return undefined;
  const qualifier = owner.parent.qualifier;
  return qualifier && ts.isIdentifier(qualifier) ? [qualifier.text] : ['*'];
}

function importedBindings(literal) {
  const owner = literal.parent;
  if (ts.isLiteralTypeNode(owner)) return typeBindings(owner);
  if (ts.isExternalModuleReference(owner)) return ['*'];
  if (ts.isCallExpression(owner)) return isModuleLoad(owner) ? ['*'] : undefined;
  if (owner.moduleSpecifier === literal) return dependencySymbols(owner);
  return undefined;
}

function recordReference(literal, bindings, names, { symbols, reasons }) {
  if (bindings.length === 0 || bindings.includes('*')) reasons.add('opaque-import');
  const referenced = bindings.filter((binding) => names.has(binding));
  for (const binding of referenced) symbols.add(binding);
  if (referenced.length && ts.isExportDeclaration(literal.parent)) reasons.add('reexport');
}

export function observeModuleReferences(path, contents, surface) {
  const source = ts.createSourceFile(path, contents, ts.ScriptTarget.Latest, true);
  const symbols = new Set();
  const reasons = new Set();
  const evidence = { symbols, reasons };
  for (const literal of collectDescendants(source, ts.isStringLiteralLike)) {
    const bindings = importedBindings(literal);
    if (!bindings) continue;
    const names = surface.namesFrom(literal.text, path);
    if (!names) continue;
    recordReference(literal, bindings, names, evidence);
    if (source.parseDiagnostics.length) reasons.add('invalid-source');
  }
  return { symbols: [...symbols].sort(), reasons: [...reasons].sort() };
}
