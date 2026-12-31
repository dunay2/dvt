/** Persist the declarations and prompt choice for a single scoped dbt source import. */
import type { DbtProjectSourceTableDeclaration } from '@dvt/contracts';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { SourceImportInitialSelection } from '../../components/sourceImportWizard/types';
import type { DbtProjectFilesAuthorityBinding } from '../../ports/dbtProjectGraph';

type DbtSourceImportContinuation = Readonly<{
  authorityKey: string;
  initialSelection: SourceImportInitialSelection;
  autoOpen: boolean;
}>;

type CanvasDbtSourceImportContinuationState = Readonly<{
  pending: DbtSourceImportContinuation | null;
  enqueue: (
    scope: string,
    binding: DbtProjectFilesAuthorityBinding,
    declarations: readonly DbtProjectSourceTableDeclaration[]
  ) => void;
  dismiss: (selection: SourceImportInitialSelection) => void;
  consume: (selection: SourceImportInitialSelection) => void;
}>;

export const CANVAS_DBT_SOURCE_IMPORT_CONTINUATION_STORAGE_KEY =
  'dvt:canvas:dbt-source-import-continuation:v2';

function authorityKey(scope: string, binding: DbtProjectFilesAuthorityBinding): string {
  return JSON.stringify([scope, binding.canvasId, binding.authority.projectRoot]);
}

export function resolveDbtSourceImportContinuation(
  pending: DbtSourceImportContinuation | null,
  scope: string,
  binding: DbtProjectFilesAuthorityBinding
): DbtSourceImportContinuation | undefined {
  return pending?.authorityKey === authorityKey(scope, binding) ? pending : undefined;
}

export const useCanvasDbtSourceImportContinuationStore =
  create<CanvasDbtSourceImportContinuationState>()(
    persist(
      (set) => ({
        pending: null,
        enqueue: (scope, binding, sourceTableDeclarations) => {
          set({
            pending:
              sourceTableDeclarations.length === 0
                ? null
                : {
                    authorityKey: authorityKey(scope, binding),
                    autoOpen: true,
                    initialSelection: { kind: 'dbt-source-binding', sourceTableDeclarations },
                  },
          });
        },
        // A later import can have the same scope and declarations but owns a new selection.
        dismiss: (selection) =>
          set((state) =>
            state.pending?.initialSelection === selection && state.pending.autoOpen
              ? { pending: { ...state.pending, autoOpen: false } }
              : state
          ),
        consume: (selection) =>
          set((state) =>
            state.pending?.initialSelection === selection ? { pending: null } : state
          ),
      }),
      {
        name: CANVAS_DBT_SOURCE_IMPORT_CONTINUATION_STORAGE_KEY,
        storage: createJSONStorage(() => sessionStorage),
        partialize: (state) => ({ pending: state.pending }),
      }
    )
  );
