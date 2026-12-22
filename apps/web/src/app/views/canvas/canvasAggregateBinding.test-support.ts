/** PostgreSQL grouping imported through the model SQL compiler. */
import {
  compileModelSqlSource,
  pgColumnRef,
  pgRangeVar,
  pgString,
  sourceFieldType,
} from '@dvt/postgres-projection';
import { deriveSubstraitSchemas, type SubstraitDocument } from '@dvt/substrait-analysis';
import { CanvasRelationAnalysisSession } from './canvasRelationAnalysisSession';
import {
  decodeDvtSubstraitSemanticDocument,
  encodeDvtSubstraitSemanticDocument,
} from './canvasDvtSubstraitSemanticDocument';

export function salesContext(): Parameters<typeof compileModelSqlSource>[1] {
  return {
    inputs: [
      {
        nodeId: 'sales',
        sqlName: 'sales',
        columns: (
          [
            ['linea', 'i32'],
            ['familia', 'string'],
            ['net_cents', 'i64'],
            ['zona', 'string'],
          ] as const
        ).map(([name, type]) => ({ id: name, name, type: sourceFieldType(type, true) })),
        source: {
          names: ['raw', 'sales'],
          sourceRef: {
            schemaVersion: 'connected-source-ref.v1',
            sourceObjectId: 'raw.sales',
            connectionRef: {
              schemaVersion: 'connection-ref.v1',
              provider: 'postgres',
              connectionId: 'warehouse',
            },
          },
        },
      },
    ],
  };
}

export function groupedSales() {
  const keys = [pgColumnRef('linea'), pgColumnRef('familia')];
  const amount = { FuncCall: { funcname: [pgString('sum')], args: [pgColumnRef('net_cents')] } };
  const { document } = compileModelSqlSource(
    {
      SelectStmt: {
        targetList: [
          ...keys.map((val) => ({ ResTarget: { val } })),
          { ResTarget: { name: 'importe', val: amount } },
        ],
        fromClause: [pgRangeVar({ table: 'sales' })],
        groupClause: keys,
      },
    },
    salesContext()
  );
  return document;
}

export function reopen(document: SubstraitDocument) {
  return decodeDvtSubstraitSemanticDocument(encodeDvtSubstraitSemanticDocument(document));
}

export function selectedAggregate(document = groupedSales()) {
  const { index } = deriveSubstraitSchemas(document);
  const aggregate = [...index.relations.values()].find(
    (entry) => entry.relation.relType.case === 'aggregate'
  )!;
  const relationId = aggregate.binding.relationId;
  const session = new CanvasRelationAnalysisSession('qa09');
  session.receive(document);
  return { session, relationId, input: aggregate.inputs[0]!, document };
}
export async function groupingEdit() {
  const selected = selectedAggregate();
  const { session, input, relationId } = selected;
  const fields = (await session.query(input)).bindings;
  const id = (name: string): string => fields.find((f) => f.displayName === name)!.fieldId;
  const request = {
    intent: 'edit' as const,
    relationId,
    expectedRevision: session.revision,
    fieldId: id('linea'),
    additionalGroupFieldIds: [id('familia')],
    aggregateFunction: 'sum' as const,
    measureFieldId: id('net_cents'),
    alias: 'importe',
  };
  return { ...selected, request, id };
}
