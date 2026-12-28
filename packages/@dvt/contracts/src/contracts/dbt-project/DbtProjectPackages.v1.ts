/**
 * Explicit local package installation and its content-addressed receipt.
 * @baseline ADR-0060: Native dbt files own project configuration.
 * @decision Identify approved local packages by name, version and digest and retain the lock digest.
 * @version 1.0.0
 */
import { z } from 'zod';

import { isSha256HexString, SHA256_HEX_STRING_MESSAGE } from '../../utils/contractPrimitives.js';
import { WorkspaceRelativeProjectRootSchema } from '../planner/CanvasAuthoringAuthorityBinding.v1.js';

const digest = z.string().refine(isSha256HexString, SHA256_HEX_STRING_MESSAGE);
const reservedName = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/u;
export const DbtLocalPackageNameSchema = z
  .string()
  .regex(/^[a-z][a-z0-9_]{0,62}$/u)
  .refine((name) => !reservedName.test(name));
export const DbtLocalPackageVersionSchema = z
  .string()
  .max(48)
  .regex(/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/u);
export const DbtProjectPackageApprovalSchema = z
  .object({
    name: DbtLocalPackageNameSchema,
    version: DbtLocalPackageVersionSchema,
    sha256: digest,
  })
  .strict();

export const InstallDbtProjectPackagesCommandSchema = z
  .object({
    schemaVersion: z.literal('install-dbt-project-packages-command.v1'),
    projectRoot: WorkspaceRelativeProjectRootSchema,
  })
  .strict();

export const DBT_LOCAL_PACKAGE_LIMIT = 20;
export const DbtProjectPackagesReceiptSchema = z
  .object({
    schemaVersion: z.literal('dbt-project-packages-receipt.v1'),
    projectRoot: WorkspaceRelativeProjectRootSchema,
    disposition: z.enum(['installed', 'unchanged']),
    lockSha256: digest,
    packages: z
      .array(DbtProjectPackageApprovalSchema)
      .min(1)
      .max(DBT_LOCAL_PACKAGE_LIMIT)
      .refine((items) => new Set(items.map((item) => item.name)).size === items.length),
  })
  .strict();

export type DbtProjectPackageApproval = z.infer<typeof DbtProjectPackageApprovalSchema>;
export type InstallDbtProjectPackagesCommand = z.infer<
  typeof InstallDbtProjectPackagesCommandSchema
>;
export type DbtProjectPackagesReceipt = z.infer<typeof DbtProjectPackagesReceiptSchema>;
