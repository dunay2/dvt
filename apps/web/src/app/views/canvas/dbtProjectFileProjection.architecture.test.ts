import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';

import { describe, expect, it } from 'vitest';

function appPath(relativePath: string): string {
  return resolve(import.meta.dirname, relativePath);
}

function readAppSource(relativePath: string): string {
  return readFileSync(appPath(relativePath), 'utf8');
}

function contractImports(path: string): string[] {
  const file = ts.createSourceFile(path, readAppSource(path), ts.ScriptTarget.Latest);
  const imports = file.statements.filter(ts.isImportDeclaration);
  const contract = imports.find(
    (entry) =>
      ts.isStringLiteral(entry.moduleSpecifier) && entry.moduleSpecifier.text === '@dvt/contracts'
  );
  const bindings = contract?.importClause?.namedBindings;
  if (!bindings || !ts.isNamedImports(bindings)) return [];
  return bindings.elements.map((binding) => (binding.propertyName ?? binding.name).text);
}

describe('dbt external-authority Canvas projection architecture', () => {
  it.each([
    'canvasDbtModelOutputBinding.ts',
    'canvasDiscoveredDbtCompositionApply.ts',
    '../../../../../api/src/application/services/worksheetCanvasFileModel.ts',
    '../../../../../api/src/application/services/dbtModelProducerPublication.ts',
  ])('uses the public dbt declaration contract in %s', (consumer) => {
    expect(contractImports(consumer)).toContain('hasSameDbtModelFieldDeclarations');
  });
  it('adapts external dbt authority into the one shared Canvas composition and kind', () => {
    const route = readAppSource('../Canvas.tsx');
    const authoritySurface = readAppSource('useDbtProjectFilesAuthoritySurface.ts');

    expect(route).toContain('function CanvasRouteSurface');
    expect(route).toContain('useDbtProjectFilesAuthoritySurface');
    expect(route.match(/<CanvasShell\b/g)).toHaveLength(1);
    expect(route.match(/<CanvasModalHost\b/g)).toHaveLength(1);
    expect(route).not.toContain('DbtProjectFileCanvasView');
    expect(authoritySurface).toContain('shellProps: CanvasShellProps');
    expect(authoritySurface).toContain('modalHostProps: CanvasModalHostProps');
    expect(authoritySurface).toContain("kind: 'transformation'");
    expect(authoritySurface).not.toContain("kind: 'dbt',");
    expect(authoritySurface).not.toContain("from './CanvasShell'");
    expect(authoritySurface).not.toContain("from './CanvasModalHost'");
    expect(existsSync(appPath('DbtProjectFileCanvas.tsx'))).toBe(false);
    expect(existsSync(appPath('DbtProjectFileCanvasView.tsx'))).toBe(false);
  });

  it('keeps query decisions and JSX out of the Canvas composition hook', () => {
    const hook = readAppSource('useDbtProjectFilesAuthoritySurface.ts');
    const view = readAppSource('DbtProjectFileStatus.tsx');
    const state = readAppSource('dbtProjectFileSurfaceState.ts');

    expect(hook).toContain('usePublishedRouteBootstrap');
    expect(hook).toContain('resolveDbtProjectFileState');
    expect(hook).not.toMatch(/\.freshness|\.diagnostics|\.isPending|\.isError/);
    expect(view).not.toMatch(/Controller|\.query|\/services\/|\/bootstrap\/|\/ports\//);
    expect(state).not.toMatch(/Controller|from 'react'|\/services\/|CanvasStateViews/);
  });

  it('uses the shared dbt Canvas surface policy instead of a file-authority Canvas species', () => {
    const authoritySurface = readAppSource('useDbtProjectFilesAuthoritySurface.ts');
    const sharedStrategy = readAppSource('../../plugins/dbt/dbtCanvasSurfaceStrategy.ts');

    expect(authoritySurface).toContain("from '../../plugins/dbt/dbtCanvasSurfaceStrategy'");
    expect(authoritySurface).toContain('surfaceStrategy: dbtCanvasSurfaceStrategy');
    expect(sharedStrategy).toContain("id: 'dbt-contextual-canvas'");
    expect(existsSync(appPath('../../plugins/dbt/dbtProjectFileCanvasSurfaceStrategy.ts'))).toBe(
      false
    );
  });

  it('keeps external dbt authority read-only without a parallel Canvas controller contract', () => {
    const authoritySurface = readAppSource('useDbtProjectFilesAuthoritySurface.ts');
    const authorityController = readAppSource('useDbtProjectFilesAuthorityController.ts');
    const execution = readAppSource('useDbtProjectFileExecution.ts');

    expect(authoritySurface).toContain('canEditEdges: false');
    expect(authoritySurface).not.toContain('canEditCanvas');
    expect(authoritySurface).not.toContain('canDeleteActiveCanvas');
    expect(authorityController).toContain('useDbtProjectFileExecution');
    expect(authorityController).not.toContain('unsupportedSemanticMutation');
    expect(authorityController).not.toContain('onAutoLayout:');
    expect(authorityController).not.toContain('onToggleCostOverlay:');
    expect(authorityController).not.toContain('onExportProjectSnapshot:');
    expect(authorityController).not.toContain('onImportProjectSnapshotFile:');
    expect(authorityController).toContain('canvasCommands: {}');
    expect(existsSync(appPath('useDbtProjectFileCanvasController.ts'))).toBe(false);
    expect(execution).toContain('useCanvasExecutionActions');
    expect(execution).not.toContain('saveFileContent');
    expect(execution).not.toContain('WorkspaceGraphAuthoringDraft');
  });
});
