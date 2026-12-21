/**
 * Owned concern: bind Code execution lifetime to its accepted file and complete workspace identity.
 * @baseline ADR-0060: a file model cannot borrow a Canvas instance's execution readiness.
 * @decision React keys retire compilation state when authority, scope, target or bytes change.
 * @consequence Late responses for a retired editor session cannot authorize the next session.
 * @version 1.0.0
 */
import type { DbtProjectGraphProjection } from '@dvt/contracts';
import { useRef, useSyncExternalStore } from 'react';

import type { FileContent } from '../../ports/workspace';
import { useSessionContext } from '../../services/AppServicesContext';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { useAuthorizationStore } from '../../stores/authorizationStore';
import { CodeAnalysisCommands } from './CodeAnalysisCommands';
import { CodeModelSqlButton } from './CodeCompiledSqlDialog';
import { codeCommandResource } from './codeProjectResource';
import { CodeModelCommandBar } from './CodeModelCommandBar';
import { useCodeModelExecution } from './useCodeModelExecution';
import { CodeRunParametersDialog } from './CodeRunParametersDialog';
import { resolveCodeModelCommandCopy } from './codeViewCopy';

export function CodeModelCommands({
  file,
  project,
  synchronized,
}: Readonly<{
  file: FileContent;
  project: DbtProjectGraphProjection;
  synchronized: boolean;
}>) {
  const session = useSessionContext();
  const scope = useSyncExternalStore(
    session.subscribeWorkspaceScope,
    session.getWorkspaceScopeSnapshot
  );
  const permissions = useAuthorizationStore((state) => state.userPermissions);
  const principalId = useAuthorizationStore((state) => state.principalId);
  const principalType = useAuthorizationStore((state) => state.principalType);
  const resource = codeCommandResource(project, file);
  if (!resource) return null;
  const modelId = resource.uniqueId;
  const identity = JSON.stringify([
    principalType,
    principalId,
    scope.tenantId,
    scope.projectId,
    scope.environmentId,
    scope.targetAdapter,
    project.authorityBinding,
    project.projectRevision.contentSetSha256,
    project.analysisSha256,
    project.executionTarget,
    file.path,
    file.contentSha256,
    modelId,
    synchronized,
    permissions.canBrowseFiles,
    permissions.canPlan,
    permissions.canRun,
  ]);
  if (resource.resourceType === 'analysis') {
    return (
      <CodeAnalysisCommands
        key={identity}
        project={project}
        file={file}
        entry={resource}
        synchronized={synchronized}
        allowed={permissions.canBrowseFiles === true}
      />
    );
  }
  if (resource.materialized === 'ephemeral') return null;
  return (
    <CodeModelCommandSession
      key={identity}
      file={file}
      project={project}
      modelId={modelId}
      synchronized={synchronized}
    />
  );
}

function ModelSqlAction({
  project,
  file,
  execution,
}: Readonly<{
  project: DbtProjectGraphProjection;
  file: FileContent;
  execution: Pick<ReturnType<typeof useCodeModelExecution>, 'canInspectSql' | 'modelSql'>;
}>) {
  if (!execution.canInspectSql || !project.executionTarget) return null;
  return (
    <CodeModelSqlButton
      key={execution.modelSql ? 'ready' : 'pending'}
      receipt={execution.modelSql}
      targetName={project.executionTarget.targetName}
      fileName={file.name}
      contentSetSha256={project.projectRevision.contentSetSha256}
    />
  );
}

function CodeModelCommandSession(
  props: Readonly<{
    file: FileContent;
    project: DbtProjectGraphProjection;
    modelId: string;
    synchronized: boolean;
  }>
) {
  const execution = useCodeModelExecution(props);
  const language = useApplicationLanguageStore((state) => state.language);
  const compileButton = useRef<HTMLButtonElement>(null);
  const executeButton = useRef<HTMLButtonElement>(null);
  const parametersButton = useRef<HTMLButtonElement>(null);
  const resource = props.project.nodes.find((node) => node.uniqueId === props.modelId);
  const modelName = resource?.name ?? props.modelId;
  return (
    <>
      <CodeModelCommandBar
        {...execution}
        csv={resource?.resourceType === 'seed'}
        compileRef={compileButton}
        executeRef={executeButton}
        parametersRef={parametersButton}
        language={language}
        modelName={modelName}
        synchronized={props.synchronized}
      >
        <ModelSqlAction project={props.project} file={props.file} execution={execution} />
      </CodeModelCommandBar>
      {execution.dialog && execution.parameters && (
        <CodeRunParametersDialog
          command={execution.dialog}
          definitions={execution.parameters}
          modelName={modelName}
          environmentId={execution.environmentId}
          copy={resolveCodeModelCommandCopy(language)}
          overrides={execution.overrides}
          busy={execution.phase !== 'idle'}
          onCancel={execution.cancel}
          onConfirm={execution.confirm}
          returnFocus={() => {
            const triggers = {
              compile: compileButton,
              execute: executeButton,
              parameters: parametersButton,
            };
            if (execution.dialog) triggers[execution.dialog].current?.focus();
          }}
        />
      )}
    </>
  );
}
