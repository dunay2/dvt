/** Passive card DTO; column interaction uses the existing section contract. */
import type { CSSProperties } from 'react';
import type { LucideIcon } from 'lucide-react';
import type {
  CanvasModelIconPreference,
  ModelIdentity,
} from '../../views/canvas/canvasModelIdentity';
import type { GroupedSource, GraphNodeColumnSectionProps } from './graphNodeColumnContracts';
import type { GraphNodeAlgebraicDrop } from './GraphNodeAlgebraicDropZone';
import type {
  GraphNodeCardReadModel,
  GraphNodeOperationalDetail,
  GraphNodeMaterializationControl,
} from './graphNodeCardStrategyContracts';

export type GraphNodeCardViewProps = Readonly<{
  cardModel: GraphNodeCardReadModel;
  showOperationalMetrics?: boolean;
  sourceCardAppearance?: import('../../types/sourceCardAppearance').SourceCardAppearance;
  materializationControl?: GraphNodeMaterializationControl;
  groupedSources?: readonly GroupedSource[];
  columnSection: GraphNodeColumnSectionProps | null;
  tags: readonly Readonly<{ value: string; label: string }>[];
  icon?: LucideIcon;
  modelIdentity?: ModelIdentity;
  onChangeModelIcon?: (value: CanvasModelIconPreference) => void;
  borderClass?: string;
  selected: boolean;
  hovered: boolean;
  dimmed: boolean;
  overlayStyle?: CSSProperties;
  onOpenOperationalDetails?: (
    detail: GraphNodeOperationalDetail,
    anchorElement: HTMLElement
  ) => void;
  onOpenCode?: () => void;
  onSelectTag?: (tag: string) => void;
  getSelectTagLabel?: (tag: string) => string;
  algebraicDrop?: GraphNodeAlgebraicDrop;
}>;
