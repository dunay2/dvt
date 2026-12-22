/** The window and sort forms expose the same ordering and null semantics. */
import { SortField_SortDirection } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { DvtSubstraitSortDirection } from '@dvt/postgres-projection';

export function SortDirectionSelect({
  label,
  value,
  onChange,
}: Readonly<{
  label: string;
  value: DvtSubstraitSortDirection;
  onChange: (direction: DvtSubstraitSortDirection) => void;
}>): JSX.Element {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(Number(event.target.value) as DvtSubstraitSortDirection)}
    >
      <option value={SortField_SortDirection.ASC_NULLS_FIRST}>ASC · NULLS FIRST</option>
      <option value={SortField_SortDirection.ASC_NULLS_LAST}>ASC · NULLS LAST</option>
      <option value={SortField_SortDirection.DESC_NULLS_FIRST}>DESC · NULLS FIRST</option>
      <option value={SortField_SortDirection.DESC_NULLS_LAST}>DESC · NULLS LAST</option>
    </select>
  );
}
