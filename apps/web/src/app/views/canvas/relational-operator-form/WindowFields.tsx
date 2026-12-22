/** Render window controls from the admitted choices of the selected operator. */
import type { CanvasRelationalOperatorTool } from './OperatorTool';
import type { OperatorFormModel } from './useOperatorForm';
import { SortDirectionSelect } from './SortDirectionSelect';

export function WindowFields({
  tool,
  form,
}: Readonly<{
  tool: CanvasRelationalOperatorTool;
  form: Pick<OperatorFormModel, 'values' | 'change' | 'copy'>;
}>): JSX.Element {
  const { values, change, copy } = form;
  return (
    <>
      <label className="block">
        {copy.windowFunction}
        <select
          value={values.windowFunction}
          onChange={(event) => {
            const windowFunction = tool.windowFunctions?.find(
              (name) => name === event.target.value
            );
            if (windowFunction)
              change({
                windowFunction,
                alias: values.alias === values.windowFunction ? windowFunction : values.alias,
              });
          }}
        >
          {tool.windowFunctions?.map((name) => (
            <option key={name} value={name}>
              {name.toUpperCase()}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        {copy.direction}
        <SortDirectionSelect
          label={copy.direction}
          value={values.direction}
          onChange={(direction) => change({ direction })}
        />
      </label>
      <label className="block">
        PARTITION BY
        <select
          multiple
          value={[...values.partitionFieldIds]}
          onChange={(event) =>
            change({
              partitionFieldIds: Array.from(
                event.currentTarget.selectedOptions,
                (option) => option.value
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
    </>
  );
}
