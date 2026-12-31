import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';

import {
  DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1,
  type DvtSubstraitStandardCapabilityV1,
} from '@dvt/contracts';
import ts from 'typescript';
import { expect, it } from 'vitest';

import { functionProfiles } from '../src/substrait-profile/functions.js';

function admitsSignature(entry: DvtSubstraitStandardCapabilityV1, name: string): boolean {
  if (!name.includes(':')) return true;
  if (entry.invocation?.signature === name) return true;
  return entry.overloads?.some((overload) => overload.signature === name) === true;
}

it('binds each executable validator to exactly one standard or explicitly admitted extension signature', () => {
  const keys = functionProfiles.map((profile) => JSON.stringify([profile.kind, profile.identity]));
  expect(new Set(keys).size).toBe(keys.length);
  for (const profile of functionProfiles) {
    const entries = DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries.filter((entry) => {
      if (entry.kind === 'dvt-extension') {
        return [
          entry.entryId === 'dvt/postgres-numeric/v1/window-function/round_avg',
          profile.category === entry.category,
          entry.profileStatus === 'supported-profile',
          entry.identity.urn === profile.identity.urn,
          entry.identity.urn === 'extension:io.github.dunay2.dvt:postgres_numeric_v1',
          entry.invocation.signature === profile.identity.name,
          entry.invocation.signature === 'round_avg:i64_dec',
          entry.admission.boundedVersion === '1.0.0',
          entry.admission.targetConformance.targetId === 'postgres',
          entry.admission.targetConformance.status === 'provider-accepted',
        ].every(Boolean);
      }
      if (entry.kind !== 'standard' || entry.identity.sourceKind !== 'simple-extension')
        return false;
      return [
        entry.category === profile.category,
        entry.profileStatus === 'supported-profile',
        entry.identity.urn === profile.identity.urn,
        entry.identity.name === profile.identity.name.split(':')[0],
        admitsSignature(entry, profile.identity.name),
      ].every(Boolean);
    });
    expect(entries).toHaveLength(1);
  }
});

function allowedProfileImport(target: string, names: readonly string[]): boolean {
  if (target === '@dvt/contracts' || target.startsWith('@buf/')) return true;
  return target.startsWith('./') && names.includes(target.slice(2).replace(/\.js$/, '.ts'));
}

function assertStaticDependency(node: ts.Node, name: string): void {
  if (!ts.isCallExpression(node)) return;
  const { expression } = node;
  const dynamicImport = expression.kind === ts.SyntaxKind.ImportKeyword;
  const requireCall = ts.isIdentifier(expression) && expression.text === 'require';
  expect(dynamicImport || requireCall, `${name}: dynamic dependency`).toBe(false);
}

function inspectProfileImports(node: ts.Node, name: string, names: readonly string[]): void {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
    const specifier = node.moduleSpecifier;
    if (specifier != null && ts.isStringLiteral(specifier)) {
      expect(allowedProfileImport(specifier.text, names), `${name} -> ${specifier.text}`).toBe(
        true
      );
    }
  }
  assertStaticDependency(node, name);
  ts.forEachChild(node, (child) => inspectProfileImports(child, name, names));
}

it('keeps the profile component independent of SQL, rendering, Web and runtime dependencies', () => {
  const directory = new URL('../src/substrait-profile/', import.meta.url);
  const names = readdirSync(directory).filter((name) => name.endsWith('.ts'));
  expect(names.length).toBeGreaterThan(0);
  for (const name of names) {
    const file = new URL(name, directory);
    const ast = ts.createSourceFile(
      fileURLToPath(file),
      readFileSync(file, 'utf8'),
      ts.ScriptTarget.Latest,
      true
    );
    inspectProfileImports(ast, name, names);
  }
});
