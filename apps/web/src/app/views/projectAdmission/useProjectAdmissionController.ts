/** Owned concern: coordinate project admission within the initiating view's lifetime. */
import {
  PROJECT_ONBOARDING_DEFAULT_ENVIRONMENT_ID,
  ProjectEnvironmentIdSchema,
} from '@dvt/contracts';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';

import { extractHttpErrorReason } from '../../services/api/classifyHttpError';
import { ApiError } from '../../services/api/createApiClient';
import {
  createProjectOnboardingService,
  type CreateProjectResponse,
  type EffectiveProjectWorkspaceContext,
  type ProjectDescriptor,
  type ProjectOnboardingCatalog,
  type ProjectOnboardingService,
} from '../../services/projectOnboarding/projectOnboardingService';
import { SessionContextDiscardedError } from '../../services/session/sessionContextPublication';
import {
  getApplicationLanguage,
  useApplicationLanguageStore,
} from '../../stores/applicationLanguageStore';
import { resolveProjectOnboardingCopy, type ProjectOnboardingCopy } from '../projectOnboardingCopy';

export type ProjectCatalogState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly catalog: ProjectOnboardingCatalog }
  | { readonly kind: 'failed'; readonly message: string };

export type ProjectAdmissionCallbacks = Readonly<{
  onProjectCreated: (response: CreateProjectResponse, signal: AbortSignal) => Promise<void> | void;
  onProjectSelected?: (
    selection: EffectiveProjectWorkspaceContext,
    signal: AbortSignal
  ) => Promise<void> | void;
}>;

type ProjectAdmissionControllerOptions = ProjectAdmissionCallbacks &
  Readonly<{
    service?: ProjectOnboardingService;
    active?: boolean;
    fixedTenantId?: string;
  }>;

export interface ProjectAdmissionBinding {
  readonly catalog: ProjectOnboardingCatalog | null;
  readonly catalogState: ProjectCatalogState;
  readonly copy: ProjectOnboardingCopy;
  readonly selectedTenantId: string;
  readonly fixedTenantId?: string;
  readonly setSelectedTenantId: (tenantId: string) => void;
  readonly initialEnvironmentId: string;
  readonly setInitialEnvironmentId: (environmentId: string) => void;
  readonly description: string;
  readonly setDescription: (description: string) => void;
  readonly projectName: string;
  readonly setProjectName: (name: string) => void;
  readonly submissionState: 'idle' | 'submitting' | 'created';
  readonly formError: string | null;
  readonly hasMultipleOrganizations: boolean;
  readonly canCreateProject: boolean;
  readonly canSubmit: boolean;
  readonly refreshCatalog: () => Promise<void>;
  readonly createProject: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  readonly selectProject: (project: ProjectDescriptor) => Promise<void>;
}

function readableErrorMessage(
  error: unknown,
  fallback: string,
  copy?: ProjectOnboardingCopy
): string {
  if (error instanceof ApiError && copy !== undefined) {
    switch (extractHttpErrorReason(error)) {
      case 'duplicate_project_name':
        return copy.duplicateProjectNameMessage;
      case 'idempotency_conflict':
        return copy.projectCreationConflictMessage;
      default:
        return copy.projectCreationFailureMessage;
    }
  }
  return error instanceof Error && error.message.length > 0 ? error.message : fallback;
}

export function useProjectAdmissionController({
  service,
  active = true,
  fixedTenantId,
  onProjectCreated,
  onProjectSelected,
}: ProjectAdmissionControllerOptions): ProjectAdmissionBinding {
  const projectOnboardingService = useMemo(
    () => service ?? createProjectOnboardingService(),
    [service]
  );
  const language = useApplicationLanguageStore((state) => state.language);
  const copy = resolveProjectOnboardingCopy(language);
  const [catalogState, setCatalogState] = useState<ProjectCatalogState>({ kind: 'loading' });
  const [chosenTenantId, setSelectedTenantId] = useState('');
  const selectedTenantId = fixedTenantId ?? chosenTenantId;
  const [projectName, setProjectName] = useState('');
  const [initialEnvironmentId, setInitialEnvironmentId] = useState<string>(
    PROJECT_ONBOARDING_DEFAULT_ENVIRONMENT_ID
  );
  const [description, setDescription] = useState('');
  const [submissionState, setSubmissionState] = useState<'idle' | 'submitting' | 'created'>('idle');
  const [formError, setFormError] = useState<string | null>(null);
  const lifetimeRef = useRef<AbortController | null>(null);
  const submissionLockedRef = useRef(false);

  const loadCatalog = useCallback(
    async (signal: AbortSignal): Promise<void> => {
      setCatalogState({ kind: 'loading' });
      setFormError(null);
      try {
        const catalog = await projectOnboardingService.listProjects();
        if (signal.aborted) return;
        setCatalogState({ kind: 'ready', catalog });
        setSelectedTenantId(
          catalog.tenants.find((tenant) => tenant.canCreateProject)?.tenantId ??
            catalog.tenants[0]?.tenantId ??
            ''
        );
      } catch (error) {
        if (signal.aborted) return;
        setCatalogState({
          kind: 'failed',
          message: readableErrorMessage(
            error,
            resolveProjectOnboardingCopy(getApplicationLanguage()).failureMessage
          ),
        });
      }
    },
    [projectOnboardingService]
  );

  useEffect(() => {
    if (!active) return;
    const lifetime = new AbortController();
    lifetimeRef.current = lifetime;
    submissionLockedRef.current = false;
    setSubmissionState('idle');
    void loadCatalog(lifetime.signal);
    return () => {
      lifetime.abort();
      if (lifetimeRef.current === lifetime) lifetimeRef.current = null;
    };
  }, [active, loadCatalog]);

  function currentSignal(): AbortSignal | undefined {
    const signal = lifetimeRef.current?.signal;
    return active && !signal?.aborted ? signal : undefined;
  }

  async function refreshCatalog(): Promise<void> {
    const signal = currentSignal();
    if (signal) await loadCatalog(signal);
  }

  function beginSubmission(): AbortSignal | undefined {
    const signal = currentSignal();
    if (!signal || submissionLockedRef.current) return undefined;
    submissionLockedRef.current = true;
    setSubmissionState('submitting');
    setFormError(null);
    return signal;
  }

  const catalog = catalogState.kind === 'ready' ? catalogState.catalog : null;
  const canCreateProject =
    catalog?.tenants.find((tenant) => tenant.tenantId === selectedTenantId)?.canCreateProject ===
    true;
  const trimmedName = projectName.trim();
  const initialEnvironment = ProjectEnvironmentIdSchema.safeParse(initialEnvironmentId);
  const canSubmit =
    active &&
    canCreateProject &&
    trimmedName.length > 0 &&
    initialEnvironment.success &&
    submissionState === 'idle';

  async function createProject(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!canSubmit || !initialEnvironment.success) return;
    const signal = beginSubmission();
    if (!signal) return;
    let response: CreateProjectResponse;
    try {
      response = await projectOnboardingService.createProject({
        tenantId: selectedTenantId,
        name: trimmedName,
        ...(description.trim() ? { description: description.trim() } : {}),
        ...(initialEnvironment.data === PROJECT_ONBOARDING_DEFAULT_ENVIRONMENT_ID
          ? {}
          : { initialEnvironmentId: initialEnvironment.data }),
      });
    } catch (error) {
      if (signal.aborted) return;
      setFormError(readableErrorMessage(error, copy.projectCreationFailureMessage, copy));
      submissionLockedRef.current = false;
      setSubmissionState('idle');
      return;
    }
    await activateCreatedProject(response, signal);
  }

  async function activateCreatedProject(
    response: CreateProjectResponse,
    signal: AbortSignal
  ): Promise<void> {
    if (signal.aborted) return;
    setSubmissionState('created');
    try {
      await onProjectCreated(response, signal);
    } catch (error) {
      if (!signal.aborted && !(error instanceof SessionContextDiscardedError))
        setFormError(copy.projectActivationFailureMessage);
    } finally {
      if (!signal.aborted) submissionLockedRef.current = false;
    }
  }

  async function selectProject(project: ProjectDescriptor): Promise<void> {
    if (!onProjectSelected) return;
    const signal = beginSubmission();
    if (!signal) return;
    try {
      await onProjectSelected(
        {
          tenantId: project.tenantId,
          projectId: project.projectId,
          projectName: project.name,
          environmentId: project.environmentIds[0] ?? 'dev',
        },
        signal
      );
    } catch (error) {
      if (!signal.aborted && !(error instanceof SessionContextDiscardedError))
        setFormError(readableErrorMessage(error, copy.failureMessage));
    } finally {
      if (!signal.aborted) {
        submissionLockedRef.current = false;
        setSubmissionState('idle');
      }
    }
  }

  return {
    catalog,
    catalogState,
    copy,
    selectedTenantId,
    ...(fixedTenantId === undefined ? {} : { fixedTenantId }),
    setSelectedTenantId,
    initialEnvironmentId,
    setInitialEnvironmentId,
    projectName,
    setProjectName,
    description,
    setDescription,
    submissionState,
    formError,
    hasMultipleOrganizations: (catalog?.tenants.length ?? 0) > 1,
    canCreateProject,
    canSubmit,
    refreshCatalog,
    createProject,
    selectProject,
  };
}
