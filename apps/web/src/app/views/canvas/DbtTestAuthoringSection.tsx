/** Owned concern: render explicit DBT generic-test authoring fields. */
import type { Dispatch, SetStateAction } from 'react';

import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { inspectorVisualClasses } from '../../components/inspector/inspectorVisualTokens';
import type { CanonicalNode } from '../../types/canonical';
import type { DbtTestAuthoringMetadata } from './canvasDbtTestAuthoringModel';
import { formatCanvasInspectorNodeDraftError } from './canvasCopyFormatting';
import type {
  CanvasInspectorNodeDraft,
  CanvasInspectorNodeDraftErrors,
} from './canvasInspectorAuthoring.types';
import { canvasViewCopy } from './copy';
import type { CanvasInspectorNodeDraftErrorCode } from './canvasInspectorAuthoringErrorCodes';
import type {
  DbtTestTargetOption,
  DbtTestAuthoringFieldsModel,
} from './dbtTestAuthoringFieldsModel';

type DbtTestAuthoringSectionProps = Readonly<{
  node: CanonicalNode;
  disabled: boolean;
  draft: DbtTestAuthoringMetadata;
  errors: CanvasInspectorNodeDraftErrors['dbtTest'];
  projection: DbtTestAuthoringFieldsModel;
  onChange: Dispatch<SetStateAction<CanvasInspectorNodeDraft>>;
}>;
type FieldProblem = CanvasInspectorNodeDraftErrorCode | undefined;

function TestFieldError({ error }: Readonly<{ error: FieldProblem }>) {
  if (!error) return null;
  return (
    <p className={inspectorVisualClasses.inspectorErrorText}>
      {formatCanvasInspectorNodeDraftError(error, canvasViewCopy)}
    </p>
  );
}

function TestSelect({
  field,
  node,
  label,
  value,
  disabled,
  options,
  error,
  onChange,
}: Readonly<{
  field: 'type' | 'target' | 'severity';
  node: CanonicalNode;
  label: string;
  value: string;
  disabled: boolean;
  options: readonly DbtTestTargetOption[];
  error: FieldProblem;
  onChange: (value: string) => void;
}>) {
  const name = 'dbt-test-' + field;
  const id = 'inspector-' + name + '-' + node.id;
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {options.length === 0 ? (
        <p className={inspectorVisualClasses.inspectorBody}>
          {canvasViewCopy.inspectorDbtTestNoConnectedTargetMessage}
        </p>
      ) : (
        <select
          id={id}
          name={name}
          value={value}
          disabled={disabled}
          className={inspectorVisualClasses.inspectorSelectInput}
          aria-invalid={error ? 'true' : undefined}
          onChange={(event) => onChange(event.target.value)}
        >
          {field === 'target' && !value ? (
            <option value="" disabled>
              {canvasViewCopy.inspectorDbtTestTargetPlaceholder}
            </option>
          ) : null}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
      <TestFieldError error={error} />
    </div>
  );
}

export function DbtTestAuthoringSection({
  node,
  disabled,
  draft,
  errors,
  projection,
  onChange,
}: DbtTestAuthoringSectionProps): JSX.Element {
  const updateDraft = (changes: Partial<DbtTestAuthoringMetadata>) => {
    onChange((currentDraft) => {
      if (!currentDraft.dbtTest) return currentDraft;

      return {
        ...currentDraft,
        dbtTest: {
          ...currentDraft.dbtTest,
          targetModelId:
            changes.targetModelId ??
            (currentDraft.dbtTest.targetModelId || projection.selectedTargetModelId),
          ...changes,
        },
      };
    });
  };
  const columnListId = `inspector-dbt-test-columns-${node.id}`;

  return (
    <div className={inspectorVisualClasses.inspectorDbtSection}>
      <h3 className={inspectorVisualClasses.contextPanelSectionTitle}>
        {canvasViewCopy.inspectorDbtTestTitle}
      </h3>

      <TestSelect
        field="type"
        node={node}
        label={canvasViewCopy.inspectorDbtTestTypeLabel}
        value={draft.testType}
        disabled={disabled}
        error={errors?.testType}
        onChange={(testType) => updateDraft({ testType })}
        options={[
          { value: 'not_null', label: canvasViewCopy.inspectorDbtTestNotNullLabel },
          { value: 'unique', label: canvasViewCopy.inspectorDbtTestUniqueLabel },
        ]}
      />
      <TestSelect
        field="target"
        node={node}
        label={canvasViewCopy.inspectorDbtTestTargetLabel}
        value={projection.selectedTargetModelId}
        disabled={disabled}
        error={errors?.targetModelId}
        onChange={(targetModelId) => updateDraft({ targetModelId })}
        options={projection.targetOptions}
      />
      <div className="space-y-2">
        <Label htmlFor={`inspector-dbt-test-column-${node.id}`}>
          {canvasViewCopy.inspectorDbtTestColumnLabel}
        </Label>
        <Input
          id={`inspector-dbt-test-column-${node.id}`}
          name="dbt-test-column"
          list={columnListId}
          value={draft.targetColumn}
          disabled={disabled}
          aria-invalid={errors?.targetColumn ? 'true' : undefined}
          onChange={(event) => updateDraft({ targetColumn: event.target.value })}
        />
        <datalist id={columnListId}>
          {projection.columnOptions.map((columnName) => (
            <option key={columnName} value={columnName} />
          ))}
        </datalist>
        <TestFieldError error={errors?.targetColumn} />
      </div>
      <TestSelect
        field="severity"
        node={node}
        label={canvasViewCopy.inspectorDbtTestSeverityLabel}
        value={draft.severity}
        disabled={disabled}
        error={errors?.severity}
        onChange={(severity) => updateDraft({ severity })}
        options={[
          { value: 'error', label: canvasViewCopy.inspectorDbtTestSeverityErrorLabel },
          { value: 'warn', label: canvasViewCopy.inspectorDbtTestSeverityWarnLabel },
        ]}
      />
    </div>
  );
}
