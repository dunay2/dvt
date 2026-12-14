/** Owned concern: render dbt source authoring fields. */
import type { Dispatch, SetStateAction } from 'react';

import { DbtBindingField } from './DbtBindingField';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { inspectorVisualClasses } from '../../components/inspector/inspectorVisualTokens';
import type { CanonicalNode } from '../../types/canonical';
import type { DbtNodeAuthoringMetadata } from './canvasDbtAuthoringModel';
import { formatCanvasInspectorNodeDraftError } from './canvasCopyFormatting';
import type {
  CanvasInspectorNodeDraft,
  CanvasInspectorNodeDraftErrors,
} from './canvasInspectorAuthoring.types';
import { canvasViewCopy } from './copy';

export function DbtSourceAuthoringSection({
  node,
  disabled,
  draft,
  errors,
  onChange,
}: Readonly<{
  node: CanonicalNode;
  disabled: boolean;
  draft: DbtNodeAuthoringMetadata;
  errors: CanvasInspectorNodeDraftErrors['dbt'];
  onChange: Dispatch<SetStateAction<CanvasInspectorNodeDraft>>;
}>): JSX.Element {
  return (
    <div className={inspectorVisualClasses.inspectorDbtSection}>
      <h3 className={inspectorVisualClasses.contextPanelSectionTitle}>
        {canvasViewCopy.inspectorDbtCardTitle}
      </h3>

      <div className="space-y-2">
        <Label htmlFor={`inspector-dbt-package-${node.id}`}>
          {canvasViewCopy.inspectorDbtPackageLabel}
        </Label>
        <Input
          id={`inspector-dbt-package-${node.id}`}
          name="dbt-package"
          value={draft.packageName}
          disabled={disabled}
          aria-invalid={errors?.packageName ? 'true' : undefined}
          onChange={(event) =>
            onChange((currentDraft) => ({
              ...currentDraft,
              dbt: currentDraft.dbt
                ? { ...currentDraft.dbt, packageName: event.target.value }
                : undefined,
            }))
          }
        />
        {errors?.packageName ? (
          <p className={inspectorVisualClasses.inspectorErrorText}>
            {formatCanvasInspectorNodeDraftError(errors.packageName, canvasViewCopy)}
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-3">
        <DbtBindingField
          field="database"
          label={canvasViewCopy.inspectorDbtDatabaseLabel}
          nodeId={node.id}
          value={draft.database}
          disabled={disabled}
          onChange={onChange}
        />
        <DbtBindingField
          field="identifier"
          label={canvasViewCopy.inspectorDbtIdentifierLabel}
          nodeId={node.id}
          value={draft.identifier}
          disabled={disabled}
          onChange={onChange}
        />
        <div className="space-y-2">
          <Label htmlFor={`inspector-dbt-source-${node.id}`}>
            {canvasViewCopy.inspectorDbtSourceLabel}
          </Label>
          <Input
            id={`inspector-dbt-source-${node.id}`}
            name="dbt-source"
            value={draft.sourceName}
            disabled={disabled}
            aria-invalid={errors?.sourceName ? 'true' : undefined}
            onChange={(event) =>
              onChange((currentDraft) => ({
                ...currentDraft,
                dbt: currentDraft.dbt
                  ? { ...currentDraft.dbt, sourceName: event.target.value }
                  : undefined,
              }))
            }
          />
          {errors?.sourceName ? (
            <p className={inspectorVisualClasses.inspectorErrorText}>
              {formatCanvasInspectorNodeDraftError(errors.sourceName, canvasViewCopy)}
            </p>
          ) : null}
        </div>
        <div className="space-y-2">
          <Label htmlFor={`inspector-dbt-schema-${node.id}`}>
            {canvasViewCopy.inspectorDbtSchemaLabel}
          </Label>
          <Input
            id={`inspector-dbt-schema-${node.id}`}
            name="dbt-schema"
            value={draft.schemaName}
            disabled={disabled}
            aria-invalid={errors?.schemaName ? 'true' : undefined}
            onChange={(event) =>
              onChange((currentDraft) => ({
                ...currentDraft,
                dbt: currentDraft.dbt
                  ? { ...currentDraft.dbt, schemaName: event.target.value }
                  : undefined,
              }))
            }
          />
          {errors?.schemaName ? (
            <p className={inspectorVisualClasses.inspectorErrorText}>
              {formatCanvasInspectorNodeDraftError(errors.schemaName, canvasViewCopy)}
            </p>
          ) : null}
        </div>
        <div className="space-y-2">
          <Label htmlFor={`inspector-dbt-table-${node.id}`}>
            {canvasViewCopy.inspectorDbtTableLabel}
          </Label>
          <Input
            id={`inspector-dbt-table-${node.id}`}
            name="dbt-table"
            value={draft.tableName}
            disabled={disabled}
            aria-invalid={errors?.tableName ? 'true' : undefined}
            onChange={(event) =>
              onChange((currentDraft) => ({
                ...currentDraft,
                dbt: currentDraft.dbt
                  ? { ...currentDraft.dbt, tableName: event.target.value }
                  : undefined,
              }))
            }
          />
          {errors?.tableName ? (
            <p className={inspectorVisualClasses.inspectorErrorText}>
              {formatCanvasInspectorNodeDraftError(errors.tableName, canvasViewCopy)}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
