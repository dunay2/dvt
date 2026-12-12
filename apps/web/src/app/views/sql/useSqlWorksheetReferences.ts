/** Own one reference insertion attempt and refuse obsolete scope, connection or buffer completions. */
import { useRef, useState, type RefObject } from 'react';
import type { WorkspaceScope } from '../../ports/sessionContext';
import type { ICanvasTransformSqlQueryPort } from '../../ports/canvasTransformSql';
import {
  useOptionalCanvasTransformSqlQueryPort,
  useSessionContext,
  useDbtSelectedModelAnalysisQueryPort,
} from '../../services/AppServicesContext';
import {
  readWorkspaceDbtModelReference,
  type DbtProjectGraphProjection,
  type SourceObject,
} from '@dvt/contracts';
import type { IDbtSelectedModelAnalysisQueryPort } from '../../ports/dbtSelectedModelAnalysis';
import type { CanonicalNode } from '../../types/canonical';
import { materializeSqlWorksheetDbtModel } from './sqlWorksheetDbtModels';
import {
  canvasDbtModelDefinitionId,
  createCanvasDbtModelDefinition,
} from '../canvas/canvasDbtModelReference';
import { sameWorkspaceScopeIdentity } from '../../services/session/workspaceScopeSelectionPort';
import type {
  SqlWorksheetDragReference,
  SqlWorksheetConnection,
  SqlWorksheetInsertion,
} from './sqlWorksheet.types';
import type { SqlWorksheetMonacoHandle } from './SqlWorksheetMonaco';
import { resolveSqlWorksheetObject, materializeSqlWorksheetNode } from './sqlWorksheetInsertions';
import { projectSqlWorksheetRepairs, type SqlRelationRepair } from './sqlWorksheetRelationRecovery';
import type { useSqlWorksheet } from './useSqlWorksheet';
type Props = Readonly<{ scope: WorkspaceScope; scopeKey: string; prepareSelectOnEmpty?: boolean }>;
type Worksheet = ReturnType<typeof useSqlWorksheet>;
type Catalogue = Readonly<{
  nodes: readonly CanonicalNode[];
  canvasId: string | null;
  fileProject?: DbtProjectGraphProjection;
  objectItems?: readonly SourceObject[];
}>;

type ModelReferenceTarget = Readonly<{
  node: Catalogue['nodes'][number] | undefined;
  canvasId: string | null;
  projection: ICanvasTransformSqlQueryPort | undefined;
}>;
function hasModelReferenceTarget(
  value: ModelReferenceTarget
): value is Required<ModelReferenceTarget> & {
  node: Catalogue['nodes'][number];
  canvasId: string;
  projection: ICanvasTransformSqlQueryPort;
} {
  if (value.node == null) return false;
  if (value.canvasId == null) return false;
  return value.projection != null;
}

async function materializeReference(
  reference: SqlWorksheetDragReference,
  catalogue: Catalogue,
  connection: SqlWorksheetConnection,
  queries: Readonly<{
    native: ICanvasTransformSqlQueryPort | undefined;
    dbt: IDbtSelectedModelAnalysisQueryPort;
  }>
): Promise<SqlWorksheetInsertion> {
  if (reference.kind === 'table') {
    return resolveSqlWorksheetObject(catalogue.objectItems ?? [], reference.id, connection);
  }
  const node = readModelReferenceNode(reference.id, catalogue);
  if (node == null) throw new Error('The Model definition is unavailable.');
  const fileReference = readWorkspaceDbtModelReference(node);
  if (fileReference != null) {
    const project = catalogue.fileProject;
    const revision =
      project?.authorityBinding.canvasId === fileReference.canvasId
        ? project.projectRevision.contentSetSha256
        : undefined;
    return materializeSqlWorksheetDbtModel(node, connection, queries.dbt, revision);
  }
  return materializeNativeModel(node, catalogue, connection, queries.native);
}

function readModelReferenceNode(id: string, catalogue: Catalogue) {
  const current = catalogue.nodes.find((item) => item.id === id);
  const project = catalogue.fileProject;
  if (current != null || project == null) return current;
  const { canvasId } = project.authorityBinding;
  const model = project.nodes.find(
    ({ uniqueId }) => canvasDbtModelDefinitionId(canvasId, uniqueId) === id
  );
  return model == null ? undefined : createCanvasDbtModelDefinition(project, model.uniqueId);
}

function materializeNativeModel(
  node: Catalogue['nodes'][number],
  catalogue: Catalogue,
  connection: SqlWorksheetConnection,
  projection: ICanvasTransformSqlQueryPort | undefined
): Promise<SqlWorksheetInsertion> {
  const target = { node, canvasId: catalogue.canvasId, projection };
  if (!hasModelReferenceTarget(target)) throw new Error('The Model SQL projection is unavailable.');
  return materializeSqlWorksheetNode(target.node, target.canvasId, connection, target.projection);
}

type ReferenceObservation = Readonly<{
  scope: WorkspaceScope;
  connectionId: string | undefined;
  sql: string | undefined;
  attempt: number;
}>;
function sameSqlReferenceObservation(
  expected: ReferenceObservation,
  actual: ReferenceObservation
): boolean {
  if (!sameWorkspaceScopeIdentity(expected.scope, actual.scope)) return false;
  const facts = [
    [expected.connectionId, actual.connectionId],
    [expected.sql, actual.sql],
    [expected.attempt, actual.attempt],
  ];
  return facts.every(([before, after]) => before === after);
}

async function completeSqlReferenceInsertion(
  operation: Readonly<{
    read: () => Promise<SqlWorksheetInsertion>;
    current: () => boolean;
    editor: RefObject<SqlWorksheetMonacoHandle>;
    originalSql: string;
    blankQueryPrefix: string;
    accept: (sql: string, insertion: SqlWorksheetInsertion) => void;
    failed: () => void;
    settled: () => void;
  }>
): Promise<void> {
  try {
    const insertion = await operation.read();
    if (!operation.current()) return;
    const prefix = operation.originalSql.trim() === '' ? operation.blankQueryPrefix : '';
    const sql = operation.editor.current?.insert(prefix + insertion.fragment);
    if (sql != null) operation.accept(sql, insertion);
  } catch {
    if (operation.current()) operation.failed();
  } finally {
    operation.settled();
  }
}

function availableRepairs({
  worksheet,
  catalogue,
}: {
  worksheet: Worksheet;
  catalogue: Catalogue;
}) {
  if (!worksheet.canRun || worksheet.connection == null) return [];
  return projectSqlWorksheetRepairs(worksheet.state, worksheet.connection, catalogue.nodes);
}

export function useSqlWorksheetReferences(
  props: Props,
  worksheet: Worksheet,
  catalogue: Catalogue
) {
  const editor = useRef<SqlWorksheetMonacoHandle>(null);
  const session = useSessionContext();
  const projection = useOptionalCanvasTransformSqlQueryPort();
  const dbt = useDbtSelectedModelAnalysisQueryPort();
  const latest = useRef({ worksheet, catalogue });
  latest.current = { worksheet, catalogue };
  const attempt = useRef(0);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const permittedScope = worksheet.canExecute ? props.scopeKey : null;
  const blankQueryPrefix = props.prepareSelectOnEmpty ? 'SELECT * FROM ' : '';
  async function insert(reference: SqlWorksheetDragReference): Promise<void> {
    const { connection } = worksheet;
    if (reference.scopeKey !== permittedScope) return;
    if (connection?.type !== 'postgres') {
      setFailed(true);
      return;
    }
    const sequence = ++attempt.current;
    const buffer = editor.current?.value();
    if (buffer == null) return;
    const captured: ReferenceObservation = {
      scope: props.scope,
      connectionId: connection.id,
      sql: buffer,
      attempt: sequence,
    };
    const current = () =>
      sameSqlReferenceObservation(captured, {
        scope: session.getWorkspaceScopeSnapshot(),
        connectionId: latest.current.worksheet.state.connectionId ?? undefined,
        sql: editor.current?.value(),
        attempt: attempt.current,
      });
    setPending(true);
    setFailed(false);
    await completeSqlReferenceInsertion({
      read: () =>
        materializeReference(reference, catalogue, connection, { native: projection, dbt }),
      current,
      editor,
      originalSql: buffer,
      blankQueryPrefix,
      accept: (sql, insertion) => latest.current.worksheet.acceptInsertion(sql, insertion),
      failed: () => setFailed(true),
      settled: () => {
        if (sequence === attempt.current) setPending(false);
      },
    });
  }
  function applyRepair(repair: SqlRelationRepair): void {
    if (!sameWorkspaceScopeIdentity(props.scope, session.getWorkspaceScopeSnapshot())) return;
    if (latest.current.worksheet.state !== worksheet.state) return;
    const target = editor.current;
    if (target?.value() !== worksheet.state.sql) return;
    target.replace({ previous: worksheet.state.sql, sql: repair.sql });
    if (target.value() === repair.sql) worksheet.acceptInsertion(repair.sql, repair.insertion);
  }
  const recovery = {
    options: pending ? [] : availableRepairs({ worksheet, catalogue }),
    applyRepair,
  };
  return {
    editor,
    pending,
    failed: failed || worksheet.referenceConnectionMismatch,
    insert,
    recovery,
  };
}
