/** Owned concern: present authorized workspace choices and dispatch SelectWorkspaceScope. */
import { ChevronDown } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import {
  WORKSPACE_SCOPE_SELECTION_STATUS,
  type WorkspaceScopeIdentity,
} from '../../ports/workspaceScopeSelection';
import { useWorkspaceScopeSelection } from '../../services/AppServicesContext';
import { sameWorkspaceScopeIdentity } from '../../services/session/workspaceScopeSelectionPort';
import { Button } from '../ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import type { ShellTopBarCopy } from './copy';
import { useCanSwitchWorkspace } from './WorkspaceScopeGuard';
import styles from './ShellWorkspaceContext.module.css';

type ScopeChoice = Readonly<{ id: string; label: string }>;

function formatWorkspaceScope(copy: ShellTopBarCopy, scope: WorkspaceScopeIdentity): string {
  return copy.openWorkspace
    .replace('{project}', () => scope.projectName ?? scope.projectId)
    .replace('{environment}', () => scope.environmentId);
}

function ScopeField({
  name,
  label,
  value,
  options,
  onChange,
}: Readonly<{
  name: string;
  label: string;
  value: string;
  options: readonly ScopeChoice[];
  onChange: (id: string) => void;
}>): JSX.Element {
  if (options.length === 1) {
    return (
      <div className={styles.workspaceField}>
        <span>{label}</span>
        <strong className={styles.readOnlyScopeField}>{options[0]?.label}</strong>
      </div>
    );
  }
  return (
    <label className={styles.workspaceField}>
      <span>{label}</span>
      <select name={name} value={value} onChange={(event) => onChange(event.currentTarget.value)}>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function ScopeForm({
  scopes,
  active,
  copy,
  onOpen,
}: Readonly<{
  scopes: readonly WorkspaceScopeIdentity[];
  active: WorkspaceScopeIdentity;
  copy: ShellTopBarCopy;
  onOpen: (scope: WorkspaceScopeIdentity) => boolean;
}>): JSX.Element {
  const canSwitch = useCanSwitchWorkspace();
  const [target, setTarget] = useState(
    () => scopes.find((scope) => sameWorkspaceScopeIdentity(scope, active)) ?? scopes[0] ?? active
  );
  const [rejected, setRejected] = useState(false);
  const tenantScopes = scopes.filter((scope) => scope.tenantId === target.tenantId);
  const projectScopes = tenantScopes.filter((scope) => scope.projectId === target.projectId);
  const candidate = projectScopes.find((scope) => scope.environmentId === target.environmentId);
  const organizations = [...new Set(scopes.map((scope) => scope.tenantId))];
  const projects = new Map(
    tenantScopes.map((scope) => [scope.projectId, scope.projectName ?? scope.projectId])
  );
  const canOpen = candidate != null && !sameWorkspaceScopeIdentity(active, candidate);
  const choose = (scope: WorkspaceScopeIdentity | undefined) => {
    if (scope == null) return;
    setTarget(scope);
    setRejected(false);
  };
  return (
    <form
      data-slot="shell-workspace-scope-selector"
      className={styles.scopeSelector}
      onSubmit={(event) => {
        event.preventDefault();
        if (canOpen && canSwitch()) setRejected(!onOpen(candidate));
      }}
    >
      <ScopeField
        name="tenantId"
        label={copy.tenantScope}
        value={target.tenantId}
        options={organizations.map((id) => ({ id, label: id }))}
        onChange={(id) => choose(scopes.find((scope) => scope.tenantId === id))}
      />
      <ScopeField
        name="projectId"
        label={copy.projectScope}
        value={target.projectId}
        options={[...projects].map(([id, label]) => ({ id, label }))}
        onChange={(id) => choose(tenantScopes.find((scope) => scope.projectId === id))}
      />
      <ScopeField
        name="environmentId"
        label={copy.environmentScope}
        value={target.environmentId}
        options={projectScopes.map(({ environmentId: id }) => ({ id, label: id }))}
        onChange={(id) => choose(projectScopes.find((scope) => scope.environmentId === id))}
      />
      {rejected && (
        <p role="alert" className={styles.scopeWarning}>
          {copy.projectUnavailable}
        </p>
      )}
      <Button type="submit" size="sm" className={styles.scopeSubmit} disabled={!canOpen}>
        {formatWorkspaceScope(copy, target)}
      </Button>
    </form>
  );
}

export function ShellWorkspaceScopeSelector({
  copy,
  projectLabel,
}: Readonly<{
  copy: ShellTopBarCopy;
  projectLabel: string;
}>): JSX.Element {
  const port = useWorkspaceScopeSelection();
  const { availableScopes, selectedScope } = useSyncExternalStore(
    port.subscribeSelection,
    port.getSelection,
    port.getSelection
  );
  const [open, setOpen] = useState(false);
  const projectTitle = `${copy.projectScope}: ${projectLabel}`;
  if (availableScopes.length === 0) {
    return (
      <span
        data-slot="shell-workspace-project-context"
        title={projectTitle}
        className={styles.workspaceProjectLabel}
      >
        {projectLabel}
      </span>
    );
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          data-slot="shell-workspace-scope-trigger"
          aria-label={`${copy.switchWorkspace}: ${projectLabel}`}
          type="button"
          className={styles.workspaceTrigger}
        >
          <span
            data-slot="shell-workspace-project-context"
            title={projectTitle}
            className={styles.workspaceProjectLabel}
          >
            {projectLabel}
          </span>
          <ChevronDown aria-hidden="true" size={14} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label={copy.workspaceContext}>
        {open && (
          <ScopeForm
            scopes={availableScopes}
            active={selectedScope}
            copy={copy}
            onOpen={(scope) => {
              const result = port.selectWorkspaceScope(scope);
              if (result.status !== WORKSPACE_SCOPE_SELECTION_STATUS.selected) return false;
              setOpen(false);
              return true;
            }}
          />
        )}
      </PopoverContent>
    </Popover>
  );
}
