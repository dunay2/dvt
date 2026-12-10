/** Owned concern: resolve compile-time Raven bundle metadata for shell presentation. */
type AppBuildMetadataEnv = Partial<
  Readonly<{
    VITE_APP_VERSION?: string;
    VITE_APP_BUILD_DATE?: string;
    VITE_APP_DEV_STARTED_AT?: string;
  }>
>;

export type CompiledApplicationMetadata = Readonly<{
  productName: 'Raven';
  version: string;
  buildDate: string | null;
  devStartedAt: string | null;
}>;

function readTimestamp(value: string | undefined): string | null {
  const timestamp = Date.parse(value?.trim() ?? '');
  return Number.isNaN(timestamp) ? null : new Date(timestamp).toISOString();
}

export function resolveCompiledApplicationMetadata(
  env: AppBuildMetadataEnv = import.meta.env as AppBuildMetadataEnv
): CompiledApplicationMetadata {
  return {
    productName: 'Raven',
    version: env.VITE_APP_VERSION?.trim() || '0.0.0',
    buildDate: readTimestamp(env.VITE_APP_BUILD_DATE),
    devStartedAt: readTimestamp(env.VITE_APP_DEV_STARTED_AT),
  };
}
