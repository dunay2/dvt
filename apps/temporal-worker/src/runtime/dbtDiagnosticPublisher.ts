/** Write one protected, bounded dbt observation. Never expose a filesystem or bucket locator. */
import {
  resolveContentAddressedArtifactRuntime,
  type ArtifactStorageSettings,
} from '@dvt/artifacts';
import {
  DBT_DIAGNOSTIC_KIND,
  DBT_DIAGNOSTIC_MAX_BYTES,
  DBT_SAMPLE_MAX_BYTES,
  StoredDbtStepEvidenceSchema,
  DbtStepEvidenceSchema,
  type StepArtifactRef,
} from '@dvt/contracts';
import { sha256HexUtf8 } from '@dvt/crypto';
import type { DbtDiagnosticPublisher } from '@dvt/temporal-dbt-plugin';

import { attachDbtFailureSample } from './dbtFailureSample.js';
type Settings = ArtifactStorageSettings &
  Readonly<{
    DVT_POSTGRES_CREDENTIAL_BINDINGS?: string | undefined;
    DVT_WORKSPACE_FILES_ROOT?: string | undefined;
    DVT_DBT_BUNDLE_FILE_ROOT?: string | undefined;
  }>;

function artifactRuntime(
  env: Settings
): NonNullable<ReturnType<typeof resolveContentAddressedArtifactRuntime>> {
  const root =
    env.DVT_WORKSPACE_FILES_ROOT ?? env.DVT_DBT_BUNDLE_FILE_ROOT ?? env.DVT_CAS_FILE_ROOT;
  if (!root && env.DVT_CAS_BACKEND !== 's3') throw new Error('Artifact root unavailable');
  const runtime = resolveContentAddressedArtifactRuntime(env, root ?? '');
  if (!runtime) throw new Error('Artifact store unavailable');
  return runtime;
}

type ArtifactRuntime = NonNullable<ReturnType<typeof resolveContentAddressedArtifactRuntime>>;

async function publishArtifact(
  runtime: ArtifactRuntime,
  tenantId: string,
  content: string,
  maxBytes: number
): Promise<{ sha256: string; sizeBytes: number }> {
  const bytes = Buffer.from(content, 'utf8');
  if (bytes.byteLength > maxBytes) throw new Error('Evidence exceeds byte limit');
  const sha256 = sha256HexUtf8(content);
  const storageUri = runtime.locateArtifact({ tenantId, sha256 });
  const sizeBytes = bytes.byteLength;
  const receipt = await runtime.artifactStore.publish({
    tenantId,
    sha256,
    storageUri,
    mediaType: 'application/json',
    sizeBytes,
    bytes,
  });
  if (receipt.sha256 !== sha256 || receipt.storageUri !== storageUri)
    throw new Error('Invalid diagnostic receipt');
  if (receipt.sizeBytes !== sizeBytes) throw new Error('Incomplete diagnostic receipt');

  return { sha256, sizeBytes };
}

export function createDbtDiagnosticPublisher(
  env: Settings,
  activityAttempt: () => number
): DbtDiagnosticPublisher {
  return {
    activityAttempt,
    async publish(evidence, source): Promise<StepArtifactRef> {
      const runtime = artifactRuntime(env);
      const step = DbtStepEvidenceSchema.parse(evidence);
      const stored = await attachDbtFailureSample(
        step,
        source,
        env.DVT_POSTGRES_CREDENTIAL_BINDINGS,
        (sample) =>
          publishArtifact(runtime, step.tenantId, JSON.stringify(sample), DBT_SAMPLE_MAX_BYTES)
      );
      const content = JSON.stringify(StoredDbtStepEvidenceSchema.parse(stored));
      const { sha256, sizeBytes } = await publishArtifact(
        runtime,
        step.tenantId,
        content,
        DBT_DIAGNOSTIC_MAX_BYTES
      );
      return {
        artifactKind: DBT_DIAGNOSTIC_KIND,
        sha256,
        sizeBytes,
        storageUri: 'cas:sha256:' + sha256,
        encoding: 'utf-8',
      };
    },
  };
}
