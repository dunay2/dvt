/**
 * Owned concern: define the provenance-preserving presentation DTO shared by Canvas consumers.
 * @baseline ADR-0044: diagnostic prose is not a semantic contract.
 * @baseline ADR-0064: cards project canonical semantics without a parallel semantic model.
 * @decision GH-3628 read-model ownership supplies posture; validate its structural consistency.
 * @consequence Legacy Source/DBT truth remains valid; posture never grants command authorization.
 * @version 1.1.0
 */
export type CanvasNodePresentationColumnProvenance = 'declared' | 'inherited';

export type CanvasNodePresentationColumn = Readonly<{
  name: string;
  type: string;
  nullable?: boolean;
  primaryKey?: boolean;
  provenance: CanvasNodePresentationColumnProvenance;
  sourceNodeId?: string;
  sourceNodeName?: string;
  sourceFieldName?: string;
  sourceReference?: string;
  reference?: string;
  operations?: readonly string[];
  description?: string;
  selected?: boolean;
  children?: readonly CanvasNodePresentationColumn[];
  sources?: readonly Readonly<{
    nodeId: string;
    fieldId: string;
    name: string;
    nodeName: string;
  }>[];
}>;

export type CanvasNodeColumnTruth = Readonly<{
  state?: 'ready' | 'pending' | 'unavailable' | 'unconfigured';
  diagnostic?: string;
  declared: readonly CanvasNodePresentationColumn[];
  inherited: readonly CanvasNodePresentationColumn[];
  visible: readonly CanvasNodePresentationColumn[];
  declaredCount: number;
  inheritedCount: number;
  visibleCount: number;
  visibleProvenance: CanvasNodePresentationColumnProvenance | 'mixed' | 'none';
}>;

export type CanvasNodeCodeLanguage = 'sql' | 'yaml' | 'json' | 'text';

export type CanvasNodeCodeUnavailableReason = 'invalid-canonical-substrait-document';

export type CanvasNodeCodeTruth =
  | Readonly<{
      kind: 'inline';
      content: string;
      language: CanvasNodeCodeLanguage;
      path?: string;
    }>
  | Readonly<{
      kind: 'workspace-file';
      path: string;
      language: CanvasNodeCodeLanguage;
    }>
  | Readonly<{
      kind: 'generated';
      content: string;
      path: string;
      language: CanvasNodeCodeLanguage;
    }>
  | Readonly<{
      kind: 'canonical';
      content: string;
      language: 'json';
      schemaVersion: string;
      digest: string;
    }>
  | Readonly<{
      kind: 'unavailable';
      reason?: CanvasNodeCodeUnavailableReason;
    }>;

export type CanvasRelationalCompositionOperation =
  | 'inner_join'
  | 'left_join'
  | 'right_join'
  | 'full_outer_join'
  | 'left_semi_join'
  | 'left_anti_join'
  | 'right_semi_join'
  | 'right_anti_join'
  | 'cross_join'
  | 'union_all'
  | 'union_distinct'
  | 'intersect_distinct'
  | 'except_distinct'
  | 'intersect_all'
  | 'except_all';

export type CanvasRelationalCompositionTruth =
  | Readonly<{ state: 'single-input'; connectedInputCount: number }>
  | Readonly<{
      state: 'pending';
      connectedInputCount: number;
      pendingInputCount: number;
      canonicalOperation?: CanvasRelationalCompositionOperation;
    }>
  | Readonly<{
      state: 'canonical';
      connectedInputCount: number;
      operation: CanvasRelationalCompositionOperation;
    }>
  | Readonly<{
      state: 'incomplete';
      connectedInputCount: number;
      missingInputCount: number;
      canonicalOperation?: CanvasRelationalCompositionOperation;
    }>
  | Readonly<{
      state: 'unresolved';
      connectedInputCount: number;
      reason: 'input-identity-unavailable' | 'semantic-authority-invalid';
    }>;

export type CanvasInputBindingPosture = 'current' | 'repair-only' | 'unavailable';

export function needsCanvasInputReconnection(composition?: CanvasRelationalCompositionTruth) {
  return composition?.state === 'incomplete' || composition?.state === 'unresolved';
}

export type CanvasNodePresentationTruth = Readonly<{
  inputBindingPosture?: CanvasInputBindingPosture;
  inputBindings?: readonly CanvasInputBindingPresentation[];
  columns: CanvasNodeColumnTruth;
  code: CanvasNodeCodeTruth;
  relationalComposition?: CanvasRelationalCompositionTruth;
  /** Display the previous notice slot while its inputs are being checked again. */
  recheckingModelInputs?: true;
  filterSummary?: string;
}>;

export type CanvasInputBindingPresentation = Readonly<{
  inputId: string;
  source: Readonly<{ nodeId: string; columnId: string }>;
  name: string;
  type: string;
  state: 'available' | 'unresolved';
}>;

export { isCanvasNodePresentationTruth } from './canvasNodePresentationTruth.guard';
