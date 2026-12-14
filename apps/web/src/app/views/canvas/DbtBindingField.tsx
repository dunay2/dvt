/** A physical dbt binding can be cleared without renaming its logical relation. */
import type { Dispatch, SetStateAction } from 'react';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import type { CanvasInspectorNodeDraft } from './canvasInspectorAuthoring.types';

type Props = Readonly<{
  nodeId: string;
  field: 'database' | 'identifier' | 'alias';
  value: string | undefined;
  label: string;
  disabled: boolean;
  onChange: Dispatch<SetStateAction<CanvasInspectorNodeDraft>>;
  onBlur?: () => void;
}>;

export function DbtBindingField({
  nodeId,
  field,
  value,
  label,
  disabled,
  onChange,
  onBlur,
}: Props): JSX.Element {
  const id = 'inspector-dbt-' + field + '-' + nodeId;
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={'dbt-' + field}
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
    </div>
  );
}
