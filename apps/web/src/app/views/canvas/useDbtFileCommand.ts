/** Keep the graph selection independent from a single command and its revision-bound target. */
import {
  canTargetDbtFileOperation,
  DbtFileOperationSchema,
  type DbtFileOperation,
  type DbtProjectGraphProjection,
} from '@dvt/contracts';
import { useMemo, useState } from 'react';
import {
  createCanvasExecutionSelectionIntent,
  type CanvasExecutionSelectionIntent,
} from '../../types/canvasExecutionSelection';

type Mode = 'workspace' | DbtFileOperation['command'];
type Choice = Readonly<{ mode: Mode; scope?: string; resourceId?: string }>;
type Input = Readonly<{
  projection: DbtProjectGraphProjection | null;
  selectionIntent: CanvasExecutionSelectionIntent;
  workspaceNodeIds: readonly string[];
  environment: string;
}>;

function currentScope(projection: Input['projection'], environment: string): string {
  if (!projection) return '';
  return JSON.stringify([
    environment,
    projection.authorityBinding.canvasId,
    projection.projectRevision.projectRoot,
    projection.projectRevision.contentSetSha256,
    projection.analysisSha256,
    projection.executionTarget?.targetName,
    projection.executionTarget?.connectionRef.connectionId,
  ]);
}

function commandTargets(
  input: Pick<Input, 'projection' | 'workspaceNodeIds'>,
  mode: Mode
): string[] {
  if (!input.projection || mode === 'workspace') return [];
  const visible = new Set(input.workspaceNodeIds);
  return input.projection.nodes
    .filter((node) => visible.has(node.uniqueId) && canTargetDbtFileOperation(node, mode))
    .map((node) => node.uniqueId)
    .sort();
}

function selectedOperation(
  choice: Choice,
  scope: string,
  targets: readonly string[]
): DbtFileOperation | undefined {
  const { mode, resourceId } = choice;
  if (mode === 'workspace' || choice.scope !== scope) return;
  if (!resourceId || !targets.includes(resourceId)) return;
  return { command: mode, resourceId };
}

export function useDbtFileCommand(input: Input) {
  const [choice, setChoice] = useState<Choice>({ mode: 'workspace' });
  const { mode } = choice;
  const { projection, workspaceNodeIds, selectionIntent, environment } = input;
  const scope = currentScope(projection, environment);
  const targets = useMemo(
    () => commandTargets({ projection, workspaceNodeIds }, mode),
    [projection, workspaceNodeIds, mode]
  );
  const operation = useMemo(
    () => selectedOperation(choice, scope, targets),
    [choice, scope, targets]
  );
  const explicit = mode !== 'workspace';
  const intent = useMemo(
    () =>
      explicit
        ? createCanvasExecutionSelectionIntent(operation ? [operation.resourceId] : [], 'explicit')
        : selectionIntent,
    [explicit, operation, selectionIntent]
  );
  return {
    explicit,
    operation,
    intent,
    blocked: explicit && !operation,
    bar: {
      mode,
      targets,
      resourceId: operation?.resourceId ?? '',
      changeMode(value: string): void {
        const parsed = DbtFileOperationSchema.shape.command.safeParse(value);
        if (value === 'workspace') setChoice({ mode: 'workspace' });
        else if (parsed.success) setChoice({ mode: parsed.data });
      },
      chooseResource(resourceId: string): void {
        setChoice({ mode, scope, resourceId });
      },
    },
  };
}

export type DbtCommandBarModel = ReturnType<typeof useDbtFileCommand>['bar'];
