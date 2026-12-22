/** Additional grouping keys and the explicit operand of an aggregate measure. */
import type { CanvasRelationalOperatorTool } from './OperatorTool';
import type { OperatorFormModel } from './useOperatorForm';

type Props = Readonly<{
  tool: CanvasRelationalOperatorTool;
  form: Pick<OperatorFormModel, 'values' | 'change' | 'copy'>;
}>;
type Field = CanvasRelationalOperatorTool['fields'][number];

function describeField(field: Field): string {
  return field.typeLabel ? `${field.name} · ${field.typeLabel}` : field.name;
}

function MeasureHint({ tool, form }: Props): JSX.Element | null {
  const { copy, values } = form;
  const empty = !tool.measureFields?.length;
  if (!empty && values.aggregateFunction !== 'sum') return null;
  const names = tool.excludedMeasureFields?.map(describeField).join(', ');
  if (!empty && !names) return null;
  return (
    <p
      data-slot="sum-restriction"
      className="text-xs text-(--text-muted) break-words"
      role="status"
    >
      {empty ? copy.sumUnavailable : copy.sumExcluded} {names}
    </p>
  );
}

export function AggregateFields({ tool, form }: Props): JSX.Element {
  const { values, change, copy } = form;
  return (
    <>
      {values.additionalGroupFieldIds.map((id, i) => (
        <label key={tool.additionalGroupFieldIds?.[i]} className="block">
          GROUP BY {i + 2}
          <select
            value={id}
            required
            onChange={(event) =>
              change({
                additionalGroupFieldIds: values.additionalGroupFieldIds.map((current, index) =>
                  index === i ? event.target.value : current
                ),
              })
            }
          >
            {tool.fields.map((field) => (
              <option key={field.fieldId} value={field.fieldId}>
                {field.name}
              </option>
            ))}
          </select>
        </label>
      ))}
      <label className="block">
        {copy.measure}
        <select
          value={values.aggregateFunction}
          onChange={(event) =>
            change({
              aggregateFunction: event.target.value === 'sum' ? 'sum' : 'count',
              measureFieldId: '',
            })
          }
        >
          <option value="count">COUNT(*)</option>
          <option value="sum" disabled={!tool.measureFields?.length}>
            SUM
          </option>
        </select>
      </label>
      {values.aggregateFunction === 'sum' ? (
        <label className="block">
          {copy.measureField}
          <select
            required
            value={values.measureFieldId}
            onChange={(event) => change({ measureFieldId: event.target.value })}
          >
            <option value="" disabled>
              {copy.chooseMeasure}
            </option>
            {tool.measureFields?.map((field) => (
              <option key={field.fieldId} value={field.fieldId}>
                {describeField(field)}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <MeasureHint tool={tool} form={form} />
    </>
  );
}
