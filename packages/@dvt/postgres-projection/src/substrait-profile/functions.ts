import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1 } from '@dvt/contracts';

import { countProfile, countValuesProfile } from './count.js';
import { decimalSumProfile } from './decimalSum.js';
import { resolveFunctionReference, type FunctionIdentity } from './functionReference.js';
import { unsupportedProfile, type ProfileInspection } from './inspection.js';
import type { FunctionProfile, ProfileFunction } from './invocation.js';
import { lagProfile } from './lag.js';
import { movingCountProfile, movingDecimalSumProfile } from './movingAggregates.js';
import { roundedAverageProfile } from './roundedAverage.js';
import { rankingWindowProfiles, rowNumberProfile } from './rowNumber.js';
import { sumProfiles } from './sum.js';

/** Executable bindings only. Semantic support remains owned by the contracts catalogue. */
export const functionProfiles = [
  countProfile,
  countValuesProfile,
  rowNumberProfile,
  ...rankingWindowProfiles,
  lagProfile,
  roundedAverageProfile,
  ...sumProfiles,
  decimalSumProfile,
  movingCountProfile,
  movingDecimalSumProfile,
] as const satisfies readonly FunctionProfile[];

function profileKey(kind: ProfileFunction['$typeName'], identity: FunctionIdentity): string {
  return JSON.stringify([kind, identity.urn, identity.name]);
}

const inspectors = new Map<string, FunctionProfile>(
  functionProfiles.map((profile) => [profileKey(profile.kind, profile.identity), profile])
);

type CatalogFunction = (typeof DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries)[number];
type StandardCatalogFunction = Extract<CatalogFunction, { kind: 'standard' }>;

function matchesFunctionOverload(entry: StandardCatalogFunction, name: string): boolean {
  if (!name.includes(':')) return true;
  if (entry.invocation?.signature === name) return true;
  return entry.overloads?.some((overload) => overload.signature === name) === true;
}

function matchesCatalogFunction(entry: CatalogFunction, profile: FunctionProfile): boolean {
  if (entry.category !== profile.category) return false;
  if (entry.kind === 'dvt-extension')
    return (
      entry.identity.urn === profile.identity.urn &&
      entry.invocation.signature === profile.identity.name
    );
  if (entry.kind !== 'standard') return false;
  return matchesStandardIdentity(entry, profile.identity);
}

function matchesStandardIdentity(
  entry: StandardCatalogFunction,
  { name, urn }: FunctionIdentity
): boolean {
  if (entry.profileStatus !== 'supported-profile') return false;
  const identity = entry.identity;
  if (identity.sourceKind !== 'simple-extension' || identity.urn !== urn) {
    return false;
  }
  if (identity.name !== name.split(':')[0]) return false;
  return matchesFunctionOverload(entry, name);
}

export function inspectFunctionProfile(
  plan: Plan,
  fn: ProfileFunction
): ProfileInspection<FunctionProfile> {
  const reference = resolveFunctionReference(plan, fn.functionReference);
  if (!reference.ok) return reference;
  const profile = inspectors.get(profileKey(fn.$typeName, reference.value));
  if (profile == null) return unsupportedProfile('unsupported-function-identity');
  const supported = DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries.some((entry) =>
    matchesCatalogFunction(entry, profile)
  );
  if (!supported) return unsupportedProfile('unsupported-catalogue-capability');
  const inspection = profile.inspect(fn);
  return inspection.ok ? { ok: true, value: profile } : inspection;
}
