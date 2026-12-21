/** Edit a single dbt property without affecting the other names on this resource. */
import { inspectorVisualClasses } from '../../components/inspector/inspectorVisualTokens';
import type { Dispatch, SetStateAction } from 'react';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import type { CanvasInspectorNodeDraft } from './canvasInspectorAuthoring.types';

type Props = Readonly<{
  nodeId: string;
  field: 'database' | 'identifier' | 'alias' | 'modelName';
  error?: string | undefined;
  value: string | undefined;
  label: string;
  disabled: boolean;
  onChange: Dispatch<SetStateAction<CanvasInspectorNodeDraft>>;
  onBlur?: () => void;
}>;

export function DbtBindingField({
  nodeId,
  field,
  error,
  value,
  label,
  disabled,
  onChange,
  onBlur,
}: Props): JSX.Element {
  const name = field === 'modelName' ? 'dbt-model-name' : 'dbt-' + field;
  const id = 'inspector-' + name + '-' + nodeId;
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={name}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? id + '-error' : undefined}
        value={value ?? ''}
        disabled={disabled}
        onBlur={onBlur}
        onChange={(event) => {
          const text = event.currentTarget.value;
          onChange((current) =>
            current.dbt ? { ...current, dbt: { ...current.dbt, [field]: text } } : current
          );
        }}
      />
      {error ? (
        <p id={id + '-error'} className={inspectorVisualClasses.inspectorErrorText}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
