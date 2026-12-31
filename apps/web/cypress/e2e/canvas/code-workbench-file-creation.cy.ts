/** Prove explicit Explorer creation/import through the existing scoped file transport. */
import { sha256HexUtf8 } from '@dvt/crypto';

import type {
  FileContent,
  IWorkspaceFileContentCommandPort,
  WorkspaceFileSaveReceipt,
} from '../../../src/app/ports/workspace';
import { APPLICATION_LANGUAGE_STORAGE_KEY } from '../../../src/app/stores/applicationLanguageStore';
import { contextFixture } from '../../../src/app/views/code/codeWorkspaceFileContext.test-support';
import {
  CODE_WRITE_SCOPES,
  stubCodeWorkbenchBootstrapApis,
} from '../../support/codeWorkbench/bootstrap';
import { getE2eApiCalls, stubE2eApi, stubE2eJsonApi } from '../../support/e2eApiStub';
import { visitWithE2eWorkspaceSession } from '../../support/workspaceSession';

const commitMessage = 'Adjust task query';

function stubOperationVersionHistory(file: FileContent, original: string, revision: string): void {
  const { path } = file;
  const initial = {
    path,
    commitSha: revision,
    shortSha: revision.slice(0, 7),
    authorName: 'Ada',
    authoredAt: file.lastModified,
    subject: 'Initial version',
  };
  const entries = [initial];
  stubE2eApi('GET', /\/workspace\/file-history\/.+/, ({ url }) => ({
    body: url.pathname.endsWith(revision)
      ? { path, commitSha: revision, content: original }
      : entries,
  }));
  stubE2eApi('POST', /\/workspace\/file-history\/.+/, ({ body }) => {
    expect(body).to.deep.equal({
      expectedContentSha256: file.contentSha256,
      message: commitMessage,
    });
    const commitSha = 'b'.repeat(40);
    entries.unshift({
      ...initial,
      commitSha,
      shortSha: commitSha.slice(0, 7),
      subject: commitMessage,
    });
    return { body: { kind: 'committed', commitSha } };
  });
  stubE2eApi('POST', /\/workspace\/files\/.+/, ({ body }) => {
    expect(body).to.deep.equal({
      content: original,
      expectedRevision: { kind: 'content_sha256', value: file.contentSha256 },
    });
    file.content = original;
    file.contentSha256 = sha256HexUtf8(original);
    return { body: { ...file, kind: 'saved', disposition: 'updated' } };
  });
}

function createExplorerFileWithKeyboard(): void {
  cy.get('button[aria-label="New file"]').should('be.visible').and('be.enabled').focus();
  cy.press(Cypress.Keyboard.Keys.SPACE);
  cy.get('[role="dialog"]')
    .should('be.visible')
    .within(() => {
      cy.contains('label', 'File path')
        .invoke('attr', 'for')
        .then((id) =>
          cy
            .get(`#${CSS.escape(id!)}`)
            .clear()
            .type('models/new.sql')
        );
      cy.contains('label', 'Initial content')
        .invoke('attr', 'for')
        .then((id) => cy.get(`#${CSS.escape(id!)}`).type('select 42 as id'));
      cy.screenshot('explorer-file-draft');
      cy.contains('button', 'Create file').click();
    });
}

it('compiles the current Snowflake task buffer and marks syntax errors before saving', () => {
  const path = 'operations/tarea.task.sql';
  const content = 'CREATE TASK tarea AS SELECT 2;';
  const action = '[data-slot="code-compile-operation"]';
  const status = '[data-slot="code-operation-compilation-status"]';
  const editor = '[data-testid="monaco-code-editor"]';
  stubCodeWorkbenchBootstrapApis();
  stubE2eJsonApi('GET', '/workspace/files', [{ path, name: 'tarea.task.sql', kind: 'file' }]);
  stubE2eJsonApi('GET', /\/workspace\/files\/.+/, {
    path,
    name: 'tarea.task.sql',
    language: 'sql',
    content,
    contentSha256: sha256HexUtf8(content),
    lastModified: '2026-11-19T19:00:00Z',
  });
  stubE2eJsonApi('GET', /\/workspace\/file-history\/.+/, []);
  visitWithE2eWorkspaceSession('/canvas', {
    onBeforeLoad: (window) =>
      window.localStorage.setItem(
        APPLICATION_LANGUAGE_STORAGE_KEY,
        JSON.stringify({ state: { language: 'es' }, version: 0 })
      ),
  });
  cy.get('[data-slot="shell-project-code-command"]').click();
  cy.get(`${editor} .view-lines`).should('contain.text', 'tarea');
  cy.clock(Date.now(), ['setTimeout', 'clearTimeout']);
  cy.get(`${editor} textarea.inputarea`).type("{ctrl+end}{enter}P'K", { force: true });
  cy.get(action).should('contain.text', 'Compilar').click();
  cy.get(status).should('contain.text', 'Error de sintaxis en la línea 2, columna 1.');
  cy.get(`${editor} .squiggly-error`).should('exist');

  cy.get(`${editor} textarea.inputarea`).type('{shift+home}{backspace}', { force: true });
  cy.get(status).should('not.exist');
  cy.get(action).click();
  cy.get(status).should('contain.text', 'Sintaxis de Snowflake correcta.');
  cy.get(`${editor} .squiggly-error`).should('not.exist');
  cy.then(() => {
    expect(getE2eApiCalls(/\/workspace\/files\/.+/, 'POST')).to.have.length(0);
    expect(getE2eApiCalls('/runs/start', 'POST')).to.have.length(0);
  });
});

it('compares and restores a Git version of the selected operation through the Code editor', () => {
  const path = 'operations/tarea.task.sql';
  const file = {
    path,
    name: 'tarea.task.sql',
    language: 'sql',
    content: 'CREATE TASK tarea AS SELECT 2;',
    contentSha256: sha256HexUtf8('CREATE TASK tarea AS SELECT 2;'),
    lastModified: '2026-11-19T19:00:00Z',
  };
  const original = 'CREATE TASK tarea AS SELECT 1;';
  const revision = 'a'.repeat(40);
  stubCodeWorkbenchBootstrapApis(CODE_WRITE_SCOPES);
  stubE2eJsonApi('GET', '/workspace/files', [{ path, name: file.name, kind: 'file' }]);
  stubE2eApi('GET', /\/workspace\/files\/.+/, () => ({ body: file }));
  stubOperationVersionHistory(file, original, revision);
  visitWithE2eWorkspaceSession('/canvas', {
    onBeforeLoad: (window) =>
      window.localStorage.setItem(
        APPLICATION_LANGUAGE_STORAGE_KEY,
        JSON.stringify({ state: { language: 'en' }, version: 0 })
      ),
  });
  cy.get('[data-slot="shell-project-code-command"]').click();
  cy.get('[data-testid="monaco-code-editor"]').should('be.visible');
  const properties = '[role="region"][aria-label="File properties"]';
  cy.get(properties).should('not.contain.text', 'Loaded version modified');
  cy.get(`${properties} [data-slot="code-file-version-history"]`).within(() => {
    cy.get('input[maxlength="200"]').type(commitMessage);
    cy.contains('button', /^Commit$/).click();
    cy.contains('Commit created.').should('be.visible');
    cy.contains('button', commitMessage).should('be.visible');
    cy.get('li button').should(($rows) => {
      expect($rows).to.have.length(2);
      expect($rows[0]!.getBoundingClientRect().bottom).to.be.at.most(
        $rows[1]!.getBoundingClientRect().top
      );
    });
    cy.contains('button', 'Initial version').click();
  });
  cy.get('[role="dialog"]')
    .should('be.visible')
    .within(() => {
      cy.get('[data-testid="monaco-diff-viewer"] .view-lines').should('be.visible');
      cy.contains('button', 'Restore version').should('be.enabled').click();
    });
  cy.get('[role="dialog"]').should('not.exist');
  cy.contains(`${properties} button`, 'Initial version').should('be.focused');
  cy.get('[data-testid="monaco-code-editor"] .view-lines').should((lines) => {
    expect(lines.text().replace(/\u00a0/g, ' ')).to.contain(original);
  });
  cy.wrap(null).should(() => {
    expect(getE2eApiCalls(/\/workspace\/files\/.+/, 'POST')).to.have.length(1);
  });
});

function stubCreateOnlyExplorerFiles({
  file,
  project,
  importedContent,
}: Pick<ReturnType<typeof contextFixture>, 'file' | 'project'> & {
  importedContent: string;
}): string[] {
  const files: FileContent[] = [file];
  const writes: string[] = [];
  stubCodeWorkbenchBootstrapApis(CODE_WRITE_SCOPES);
  stubE2eApi('GET', '/workspace/files', () => ({
    body: files.map(({ path, name }) => ({ path, name, kind: 'file' })),
  }));
  stubE2eApi('GET', /\/workspace\/files\/.+/, ({ url }) => {
    const path = decodeURIComponent(url.pathname.slice('/workspace/files/'.length));
    const accepted = files.find((candidate) => candidate.path === path);
    expect(accepted, 'only accepted file bytes may be opened').not.to.equal(undefined);
    return { body: accepted };
  });
  // The controlled write transport owns this journey; the passive bootstrap is unchanged.
  stubE2eApi('POST', /\/workspace\/files\/.+/, ({ url, body }) => {
    const path = decodeURIComponent(url.pathname.slice('/workspace/files/'.length));
    const input = body as Pick<
      Parameters<IWorkspaceFileContentCommandPort['saveFileContent']>[0],
      'content' | 'expectedRevision'
    >;
    expect(input.expectedRevision).to.deep.equal({ kind: 'absent' });
    expect(
      files.some((candidate) => candidate.path === path),
      'an existing file cannot be overwritten'
    ).to.equal(false);
    expect(input.content).to.equal(writes.length === 0 ? 'select 42 as id' : importedContent);
    const contentSha256 = sha256HexUtf8(input.content);
    const created: FileContent = {
      path,
      name: path.slice(path.lastIndexOf('/') + 1),
      language: 'sql',
      content: input.content,
      contentSha256,
      lastModified: '2026-11-13T00:00:00Z',
    };
    files.push(created);
    writes.push(path);
    const receipt: WorkspaceFileSaveReceipt = {
      kind: 'saved',
      disposition: 'created',
      path,
      contentSha256,
      lastModified: created.lastModified,
    };
    return { body: receipt };
  });
  stubE2eJsonApi('GET', '/workspace/dbt/graph', project);
  return writes;
}

function switchProjectFileTabs(writes: readonly string[]): void {
  const files = '[data-slot="workbench-document-strip"] [data-slot="canvas-code-main-tab"]';
  const editor = '[data-slot="workspace-file-code-editor"]';
  cy.contains(files, 'models/new.sql').click();
  cy.get(editor).should('have.attr', 'data-file-path', 'models/new.sql');
  cy.contains(files, 'models/imported.sql').click();
  cy.get(editor).should('have.attr', 'data-file-path', 'models/imported.sql');
  cy.get(files)
    .filter(':contains("models/imported.sql")')
    .should('have.length', 1)
    .and('have.attr', 'aria-selected', 'true')
    .and('have.attr', 'aria-keyshortcuts', 'Delete')
    .focus()
    .should('be.focused');
  cy.press(Cypress.Keyboard.Keys.DELETE);
  cy.contains(files, 'models/imported.sql').should('not.exist');
  cy.contains(files, 'models/new.sql').should('have.attr', 'aria-selected', 'true');
  cy.get(editor).should('have.attr', 'data-file-path', 'models/new.sql');
  cy.then(() => {
    expect(writes).to.deep.equal(['models/new.sql', 'models/imported.sql']);
  });
}

it('creates and imports files with compact keyboard-accessible Explorer actions', () => {
  const { file, project } = contextFixture('select 1 as id');
  const importedContent = '\uFEFFselect 84 as id';
  const writes = stubCreateOnlyExplorerFiles({ file, project, importedContent });
  visitWithE2eWorkspaceSession('/canvas', {
    onBeforeLoad(window) {
      window.localStorage.setItem(
        APPLICATION_LANGUAGE_STORAGE_KEY,
        JSON.stringify({ state: { language: 'en' }, version: 0 })
      );
    },
  });
  cy.get('[data-slot="shell-project-code-command"]').click();
  createExplorerFileWithKeyboard();
  cy.get('[role="dialog"]').should('not.exist');
  cy.get('button[aria-label="New file"]').should('be.focused');
  cy.then(() => {
    expect(writes).to.have.length(1);
    cy.get('[data-slot="workspace-file-code-editor"]').should(
      'have.attr',
      'data-file-path',
      writes[0]
    );
  });
  cy.get('[data-testid="monaco-code-viewer"] .view-lines').should((lines) => {
    expect(lines.text().replace(/\u00a0/g, ' ')).to.contain('select 42 as id');
  });
  cy.get('input[type="file"][aria-label="Import file"]').selectFile(
    {
      contents: Cypress.Buffer.from(importedContent),
      fileName: 'imported.sql',
      mimeType: 'text/plain',
    },
    { force: true }
  );
  cy.get('[role="dialog"]').within(() => {
    cy.contains('label', 'File path')
      .invoke('attr', 'for')
      .then((id) => cy.get(`#${CSS.escape(id!)}`).should('have.value', 'models/imported.sql'));
    cy.contains('button', 'Create file').click();
  });
  cy.get('[role="dialog"]').should('not.exist');
  cy.get('button[aria-label="Import file"]').should('be.focused');
  cy.then(() => {
    expect(writes).to.have.length(2);
    cy.get('[data-slot="workspace-file-code-editor"]').should(
      'have.attr',
      'data-file-path',
      writes[1]
    );
  });
  cy.get('[data-testid="monaco-code-viewer"] .view-lines').should((lines) => {
    expect(lines.text().replace(/\u00a0/g, ' ')).to.contain('select 84 as id');
  });
  cy.then(() => {
    expect(getE2eApiCalls(/\/workspace\/files\/.+/, 'POST')).to.have.length(2);
    expect(getE2eApiCalls('/plans/preview', 'POST')).to.have.length(0);
    expect(getE2eApiCalls('/runs', 'POST')).to.have.length(0);
  });
  cy.screenshot('explorer-file-actions');
  switchProjectFileTabs(writes);
});
