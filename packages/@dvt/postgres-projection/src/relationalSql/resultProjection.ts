/** Publish canonical root names and ordering for physical and logical SQL targets. */
import type { ReadRel, Rel } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { PostgresIdentifierV1Schema } from '@dvt/contracts';
import { isSchemaTypeNullable, type SubstraitDocument } from '@dvt/substrait-analysis';

import { pgQualifiedColumnRef, type PostgresAstNode } from '../postgresAst.js';
import { materializePostgresOutput, postgresOutputType } from '../postgresOutputType.js';

import { literalModelSelect } from './literalRow.js';
import { sortAst } from './ordering.js';
import type { SubstraitPostgresAstProjection } from './project.js';
import {
  inputColumns,
  inputRange,
  selectAst,
  unsupported,
  type BoundSelect,
  type SqlInput,
} from './scope.js';

type ResultInput = SqlInput | BoundSelect;

function aliasSelectedOutputNames(names: readonly string[]): readonly string[] {
  const reserved = new Set(names);
  const nextSuffix = new Map<string, number>();
  return names.map((name, ordinal) => {
    let suffix = nextSuffix.get(name);
    if (suffix == null) {
      nextSuffix.set(name, 2);
      return name;
    }
    let alias: string;
    do {
      const numbered = `${name}_${suffix}`;
      alias = PostgresIdentifierV1Schema.safeParse(numbered).success
        ? numbered
        : `column_${ordinal + 1}_${suffix}`;
      suffix += 1;
    } while (reserved.has(alias));
    nextSuffix.set(name, suffix);
    reserved.add(alias);
    return alias;
  });
}

export function projectSqlResult(
  document: SubstraitDocument,
  rootId: string,
  result: ResultInput,
  inputs: SubstraitPostgresAstProjection['projection']['inputs'] = [],
  resultMode: 'publication' | 'selected-relation' | 'materialization' = 'publication'
): SubstraitPostgresAstProjection {
  const root = document.plan.relations[0]!.relType;
  if (root.case !== 'root') return unsupported('Root relation is absent.');
  const declaredNames = root.value.names;
  if (
    declaredNames.some((name) => !PostgresIdentifierV1Schema.safeParse(name).success) ||
    (resultMode !== 'selected-relation' && new Set(declaredNames).size !== declaredNames.length)
  )
    return unsupported('Root outputs require unique PostgreSQL identifiers.');
  const names =
    resultMode === 'selected-relation' ? aliasSelectedOutputNames(declaredNames) : declaredNames;
  const ast = projectResultAst(result, names, resultMode === 'materialization', root.value.input);
  const order = result.orderBy.map((key) => ({
    ...key,
    name: /^c\d+$/.test(key.name) ? names[Number(key.name.slice(1))] : undefined,
  }));
  return {
    ast,
    orderBy:
      order.length > 0 && order.every((key) => key.name != null)
        ? order.map((key) => ({ ...key, name: key.name! }))
        : null,
    projection: {
      inputs,
      resultRelationId: rootId,
      outputs: result.fields.map((field, outputOrdinal) => ({
        name: names[outputOrdinal]!,
        outputOrdinal,
        dataType: field.type.kind.case === 'unbound' ? 'unknown' : field.type.kind.case!,
        postgresType: postgresOutputType(field.type),
        nullable: isSchemaTypeNullable(field.type),
      })),
    },
  };
}

function projectResultAst(
  result: ResultInput,
  names: readonly string[],
  materializing: boolean,
  input: Rel | undefined
): PostgresAstNode {
  const literal = materializing ? undefined : literalRead(input);
  if (literal != null) return literalModelSelect(literal, names);
  return selectAst([], [inputRange(result, 'result')], {
    ...('range' in result ? result.clauses : {}),
    targetList: resultTargets(result, names, materializing),
    ...(result.orderBy.length === 0
      ? {}
      : {
          sortClause: result.orderBy.map((key) => sortAst(orderValue(result, key.name), key)),
        }),
  });
}

function resultTargets(
  result: ResultInput,
  names: readonly string[],
  materializing: boolean
): readonly PostgresAstNode[] {
  const columns = inputColumns(result, 'result');
  const naturalNames = 'range' in result ? result.naturalNames : undefined;
  return names.map((name, ordinal) => {
    const column = columns[ordinal]!;
    const val = materializing
      ? materializePostgresOutput(column, result.fields[ordinal]!.type)
      : column;
    if (column === val && naturalNames?.[ordinal] === name) return { ResTarget: { val } };
    return { ResTarget: { name, val } };
  });
}

function orderValue(result: ResultInput, name: string): PostgresAstNode {
  if ('range' in result) return result.columns[Number(name.slice(1))]!;
  return pgQualifiedColumnRef('result', name);
}

function literalRead(input: Rel | undefined): ReadRel | undefined {
  const relation = input?.relType;
  if (relation?.case !== 'read') return undefined;
  return relation.value.readType.case === 'virtualTable' ? relation.value : undefined;
}
