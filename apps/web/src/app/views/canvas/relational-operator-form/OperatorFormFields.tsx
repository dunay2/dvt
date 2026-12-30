/** Owned concern: compose controlled inputs for each admitted operator. */
import { useId } from 'react';
import type { CanvasRelationalOperatorTool } from './OperatorTool';
import type { OperatorFormModel } from './useOperatorForm';
import { WindowFields } from './WindowFields';
import { AggregateFields } from './AggregateFields';
import { SortKeyFields } from './SortKeyFields';

type OperatorFieldProps = Readonly<{
  tool: CanvasRelationalOperatorTool;
  form: Pick<OperatorFormModel, 'values' | 'change' | 'copy'>;
}>;

function FilterFields({ tool, form }: OperatorFieldProps): JSX.Element {
  const { values, change, copy } = form;
  const id = useId();
  const type = tool.fields.find((field) => field.fieldId === values.fieldId)?.typeLabel;
  const description = type ? id + '-type' : undefined;
  return (
    <>
      <label className="block">
        {copy.comparison}
        <select
          value={values.capabilityId}
          onChange={(event) => change({ capabilityId: event.target.value })}
        >
          {tool.comparisons?.map((comparison) => (
            <option key={comparison.capabilityId} value={comparison.capabilityId}>
              {comparison.name}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span id={id}>{copy.value}</span>
        {type && (
          <small id={description} className="ml-2 font-mono text-(--text-muted)">
            {type}
          </small>
        )}
        <input
          aria-labelledby={id}
          aria-describedby={description}
          value={values.value}
          onChange={(event) => change({ value: event.target.value })}
        />
      </label>
    </>
  );
}

export function OperatorFormFields({ tool, form }: OperatorFieldProps): JSX.Element {
  const { values, change, copy } = form;
  if (tool.id === 'sort')
    return (
      <SortKeyFields
        fields={tool.fields}
        keys={values.sortKeys}
        copy={copy}
        onChange={(sortKeys) => change({ sortKeys })}
      />
    );
  if (tool.id === 'fetch')
    return (
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          OFFSET
          <input
            inputMode="numeric"
            value={values.offset}
            placeholder="0"
            onChange={(event) => change({ offset: event.target.value })}
          />
        </label>
        <label className="block">
          LIMIT
          <input
            inputMode="numeric"
            value={values.count}
            placeholder={copy.unlimited}
            onChange={(event) => change({ count: event.target.value })}
          />
        </label>
        <p className="col-span-2 text-xs text-(--text-muted)">{copy.fetchOrderHint}</p>
      </div>
    );
  return (
    <>
      <label className="block">
        {tool.id === 'window' ? 'ORDER BY' : tool.id === 'aggregate' ? 'GROUP BY' : copy.textField}
        <select
          value={values.fieldId}
          required
          onChange={(event) => change({ fieldId: event.target.value })}
        >
          {tool.fields.map((field) => (
            <option key={field.fieldId} value={field.fieldId}>
              {field.name}
            </option>
          ))}
        </select>
      </label>

      {tool.id === 'window' ? <WindowFields tool={tool} form={form} /> : null}
      {tool.id === 'filter' ? (
        <FilterFields tool={tool} form={form} />
      ) : (
        <label className="block">
          {copy.result}
          <input
            value={values.alias}
            required
            onChange={(event) => change({ alias: event.target.value })}
          />
        </label>
      )}
      {tool.id === 'aggregate' ? <AggregateFields tool={tool} form={form} /> : null}
    </>
  );
}
