/** Preserve published output identities only through unique direct canonical values. */
import { TypeSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { toJson } from '@bufbuild/protobuf';
import { allocateDvtFieldId } from '@dvt/contracts';
import { jcsCanonicalize } from '@dvt/crypto';
import {
  deriveSubstraitSchemas,
  type SubstraitDocument,
  type SubstraitSchemas,
  type IndexedRelation,
} from '@dvt/substrait-analysis';

import { checkedSourceAnalysis, directReadOrigin } from './provenance.js';
import { sameReadOccurrences } from './retainedReadAuthority.js';

function directValueKey(analysis: SubstraitSchemas, ordinal: number): string | null {
  const { rootId } = analysis.index;
  const origin = directReadOrigin(analysis, rootId, ordinal);
  const type = analysis.schemas.get(rootId)?.[ordinal]?.type;
  return origin == null || type == null
    ? null
    : jcsCanonicalize([origin, toJson(TypeSchema, type)]);
}

type OutputIdentities = Readonly<{
  fields: IndexedRelation['fields'];
  keys: readonly (string | null)[];
  unique: ReadonlyMap<string, string | null>;
}>;

function outputIdentities(analysis: SubstraitSchemas): OutputIdentities {
  const fields = analysis.index.relations.get(analysis.index.rootId)!.fields;
  const unique = new Map<string, string | null>();
  const keys = fields.map((field) => {
    const key = directValueKey(analysis, field.outputOrdinal);
    if (key != null) unique.set(key, unique.has(key) ? null : field.fieldId);
    return key;
  });
  return { fields, keys, unique };
}

function sameDirectOutputs(before: OutputIdentities, after: OutputIdentities): boolean {
  if (before.keys.length === 0 || before.keys.length !== after.keys.length) return false;
  return after.keys.every(
    (key, index) =>
      key != null &&
      key === before.keys[index] &&
      before.unique.get(key) != null &&
      before.fields[index]!.displayName === after.fields[index]!.displayName
  );
}

function outputReplacements(
  next: SubstraitSchemas,
  before: OutputIdentities,
  after: OutputIdentities
): ReadonlyMap<string, string> {
  const replacements = new Map<string, string>();
  for (const [key, newId] of after.unique) {
    if (newId == null) continue;
    const target = before.unique.get(key);
    if (target == null || target === newId) continue;
    if (next.index.fields.has(target)) replacements.set(target, allocateDvtFieldId());
    replacements.set(newId, target);
  }
  return replacements;
}

export function preserveSqlOutputIdentity(
  document: SubstraitDocument,
  current?: SubstraitDocument | null
): SubstraitDocument {
  if (current == null) return document;
  const old = checkedSourceAnalysis(current);
  const next = deriveSubstraitSchemas(document);
  const before = outputIdentities(old);
  const after = outputIdentities(next);
  // compileModelSqlSource has just encoded the candidate. A matching plan alone
  // cannot identify two same-shaped Read occurrences or the selected outputs.
  const samePlan = current.sidecar.semanticPlanSha256 === document.sidecar.semanticPlanSha256;
  const identicalOutputs = samePlan && sameDirectOutputs(before, after);
  if (identicalOutputs && sameReadOccurrences(old.index, next.index)) return current;
  return remapOutputIds(document, outputReplacements(next, before, after));
}

function remapOutputIds(
  document: SubstraitDocument,
  replacements: ReadonlyMap<string, string>
): SubstraitDocument {
  if (replacements.size === 0) return document;
  const local = (id: string): string => replacements.get(id) ?? id;
  return {
    ...document,
    sidecar: {
      ...document.sidecar,
      fields: document.sidecar.fields.map((field) => ({
        ...field,
        fieldId: local(field.fieldId),
        ...(field.sourceFieldId == null ? {} : { sourceFieldId: local(field.sourceFieldId) }),
        ...(field.parentFieldId == null ? {} : { parentFieldId: local(field.parentFieldId) }),
        ...(field.operandFieldIds == null
          ? {}
          : { operandFieldIds: field.operandFieldIds.map(local) }),
      })),
      relations: document.sidecar.relations.map((binding) =>
        binding.producerRef == null
          ? binding
          : {
              ...binding,
              producerRef: {
                ...binding.producerRef,
                fields: binding.producerRef.fields.map((field) => ({
                  ...field,
                  fieldId: local(field.fieldId),
                })),
              },
            }
      ),
    },
  };
}
