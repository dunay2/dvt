import { z } from 'zod';

import { RUNTIME_PROVIDER_VALUES } from '../../types/contracts.js';
import {
  CREDENTIAL_REFERENCE_MESSAGE,
  isCredentialReference,
  isIsoUtcString,
  isNonBlankString,
  isSha256HexString,
  NON_BLANK_STRING_MESSAGE,
  SHA256_HEX_STRING_MESSAGE,
  STRICT_ISO_UTC_STRING_MESSAGE,
} from '../../utils/contractPrimitives.js';
import { DbtVariablesJsonSchema } from '../dbt-project/RunParameters.v1.js';
import { PostgresIdentifierV1Schema } from '../planner/CanvasAuthoringFieldPolicy.v1.js';
import { ConnectionRefSchema } from '../source-import/ConnectedSourceRef.v1.js';
import { PostgresCredentialRefSchema } from '../source-import/SourceImportOperations.v1.js';

import {
  DVT_POSTGRES_MAX_PUBLICATIONS,
  dvtPostgresTargetKey,
} from './DvtPostgresRunBindings.v1.js';

const NonBlankStringSchema = z
  .string()
  .min(1)
  .refine((value) => isNonBlankString(value), {
    message: NON_BLANK_STRING_MESSAGE,
  })
  .brand<'NonBlankString'>();
const IsoUtcStringSchema = NonBlankStringSchema.refine((value) => isIsoUtcString(value), {
  message: STRICT_ISO_UTC_STRING_MESSAGE,
}).brand<'IsoUtcString'>();
const Sha256HexStringSchema = NonBlankStringSchema.refine((value) => isSha256HexString(value), {
  message: SHA256_HEX_STRING_MESSAGE,
}).brand<'Sha256HexString'>();
const CredentialReferenceSchema = NonBlankStringSchema.refine(isCredentialReference, {
  message: CREDENTIAL_REFERENCE_MESSAGE,
});

const ProviderSchema = z.enum(RUNTIME_PROVIDER_VALUES);
export const DbtProjectBundleRefSchema = z
  .object({
    uri: NonBlankStringSchema,
    kind: z.literal('dbt-project-bundle'),
    sha256: Sha256HexStringSchema,
    tenantId: NonBlankStringSchema,
    sizeBytes: z.number().int().nonnegative().optional(),
    expiresAt: IsoUtcStringSchema.optional(),
  })
  .superRefine((input, ctx) => {
    const locatorError = getDbtProjectBundleLocatorValidationError(
      input.uri,
      input.tenantId,
      input.sha256
    );
    if (locatorError !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['uri'],
        message: locatorError,
      });
    }
  })
  .strict();

export const PluginContextValueSchema = z.union([
  NonBlankStringSchema,
  DbtProjectBundleRefSchema,
  ConnectionRefSchema,
]);
export const GenericPluginContextSchema = z
  .record(z.string().min(1), PluginContextValueSchema)
  .refine((ctx) => Object.keys(ctx).length > 0, 'Plugin context must include at least one key');
export const DbtPluginContextSchema = z
  .object({
    projectBundleRef: DbtProjectBundleRefSchema,
    dbtVariablesJson: DbtVariablesJsonSchema.optional(),
    sampleConnectionId: NonBlankStringSchema.optional(),
    sampleCredentialRef: PostgresCredentialRefSchema.optional(),
    targetProfile: NonBlankStringSchema.optional(),
    credentialRef: CredentialReferenceSchema,
  })
  .strict()
  .refine(
    (ctx) => Boolean(ctx.sampleConnectionId) === Boolean(ctx.sampleCredentialRef),
    'Incomplete dbt sample connection'
  );
export type DbtPluginContextSchemaT = z.infer<typeof DbtPluginContextSchema>;
export const DVT_POSTGRES_PLUGIN_CONTEXT_KEY = 'dvt-postgres' as const;
const DvtPostgresRunBindingSchema = z
  .object({
    stepId: NonBlankStringSchema,
    schema: PostgresIdentifierV1Schema,
    relation: PostgresIdentifierV1Schema,
    workloadSha256: Sha256HexStringSchema,
    publicationToken: Sha256HexStringSchema,
    expectedPredecessorToken: z.union([Sha256HexStringSchema, z.literal('absent')]),
  })
  .strict();
export type DvtPostgresRunBindingV1 = z.input<typeof DvtPostgresRunBindingSchema>;

const PublicationsSchema = z
  .array(DvtPostgresRunBindingSchema)
  .min(1)
  .max(DVT_POSTGRES_MAX_PUBLICATIONS)
  .refine(
    (items) => new Set(items.map((item) => item.stepId)).size === items.length,
    'Duplicate publication step'
  )
  .refine(
    (items) => new Set(items.map(dvtPostgresTargetKey)).size === items.length,
    'Duplicate publication target'
  )
  .refine(
    (items) => new Set(items.map((item) => item.publicationToken)).size === items.length,
    'Duplicate publication token'
  );

export const DvtPostgresPluginContextSchema = z
  .object({
    schemaVersion: z.literal('dvt-postgres-run.v1'),
    connectionRef: ConnectionRefSchema.extend({ provider: z.literal('postgres') }).strict(),
    credentialRef: CredentialReferenceSchema,
    publications: PublicationsSchema,
  })
  .strict();
export type DvtPostgresPluginContextSchemaT = z.infer<typeof DvtPostgresPluginContextSchema>;
export const RunExecutionContextRefSchema = z
  .object({
    uri: NonBlankStringSchema,
    sha256: Sha256HexStringSchema,
    schemaVersion: NonBlankStringSchema,
    planId: NonBlankStringSchema,
    planVersion: NonBlankStringSchema,
    pluginCompatibilityFingerprint: Sha256HexStringSchema.optional(),
  })
  .strict();

export const RunExecutionContextSchema = z
  .object({
    schemaVersion: NonBlankStringSchema,
    planId: NonBlankStringSchema,
    planVersion: NonBlankStringSchema,
    planSha256: Sha256HexStringSchema,
    pluginCompatibilityFingerprint: Sha256HexStringSchema.optional(),
    tenantId: NonBlankStringSchema,
    projectId: NonBlankStringSchema,
    environmentId: NonBlankStringSchema,
    targetAdapter: ProviderSchema,
    createdAtIso: IsoUtcStringSchema,
    createdBy: NonBlankStringSchema,
    pluginContexts: z.record(
      z.string().min(1),
      z.union([GenericPluginContextSchema, DvtPostgresPluginContextSchema])
    ),
  })
  .superRefine((input, ctx) => {
    for (const [key, plugin] of Object.entries(input.pluginContexts)) {
      if (key !== DVT_POSTGRES_PLUGIN_CONTEXT_KEY && Array.isArray(plugin.publications)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['pluginContexts', key],
          message: 'Unexpected PostgreSQL publication context',
        });
      }
    }
    const dbtContext = input.pluginContexts['dbt'];
    if (dbtContext !== undefined) {
      addPluginContextIssues('dbt', DbtPluginContextSchema.safeParse(dbtContext), ctx);
    }
    const dvtPostgresContext = input.pluginContexts[DVT_POSTGRES_PLUGIN_CONTEXT_KEY];
    if (dvtPostgresContext !== undefined) {
      addPluginContextIssues(
        DVT_POSTGRES_PLUGIN_CONTEXT_KEY,
        DvtPostgresPluginContextSchema.safeParse(dvtPostgresContext),
        ctx
      );
    }
  })
  .strict();

function addPluginContextIssues(
  contextKey: string,
  result: z.ZodSafeParseResult<unknown>,
  ctx: z.RefinementCtx
): void {
  if (result.success) {
    return;
  }

  for (const issue of result.error.issues) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: issue.message,
      path: ['pluginContexts', contextKey, ...issue.path],
    });
  }
}

export function getDbtProjectBundleLocatorValidationError(
  uri: string,
  tenantId: string,
  sha256: string
): string | undefined {
  let parsedUri: globalThis.URL;
  try {
    parsedUri = new globalThis.URL(uri);
  } catch {
    return 'DBT project bundle URI must be a valid file:// or s3:// locator';
  }

  const scheme = parsedUri.protocol.replace(/:$/, '').toLowerCase();
  const expectedKey = buildCanonicalDbtProjectBundleRelativePath(tenantId, sha256);
  if (scheme === 's3') {
    const actualKey = decodeURIComponent(parsedUri.pathname.replace(/^\/+/, ''));
    return actualKey === expectedKey
      ? undefined
      : `DBT project bundle URI must resolve to s3://${parsedUri.hostname}/${expectedKey}`;
  }
  if (scheme !== 'file') return 'DBT project bundle URI must use file:// or s3://';
  const actualPath = normalizePath(decodedPathname(parsedUri));
  const expectedSuffix = normalizePath(expectedKey);
  if (actualPath.endsWith(expectedSuffix)) return undefined;
  return `DBT project bundle file URI must end with /${expectedSuffix}`;
}

function decodedPathname(uri: globalThis.URL): string {
  return decodeURIComponent(uri.pathname);
}

function normalizePath(value: string): string {
  return value.replace(/\\/g, '/').replace(/^\/+/, '');
}

export function buildCanonicalDbtProjectBundleRelativePath(
  tenantId: string,
  sha256: string
): string {
  return `tenants/${tenantId}/${sha256}`;
}
