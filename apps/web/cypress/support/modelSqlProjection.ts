/** Compile the exact projections exercised in the Model SQL layout proof. */
import type { ConnectedSourceRefSchema } from '@dvt/contracts';
import {
  compileModelSqlSource,
  pgColumnRef,
  pgNullTest,
  pgRangeVar,
  sourceFieldType,
} from '@dvt/postgres-projection';
import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';

import {
  decodeDvtSubstraitSemanticDocument,
  type encodeDvtSubstraitSemanticDocument,
} from '../../src/app/views/canvas/canvasDvtSubstraitSemanticDocument';

type Envelope = ReturnType<typeof encodeDvtSubstraitSemanticDocument>;

export const modelSqlSource = 'SELECT country FROM customers';
export const renamedModelSqlSource = 'SELECT country AS region FROM customers';
export const filteredModelSqlSource = `${modelSqlSource} WHERE country IS NOT NULL`;

export function sourceForDocument(document: Envelope): string {
  const { index } = deriveSubstraitSchemas(decodeDvtSubstraitSemanticDocument(document));
  if (index.relations.get(index.rootId)?.fields[0]?.displayName === 'region')
    return renamedModelSqlSource;
  const filtered = [...index.relations.values()].some(
    (entry) => entry.relation.relType.case === 'filter'
  );
  return filtered ? filteredModelSqlSource : modelSqlSource;
}

export function compileJourneyModelSql(
  semantic: Envelope | undefined,
  sourceRef: ReturnType<typeof ConnectedSourceRefSchema.parse>,
  sql = modelSqlSource
): ReturnType<typeof compileModelSqlSource> {
  if (![modelSqlSource, filteredModelSqlSource, renamedModelSqlSource].includes(sql))
    throw new Error(`Unexpected Model SQL layout fixture query: ${sql}`);
  const currentDocument = semantic == null ? null : decodeDvtSubstraitSemanticDocument(semantic);
  const retainedRead =
    currentDocument == null
      ? undefined
      : [...deriveSubstraitSchemas(currentDocument).index.relations.values()].find(
          (entry) => entry.relation.relType.case === 'read'
        );
  return compileModelSqlSource(
    {
      SelectStmt: {
        op: 'SETOP_NONE',
        targetList: [
          {
            ResTarget: {
              val: pgColumnRef('country'),
              ...(sql === renamedModelSqlSource ? { name: 'region' } : {}),
            },
          },
        ],
        fromClause: [pgRangeVar({ table: 'customers' })],
        ...(sql === filteredModelSqlSource
          ? { whereClause: pgNullTest(pgColumnRef('country'), true) }
          : {}),
      },
    },
    {
      currentDocument,
      inputs: [
        {
          nodeId: 'source-customers',
          sqlName: 'customers',
          columns: ['name', 'email', 'country'].map((name) => ({
            id: name,
            name,
            type: sourceFieldType('string', true),
          })),
          source: { sourceRef, names: ['public', 'customers'] },
          retainedRead,
        },
      ],
    }
  );
}
