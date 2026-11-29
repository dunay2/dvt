// @vitest-environment jsdom

import { fireEvent, getByRole } from '@testing-library/dom';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { waitForReactQuery, withTestQueryClient } from '../../../testing/reactQueryHarness';
import { AppServicesProvider } from '../../services/AppServicesContext';
import { ApiError } from '../../services/api/createApiClient';
import type { ProjectOnboardingService } from '../../services/projectOnboarding/projectOnboardingService';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { createAppServicesTestOverrides } from '../../../testing/appServicesTestDoubles';
import { ProjectCreationDialog } from './ProjectCreationDialog';
import styles from './ProjectCreationDialog.module.css';
import formStyles from './ProjectCreationForm.module.css';

function buildProjectOnboardingService(
  overrides: Partial<ProjectOnboardingService> = {}
): ProjectOnboardingService {
  return {
    listProjects: async () => ({
      tenants: [{ tenantId: 'organization-a', canCreateProject: true }],
      projects: [],
      integrityFindings: [],
    }),
    createProject: async ({ name }) => ({
      project: {
        tenantId: 'organization-a',
        projectId: 'orders',
        name,
        environmentIds: ['dev'],
      },
      defaultWorkspace: {
        tenantId: 'organization-a',
        projectId: 'orders',
        projectName: name,
        environmentId: 'dev',
      },
    }),
    ...overrides,
  };
}

function projectCreationApiError(reason: string): ApiError {
  return new ApiError({
    message: 'Request to /projects failed (409)',
    endpoint: '/projects',
    statusCode: 409,
    category: 'client',
    responseBody: {
      error: {
        type: 'conflict',
        reason,
      },
    },
  });
}

function requiredElement<T extends HTMLElement = HTMLElement>(
  selector: string,
  parent: ParentNode = document
): T {
  const element = parent.querySelector<T>(selector);
  if (!element) throw new Error('Missing dialog element ' + selector);
  return element;
}

function descriptionOf(control: HTMLElement): HTMLElement {
  const id = control.getAttribute('aria-describedby');
  const description = id && document.getElementById(id);
  if (!description) throw new Error('Missing accessible description for ' + control.tagName);
  return description;
}

describe('ProjectCreationDialog', () => {
  let mounted: Awaited<ReturnType<typeof withTestQueryClient>> | null;

  beforeEach(() => {
    mounted = null;
    useApplicationLanguageStore.getState().configureApplicationLanguage('es');
  });

  afterEach(async () => {
    if (mounted) {
      await mounted.cleanup();
    }
    useApplicationLanguageStore.getState().configureApplicationLanguage('en');
    document.body.replaceChildren();
  });

  it('creates and activates a named project through the shared governed form', async () => {
    const createProject = vi.fn(buildProjectOnboardingService().createProject);
    const activateCreatedProject = vi.fn().mockResolvedValue(undefined);
    const onOpenChange = vi.fn();

    mounted = await withTestQueryClient(
      <AppServicesProvider overrides={createAppServicesTestOverrides()}>
        <ProjectCreationDialog
          activateCreatedProject={activateCreatedProject}
          onOpenChange={onOpenChange}
          open
          service={buildProjectOnboardingService({ createProject })}
        />
      </AppServicesProvider>
    );

    await waitForReactQuery(
      () => document.body.querySelector('input[name="projectName"]') != null,
      { description: 'new project dialog form' }
    );

    expect(document.body.textContent).toContain('Crea un proyecto');
    expect(document.body.textContent).toContain('Nombre del proyecto');
    expect(document.body.textContent).not.toContain('Tenant');
    const dialog = getByRole(document.body, 'dialog');
    const description = descriptionOf(dialog);
    expect(description.textContent).toBe('Empieza desde cero con un proyecto vacío y gobernado.');
    expect(description.classList.contains('sr-only')).toBe(false);
    expect(dialog).toBe(requiredElement('[data-slot="project-creation-dialog"]'));
    const dialogHeader = requiredElement('[data-slot="dialog-header"]', dialog);
    const formBody = requiredElement('[data-slot="project-creation-fields"]', dialog);
    const dialogFooter = requiredElement('[data-slot="dialog-footer"]', dialog);
    const projectIcon = requiredElement('[data-slot="project-creation-icon"]', dialogHeader);
    const projectNameInput = requiredElement<HTMLInputElement>('input[name="projectName"]', dialog);
    const projectNameHelp = descriptionOf(projectNameInput);
    const submitButton = requiredElement<HTMLButtonElement>('button[type="submit"]', dialog);
    expect(dialog.classList).toContain(styles.content);
    expect(dialogHeader.classList).toContain(styles.header);
    expect(projectIcon.getAttribute('aria-hidden')).toBe('true');
    expect(formBody.classList).toContain(styles.fields);
    expect(projectNameHelp.textContent).toBe('Usa un nombre claro y reconocible.');
    expect(projectNameHelp.getAttribute('data-slot')).toBe('project-name-help');
    expect(getByRole(dialog, 'textbox', { name: 'Nombre del proyecto' })).toBe(projectNameInput);
    expect(projectNameInput.closest('label')).toBeNull();
    expect(submitButton.classList).toContain(formStyles.submit);
    expect(submitButton.disabled).toBe(true);
    expect(dialogFooter.classList).toContain(styles.footer);
    expect(requiredElement('[data-slot="label"]', dialog)).toBeDefined();
    expect(requiredElement('[data-slot="input"]', dialog)).toBe(projectNameInput);
    expect(requiredElement('[data-slot="button"]', dialog)).toBeDefined();
    expect(requiredElement('[data-slot="dialog-close"]', dialogFooter)).toBeDefined();
    expect(document.activeElement).toBe(projectNameInput);
    expect(document.body.textContent).not.toContain('Start from');
    expect(document.body.textContent).not.toContain('dbt project');
    expect(document.body.textContent).not.toContain('Snowflake starter');
    expect(document.body.textContent).not.toContain('Data pipeline');

    await act(async () => {
      fireEvent.input(document.body.querySelector('input[name="projectName"]')!, {
        target: { value: 'Ventas' },
      });
      fireEvent.submit(document.body.querySelector('[data-slot="project-creation-form"]')!);
      await Promise.resolve();
    });

    await waitForReactQuery(() => activateCreatedProject.mock.calls.length === 1, {
      description: 'created project activation',
    });
    expect(createProject).toHaveBeenCalledWith({
      tenantId: 'organization-a',
      name: 'Ventas',
    });
    expect(activateCreatedProject).toHaveBeenCalledWith(
      expect.objectContaining({ project: expect.objectContaining({ name: 'Ventas' }) }),
      expect.any(AbortSignal)
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it.each([true, false])(
    'checks the fixed organization grant before creating (granted %s)',
    async (allowed) => {
      const createProject = vi.fn(buildProjectOnboardingService().createProject);
      const service = buildProjectOnboardingService({
        createProject,
        listProjects: async () => ({
          tenants: [
            { tenantId: 'first', canCreateProject: true },
            { tenantId: 'selected', canCreateProject: allowed },
          ],
          projects: [],
          integrityFindings: [],
        }),
      });
      mounted = await withTestQueryClient(
        <AppServicesProvider overrides={createAppServicesTestOverrides()}>
          <ProjectCreationDialog
            open
            fixedTenantId="selected"
            service={service}
            activateCreatedProject={vi.fn()}
            onOpenChange={vi.fn()}
          />
        </AppServicesProvider>
      );
      await waitForReactQuery(() => document.querySelector('input[name="projectName"]') != null);
      const form = document.querySelector<HTMLFormElement>('[data-slot="project-creation-form"]')!;
      expect(form.textContent).toContain('selected');
      expect(form.querySelector('select')).toBeNull();
      const description = getByRole(form, 'textbox', {
        name: 'Descripción del proyecto (opcional)',
      }) as HTMLTextAreaElement;
      expect(description.maxLength).toBe(2000);
      await act(async () => {
        fireEvent.input(description, { target: { value: '  Ventas semanales  ' } });
      });
      await act(async () => {
        fireEvent.input(form.querySelector<HTMLInputElement>('input[name="projectName"]')!, {
          target: { value: 'Orders' },
        });
      });
      expect(form.querySelector<HTMLButtonElement>('[type="submit"]')?.disabled).toBe(!allowed);
      await act(async () => {
        fireEvent.submit(form);
      });
      if (allowed)
        expect(createProject).toHaveBeenCalledWith({
          tenantId: 'selected',
          name: 'Orders',
          description: 'Ventas semanales',
        });
      else expect(createProject).not.toHaveBeenCalled();
    }
  );

  it('localizes the visible dialog hierarchy in English', async () => {
    useApplicationLanguageStore.getState().configureApplicationLanguage('en');

    mounted = await withTestQueryClient(
      <AppServicesProvider overrides={createAppServicesTestOverrides()}>
        <ProjectCreationDialog
          activateCreatedProject={vi.fn()}
          onOpenChange={vi.fn()}
          open
          service={buildProjectOnboardingService()}
        />
      </AppServicesProvider>
    );

    await waitForReactQuery(
      () => document.body.querySelector('input[name="projectName"]') != null,
      { description: 'English new project dialog form' }
    );

    const dialog = document.body.querySelector('[role="dialog"]');
    const descriptionId = dialog?.getAttribute('aria-describedby');
    const description = descriptionId ? document.getElementById(descriptionId) : null;
    const input = document.body.querySelector<HTMLInputElement>('input[name="projectName"]');
    const helpId = input?.getAttribute('aria-describedby');
    const help = helpId ? document.getElementById(helpId) : null;

    expect(document.body.textContent).toContain('Create a new project');
    expect(description?.textContent).toBe('Start from scratch with an empty governed project.');
    expect(help?.textContent).toBe('Use a clear, recognizable name.');
  });

  it.each([
    {
      language: 'es',
      expectedMessage:
        'El proyecto se creó, pero no se pudo abrir. Actualiza los proyectos y ábrelo desde la lista.',
      duplicateMessage: 'Ya existe un proyecto con ese nombre',
    },
    {
      language: 'en',
      expectedMessage:
        'The project was created, but it could not be opened. Refresh projects and open it from the list.',
      duplicateMessage: 'A project with that name already exists',
    },
  ] as const)(
    'keeps the dialog open and reports activation failure truthfully in $language',
    async ({ language, expectedMessage, duplicateMessage }) => {
      useApplicationLanguageStore.getState().configureApplicationLanguage(language);
      const onOpenChange = vi.fn();
      const createProject = vi.fn(buildProjectOnboardingService().createProject);
      const activateCreatedProject = vi
        .fn()
        .mockRejectedValue(projectCreationApiError('duplicate_project_name'));

      mounted = await withTestQueryClient(
        <AppServicesProvider overrides={createAppServicesTestOverrides()}>
          <ProjectCreationDialog
            activateCreatedProject={activateCreatedProject}
            onOpenChange={onOpenChange}
            open
            service={buildProjectOnboardingService({ createProject })}
          />
        </AppServicesProvider>
      );

      await waitForReactQuery(
        () => document.body.querySelector('input[name="projectName"]') != null,
        { description: 'new project dialog form' }
      );

      await act(async () => {
        fireEvent.input(document.body.querySelector('input[name="projectName"]')!, {
          target: { value: 'Ventas' },
        });
        fireEvent.submit(document.body.querySelector('[data-slot="project-creation-form"]')!);
        await Promise.resolve();
      });

      await waitForReactQuery(() => document.body.textContent?.includes(expectedMessage) === true, {
        description: 'activation failure',
      });
      expect(onOpenChange).not.toHaveBeenCalledWith(false);
      expect(document.body.textContent).not.toContain(duplicateMessage);
      expect(
        (document.body.querySelector('input[name="projectName"]') as HTMLInputElement).value
      ).toBe('Ventas');
      expect(
        (document.body.querySelector('button[type="submit"]') as HTMLButtonElement).disabled
      ).toBe(true);

      await act(async () => {
        fireEvent.submit(document.body.querySelector('[data-slot="project-creation-form"]')!);
        await Promise.resolve();
      });
      expect(createProject).toHaveBeenCalledTimes(1);
    }
  );

  it.each([
    {
      language: 'es',
      reason: 'duplicate_project_name',
      expectedMessage:
        'Ya existe un proyecto con ese nombre en esta organización. Elige otro nombre.',
    },
    {
      language: 'en',
      reason: 'duplicate_project_name',
      expectedMessage:
        'A project with that name already exists in this organization. Choose another name.',
    },
    {
      language: 'es',
      reason: 'idempotency_conflict',
      expectedMessage:
        'Ya no se puede confirmar esta solicitud de creación. Cierra el diálogo e inténtalo de nuevo.',
    },
    {
      language: 'es',
      reason: 'future_conflict',
      expectedMessage: 'No se pudo crear el proyecto. Inténtalo de nuevo.',
    },
  ] as const)(
    'presents $reason in $language without exposing transport details',
    async ({ language, reason, expectedMessage }) => {
      useApplicationLanguageStore.getState().configureApplicationLanguage(language);
      const onOpenChange = vi.fn();
      const createProject = vi
        .fn<ProjectOnboardingService['createProject']>()
        .mockRejectedValue(projectCreationApiError(reason));

      mounted = await withTestQueryClient(
        <AppServicesProvider overrides={createAppServicesTestOverrides()}>
          <ProjectCreationDialog
            activateCreatedProject={vi.fn()}
            onOpenChange={onOpenChange}
            open
            service={buildProjectOnboardingService({ createProject })}
          />
        </AppServicesProvider>
      );

      await waitForReactQuery(
        () => document.body.querySelector('input[name="projectName"]') != null,
        { description: 'new project dialog form' }
      );

      const input = document.body.querySelector('input[name="projectName"]') as HTMLInputElement;
      await act(async () => {
        fireEvent.input(input, { target: { value: 'Prueba' } });
        fireEvent.submit(document.body.querySelector('[data-slot="project-creation-form"]')!);
        await Promise.resolve();
      });

      await waitForReactQuery(() => document.body.textContent?.includes(expectedMessage) === true, {
        description: 'localized project creation error',
      });
      expect(document.body.textContent).not.toContain('/projects');
      expect(document.body.textContent).not.toContain('409');
      expect(input.value).toBe('Prueba');
      expect(onOpenChange).not.toHaveBeenCalledWith(false);
    }
  );

  it.each([
    {
      interaction: 'Escape',
      close: () => fireEvent.keyDown(document, { key: 'Escape' }),
    },
    {
      interaction: 'close button',
      close: () => {
        const closeButton = [...document.body.querySelectorAll<HTMLButtonElement>('button')].find(
          (button) => button.textContent?.includes('Cerrar el diálogo de nuevo proyecto')
        );
        fireEvent.click(closeButton!);
      },
    },
    {
      interaction: 'Cancel button',
      close: () => {
        const cancelButton = [...document.body.querySelectorAll<HTMLButtonElement>('button')].find(
          (button) => button.textContent === 'Cancelar'
        );
        fireEvent.click(cancelButton!);
      },
    },
  ])('closes without creating through $interaction', async ({ close }) => {
    const createProject = vi.fn(buildProjectOnboardingService().createProject);
    const onOpenChange = vi.fn();

    mounted = await withTestQueryClient(
      <AppServicesProvider overrides={createAppServicesTestOverrides()}>
        <ProjectCreationDialog
          activateCreatedProject={vi.fn()}
          onOpenChange={onOpenChange}
          open
          service={buildProjectOnboardingService({ createProject })}
        />
      </AppServicesProvider>
    );

    await waitForReactQuery(
      () => document.body.querySelector('input[name="projectName"]') != null,
      { description: 'new project dialog form' }
    );

    await act(async () => {
      close();
    });

    await waitForReactQuery(() => onOpenChange.mock.calls.some(([open]) => open === false), {
      description: 'new project dialog close',
    });
    expect(createProject).not.toHaveBeenCalled();
  });
});
