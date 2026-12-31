/** Verify the exact bytes in the scoped CAS before parsing any native evidence. */
import { readVerifiedArtifactBytes, type ContentAddressedArtifactRuntime } from '@dvt/artifacts';
import { DBT_DIAGNOSTIC_MAX_BYTES } from '@dvt/contracts';

import type { IDbtStepEvidenceReader } from '../../application/ports/dbtStepEvidence.js';

export class DbtStepEvidenceReader implements IDbtStepEvidenceReader {
  constructor(private readonly runtime: ContentAddressedArtifactRuntime) {}
  async read(
    tenantId: string,
    ref: Readonly<{ sha256: string; sizeBytes: number }>
  ): Promise<unknown> {
    const { fileReadRoot, locateArtifact } = this.runtime;
    const storageUri = locateArtifact({ tenantId, sha256: ref.sha256 });
    const bytes = await readVerifiedArtifactBytes(
      { ...ref, storageUri },
      {
        maxBytes: DBT_DIAGNOSTIC_MAX_BYTES,
        artifactLabel: 'dbt evidence',
        uriLabel: 'dbt step artifact',
        ...(fileReadRoot ? { fileReadRoot } : {}),
      }
    );
    return JSON.parse(Buffer.from(bytes).toString('utf8')) as unknown;
  }
}
