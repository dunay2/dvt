/** Keep only content references in Raven. Read bytes through the canonical integrity check. */
import { readVerifiedArtifactBytes, type IContentAddressedArtifactStore } from '@dvt/artifacts';
import {
  DvtSubstraitSemanticDocumentV1Schema,
  asSha256HexString,
  type PostgresExperimentVariant,
} from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';

import type {
  IPreviewArtifacts,
  PreviewArtifact,
} from '../../../application/ports/canvasPostgresExperiment.js';

type Coordinates = Readonly<{ tenantId: string; sha256: string }>;
type Storage = Readonly<{
  artifactStore: IContentAddressedArtifactStore;
  locateArtifact(identity: Coordinates): string;
  fileReadRoot?: string;
}>;
type Ref = PostgresExperimentVariant['document'];

export class PreviewArtifactRepository implements IPreviewArtifacts {
  constructor(private readonly storage: Storage) {}

  async publish(tenantId: string, variant: PreviewArtifact): Promise<PostgresExperimentVariant> {
    const document = await this.put(
      tenantId,
      jcsCanonicalize(variant.document),
      'application/json'
    );
    const sql = await this.put(tenantId, variant.sql, 'application/sql');
    const statement = await this.put(tenantId, variant.statement, 'application/sql');
    return {
      document,
      sql,
      statement,
      semanticPlanSha256: asSha256HexString(variant.document.semanticPlan.sha256),
    };
  }

  async verify(tenantId: string, variant: PostgresExperimentVariant): Promise<PreviewArtifact> {
    const encoded = await this.get(tenantId, variant.document);
    const document = DvtSubstraitSemanticDocumentV1Schema.parse(JSON.parse(encoded));
    if (document.semanticPlan.sha256 !== variant.semanticPlanSha256)
      throw new Error('Artifact revision mismatch.');
    const sql = await this.get(tenantId, variant.sql);
    const statement = await this.get(tenantId, variant.statement);
    return { document, sql, statement };
  }

  private async put(tenantId: string, content: string, mediaType: string): Promise<Ref> {
    const bytes = Buffer.from(content, 'utf8');
    const sha256 = asSha256HexString(sha256HexUtf8(content));
    const storageUri = this.storage.locateArtifact({ tenantId, sha256 });
    const sizeBytes = bytes.byteLength;
    const receipt = await this.storage.artifactStore.publish({
      tenantId,
      sha256,
      storageUri,
      mediaType,
      sizeBytes,
      bytes,
    });
    if (receipt.storageUri !== storageUri) throw new Error('Unexpected artifact destination.');
    if (receipt.sha256 !== sha256 || receipt.sizeBytes !== sizeBytes)
      throw new Error('Invalid artifact receipt.');
    return { sha256, sizeBytes };
  }

  private async get(tenantId: string, reference: Ref): Promise<string> {
    const storageUri = this.storage.locateArtifact({ tenantId, sha256: reference.sha256 });
    const { fileReadRoot } = this.storage;
    const bytes = await readVerifiedArtifactBytes(
      { ...reference, storageUri },
      {
        maxBytes: reference.sizeBytes,
        artifactLabel: 'Preview',
        uriLabel: 'Preview artifact',
        ...(fileReadRoot ? { fileReadRoot } : {}),
      }
    );
    return Buffer.from(bytes).toString('utf8');
  }
}
