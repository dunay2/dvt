/** Insert dbt relation calls from the active, fresh file projection. */
import { useMemo } from 'react';
import type { DbtProjectGraphProjection } from '@dvt/contracts';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { sqlConversionMessages } from './sqlConversionMessages';
import styles from './SqlWorksheet.module.css';

type Resource = Pick<
  DbtProjectGraphProjection['nodes'][number],
  'name' | 'resourceType' | 'uniqueId' | 'packageName' | 'identifier' | 'modelAlias' | 'sourceName'
>;
type Project = Readonly<{
  freshness: DbtProjectGraphProjection['freshness'];
  nodes: readonly Resource[];
}>;
type Choice = Readonly<{ id: string; sql: string; label: string }>;
const literal = /^[a-zA-Z0-9_][a-zA-Z0-9_-]*$/u;

function physicalSuffix(name: string, physical?: string): string {
  if (!physical || physical === name) return '';
  return ' → ' + physical;
}

function reference(node: Resource): Choice | undefined {
  const { name, uniqueId: id, sourceName } = node;
  if (!literal.test(name)) return;
  if (node.resourceType === 'source') {
    if (!sourceName || !literal.test(sourceName)) return;
    const suffix = physicalSuffix(name, node.identifier);
    return {
      id,
      sql: `{{ source('${sourceName}', '${name}') }}`,
      label: 'source · ' + sourceName + '.' + name + suffix,
    };
  }
  if (node.resourceType !== 'model') return;
  const suffix = physicalSuffix(name, node.modelAlias);
  return { id, sql: `{{ ref('${name}') }}`, label: 'ref · ' + name + suffix };
}

function choices(project: Project | undefined): Choice[] {
  if (project?.freshness !== 'fresh') return [];
  const entries = new Map<string, Choice | undefined>();
  for (const node of project.nodes) {
    const item = reference(node);
    if (item) entries.set(item.sql, entries.has(item.sql) ? undefined : item);
  }
  return [...entries.values()]
    .filter((item): item is Choice => item != null)
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function SqlWorksheetDbtReferences({
  project,
  insert,
}: Readonly<{ project: Project | undefined; insert: (sql: string) => void }>): JSX.Element | null {
  const language = useApplicationLanguageStore((state) => state.language);
  const items = useMemo(() => choices(project), [project]);
  if (!items.length) return null;
  return (
    <label className={styles.toolbarField}>
      <span className="sr-only">{sqlConversionMessages[language].insertReference}</span>
      <select
        className={styles.select}
        data-slot="dbt-references"
        value=""
        onChange={(event) => {
          const selected = items.find((item) => item.id === event.currentTarget.value);
          if (selected) insert(selected.sql);
        }}
      >
        <option disabled value="">
          dbt
        </option>
        {items.map((item) => (
          <option key={item.id} value={item.id}>
            {item.label}
          </option>
        ))}
      </select>
    </label>
  );
}
