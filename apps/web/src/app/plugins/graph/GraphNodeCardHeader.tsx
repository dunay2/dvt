/** Render the card title, identity control and header metrics together. */
import type { ReactElement } from 'react';
import { CodeXml } from 'lucide-react';
import { ModelIdentitySelect } from '../../components/inspector/ModelIdentitySelect';
import { canvasNodeEmbeddedControlProps } from '../../components/canvas/canvasNodeInteractionBoundary';
import { cn } from '../../components/ui/utils';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { visibleCardSubtitle } from './graphNodeCardVisibility';
import { GraphNodeCardTitle } from './GraphNodeCardTitle';
import { GraphNodeMetricRow } from './GraphNodeMetricRow';
import { graphNodeCardLayoutClasses } from './graphCardVisualTokens';
import type { GraphNodeCardViewProps } from './graphNodeCardViewContracts';
import type { GraphNodeCardMetric } from './graphNodeCardStrategyContracts';
import { resolveGraphNodeCardCopy } from './graphNodeCardCopyTokens';

type HeaderProps = Pick<
  GraphNodeCardViewProps,
  | 'cardModel'
  | 'icon'
  | 'modelIdentity'
  | 'onChangeModelIcon'
  | 'materializationControl'
  | 'sourceCardAppearance'
  | 'onOpenCode'
> &
  Readonly<{
    metrics: readonly GraphNodeCardMetric[];
  }>;

export function GraphNodeCardHeader({
  cardModel,
  icon: Icon,
  modelIdentity,
  onChangeModelIcon,
  materializationControl,
  metrics,
  sourceCardAppearance,
  onOpenCode,
}: HeaderProps): ReactElement {
  const language = useApplicationLanguageStore((state) => state.language);
  const { codeLabel } = resolveGraphNodeCardCopy(language);
  const subtitle = visibleCardSubtitle(cardModel, sourceCardAppearance);
  return (
    <div
      data-slot="graph-node-card-header"
      className={cn(
        graphNodeCardLayoutClasses.header,
        sourceCardAppearance?.color != null && graphNodeCardLayoutClasses.sourceTintedHeader
      )}
    >
      <div className={graphNodeCardLayoutClasses.titleRow}>
        {modelIdentity != null ? (
          <span data-slot="graph-node-card-icon">
            <ModelIdentitySelect
              identity={modelIdentity}
              modelName={cardModel.title}
              onChange={onChangeModelIcon}
              presentation="icon"
            />
          </span>
        ) : (
          Icon && (
            <Icon
              size={18}
              data-slot="graph-node-card-icon"
              data-tone={cardModel.accentTone}
              className={cn(
                graphNodeCardLayoutClasses.icon,
                graphNodeCardLayoutClasses.iconTone[cardModel.accentTone]
              )}
            />
          )
        )}
        <div className={graphNodeCardLayoutClasses.identity}>
          <GraphNodeCardTitle cardModel={cardModel} />
          {subtitle && (
            <span className={graphNodeCardLayoutClasses.path} title={subtitle}>
              {subtitle}
            </span>
          )}
        </div>
      </div>
      {metrics.length === 0 && onOpenCode == null ? null : (
        <div
          data-slot="graph-node-card-header-rail"
          className={graphNodeCardLayoutClasses.headerActions}
        >
          <GraphNodeMetricRow
            metrics={metrics}
            placement="header"
            materializationControl={materializationControl}
          />
          {onOpenCode && (
            <button
              type="button"
              data-slot="graph-node-card-code"
              {...canvasNodeEmbeddedControlProps}
              aria-label={codeLabel}
              title={codeLabel}
              className={graphNodeCardLayoutClasses.codeAction}
              onClick={onOpenCode}
            >
              <CodeXml size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
