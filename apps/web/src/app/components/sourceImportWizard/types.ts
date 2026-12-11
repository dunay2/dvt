import type {
  DbtProjectSourceTableDeclaration,
  SourceObjectCatalogSchemaSummary,
} from '@dvt/contracts';

import type {
  CreateWarehouseConnectionInput,
  ImportSourcesResult,
  RelationalSourceObject,
  SourceObject,
  WarehouseConnection,
  RenameWarehouseConnectionInput,
} from '../../ports/workspace';
import type { SourceImportOptionContribution } from '../../plugins/registry';

import { classifyHttpError } from '../../services/api/classifyHttpError';

export interface SourceImportWizardProps {
  open: boolean;
  canvasId: string;
  onClose: () => void;
  onRestoreFocus?: () => void;
  onComplete?: (result: ImportSourcesResult) => void;
  onConnectionRenamed?: (connection: WarehouseConnection) => void | Promise<void>;
  sourceImportOptions?: readonly SourceImportOptionContribution[];
  entry?: SourceImportWizardEntry;
}

export type SourceImportWizardEntry =
  | Readonly<{ intent: 'manage-connections'; createOnOpen?: boolean }>
  | Readonly<{
      intent: 'import-sources';
      initialSelection?: SourceImportInitialSelection | null;
      requireColumns?: boolean;
    }>;

export type SourceImportInitialSelection =
  | Readonly<{
      kind?: 'catalog-selection';
      connectionId: string;
      sourceObjects: readonly SourceObject[];
    }>
  | Readonly<{
      kind: 'dbt-source-binding';
      sourceTableDeclarations: readonly DbtProjectSourceTableDeclaration[];
    }>;

export type WizardStep = 'connection' | 'selection' | 'grouping' | 'options' | 'review' | 'result';

export type SourceImportSection = 'connections' | 'browse' | 'metadata' | 'selected';

export const SOURCE_IMPORT_GROUPING_STRATEGIES = ['schema', 'database'] as const;

export type SourceImportGroupingStrategy = (typeof SOURCE_IMPORT_GROUPING_STRATEGIES)[number];

export type SelectableSourceObject = SourceObject & {
  selected: boolean;
};

export type SelectableRelationalSourceObject = RelationalSourceObject & {
  selected: boolean;
};

export type SourceImportSchemaIdentity = Readonly<{
  database: string;
  schema: string;
}>;

export type SourceImportDatabaseIdentity = Readonly<{
  database: string;
}>;

export type SourceImportFailureCode =
  | 'access-denied'
  | 'select-connection'
  | 'load-connections'
  | 'load-source-objects'
  | 'match-dbt-source-tables'
  | 'test-connection'
  | 'create-connection-validation'
  | 'create-connection-credential-reference'
  | 'create-connection'
  | 'connection-name-conflict'
  | 'rename-connection-validation'
  | 'rename-connection'
  | 'import-sources';

export type SourceImportFailure = Readonly<{
  code: SourceImportFailureCode;
  diagnostic: string | null;
}>;

export function buildSourceImportFailure(
  code: SourceImportFailureCode,
  cause?: unknown
): SourceImportFailure {
  return {
    code: classifyHttpError(cause) === 'access-denied' ? 'access-denied' : code,
    diagnostic: cause instanceof Error ? cause.message : null,
  };
}

export interface SourceImportWizardState {
  currentStep: WizardStep;
  selectedConnection: string | null;
  createConnectionFormOpen: boolean;
  createConnectionForm: CreateWarehouseConnectionInput;
  renameConnectionFormOpen: boolean;
  renameConnectionForm: RenameWarehouseConnectionInput;
  sourceObjects: SelectableSourceObject[];
  sourceObjectSchemas: SourceObjectCatalogSchemaSummary[];
  sourceObjectSchemaListPage: SourceImportCatalogPageState;
  sourceObjectSchemaPages: Record<string, SourceImportCatalogPageState>;
  sourceObjectSearchPage: SourceImportSearchPageState;
  sourceObjectSearchObjectIds: string[];
  groupingStrategy: SourceImportGroupingStrategy;
  includeColumns: boolean;
  addTests: boolean;
  addFreshness: boolean;
  isProcessing: boolean;
  isCreatingConnection: boolean;
  isRenamingConnection: boolean;
  loadError: SourceImportFailure | null;
  createConnectionError: SourceImportFailure | null;
  renameConnectionError: SourceImportFailure | null;
  renameConnectionSucceeded: boolean;
  importResult: ImportSourcesResult | null;
  activeSourceObjectKey: string | null;
  sourceObjectSearchQuery: string;
}

export type SourceImportCatalogPageState = Readonly<{
  loaded: boolean;
  loading: boolean;
  nextCursor: string | null;
}>;

export type SourceImportSearchPageState = Readonly<{
  query: string;
  loading: boolean;
  nextCursor: string | null;
}>;
