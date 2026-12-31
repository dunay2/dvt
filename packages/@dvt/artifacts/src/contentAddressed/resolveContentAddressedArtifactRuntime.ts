/** Use one physical CAS location policy for protected API reads and server-side publication. */
import path from 'node:path';

import {
  FileContentAddressedArtifactStore,
  locateFileContentAddressedArtifact,
} from './FileContentAddressedArtifactStore.js';
import type { IContentAddressedArtifactStore } from './IContentAddressedArtifactStore.js';
import {
  createDefaultS3ContentAddressedArtifactStore,
  encodeS3TenantPathSegment,
} from './S3ContentAddressedArtifactStore.js';

export type ArtifactStorageSettings = Readonly<{
  NODE_ENV?: string | undefined;
  DVT_CAS_BACKEND?: 's3' | 'file' | undefined;
  DVT_CAS_S3_BUCKET?: string | undefined;
  DVT_CAS_FILE_ROOT?: string | undefined;
}>;

export type ContentAddressedArtifactRuntime = {
  readonly fileReadRoot?: string;
  readonly artifactStore: IContentAddressedArtifactStore;
  readonly locateArtifact: (identity: {
    readonly tenantId: string;
    readonly sha256: string;
  }) => string;
};

export function resolveContentAddressedArtifactRuntime(
  env: ArtifactStorageSettings,
  workspaceFilesRoot: string
): ContentAddressedArtifactRuntime | undefined {
  if (env.DVT_CAS_BACKEND === 's3') {
    const bucket = env.DVT_CAS_S3_BUCKET;
    if (bucket === undefined) {
      throw new Error('DVT_CAS_S3_BUCKET is required when DVT_CAS_BACKEND=s3');
    }
    return {
      artifactStore: createDefaultS3ContentAddressedArtifactStore(),
      locateArtifact: ({ tenantId, sha256 }) =>
        's3://' + bucket + '/tenants/' + encodeS3TenantPathSegment(tenantId) + '/' + sha256,
    };
  }

  if (env.DVT_CAS_BACKEND === undefined && env.NODE_ENV === 'production') {
    return undefined;
  }

  const rootPath = path.resolve(
    env.DVT_CAS_FILE_ROOT ?? path.join(workspaceFilesRoot, '.dvt', 'cas')
  );
  return {
    artifactStore: new FileContentAddressedArtifactStore({ rootPath }),
    fileReadRoot: rootPath,
    locateArtifact: ({ tenantId, sha256 }) =>
      locateFileContentAddressedArtifact({ rootPath, tenantId, sha256 }),
  };
}
