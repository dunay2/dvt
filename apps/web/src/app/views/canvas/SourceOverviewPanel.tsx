/**
 * Owned concern: compose Source Overview facts and wire existing draft editing.
 * @baseline Inspector presentation consumes the current read model and authoring authority.
 * @decision Reuse shared property templates and the metadata CSS module.
 * @consequence Layout is independent of permissions, draft validation and commit semantics.
 * @version 1.0.0
 */
import type { ReactNode } from 'react';
import { RelationalSourceObjectLocatorSchema, SourceObjectSchema } from '@dvt/contracts';

import { Badge } from '../../components/ui/badge';
import { Input } from '../../components/ui/input';
import { Textarea } from '../../components/ui/textarea';
import { inspectorVisualClasses } from '../../components/inspector/inspectorVisualTokens';
import { InspectorPropertyField } from '../../components/inspector/InspectorPropertyField';
import { NodePropertyFacts } from '../../components/inspector/NodePropertyFacts';
import styles from '../../components/inspector/InspectorMetadata.module.css';
import type {
  NodePropertiesReadModel,
  NodePropertyRowId,
} from '../../components/inspector/nodePropertiesContracts';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import {
  useSourceOverviewDraft,
  type SourceOverviewDraftProps,
  type SourceOverviewEditableField,
} from './useSourceOverviewDraft';

const SOURCE_OVERVIEW_COPY = {
  en: {
    sourceMetadata: 'Source metadata',
    readOnly: 'read-only',
    kind: 'Kind',
    relationTypes: {
      table: 'Table',
      'partitioned-table': 'Partitioned table',
      view: 'View',
      'materialized-view': 'Materialized view',
      'foreign-table': 'Foreign table',
    },
    unknownKind: 'Unknown',
    schema: 'Schema',
    relation: 'Relation',
    columns: 'Columns',
    sourceComment: 'Database comment',
    dvtMetadata: 'DVT metadata',
    name: 'Name',
    tags: 'Tags',
    description: 'Description',
    edit: 'Edit',
    addTag: 'Add tag',
    systemMetadata: 'System metadata',
    alias: 'Alias',
    derived: 'derived',
    empty: '—',
  },
  es: {
    sourceMetadata: 'Metadatos del origen',
    readOnly: 'solo lectura',
    kind: 'Tipo',
    relationTypes: {
      table: 'Tabla',
      'partitioned-table': 'Tabla particionada',
      view: 'Vista',
      'materialized-view': 'Vista materializada',
      'foreign-table': 'Tabla externa',
    },
    unknownKind: 'Desconocido',
    schema: 'Esquema',
    relation: 'Relación',
    columns: 'Columnas',
    sourceComment: 'Comentario de la base de datos',
    dvtMetadata: 'Metadatos DVT',
    name: 'Nombre',
    tags: 'Etiquetas',
    description: 'Descripción',
    edit: 'Editar',
    addTag: 'Añadir etiqueta',
    systemMetadata: 'Metadatos del sistema',
    alias: 'Alias',
    derived: 'derivado',
    empty: '—',
  },
} as const;

type SourceOverviewPanelProps = SourceOverviewDraftProps &
  Readonly<{
    readModel: NodePropertiesReadModel;
  }>;

function readRowValue(
  model: NodePropertiesReadModel,
  sectionId: string,
  rowId: NodePropertyRowId
): string | null {
  return (
    model.sections.find((section) => section.id === sectionId)?.rows.find((row) => row.id === rowId)
      ?.value ?? null
  );
}

function visibleBusinessTags(tagsText: string): readonly string[] {
  return tagsText
    .split(',')
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 0);
}

type SourceOverviewCopy = (typeof SOURCE_OVERVIEW_COPY)[keyof typeof SOURCE_OVERVIEW_COPY];

export function SourceOverviewPanel({
  readModel,
  ...editing
}: SourceOverviewPanelProps): JSX.Element {
  const applicationLanguage = useApplicationLanguageStore((state) => state.language);
  const copy = applicationLanguage.trim().toLowerCase().startsWith('es')
    ? SOURCE_OVERVIEW_COPY.es
    : SOURCE_OVERVIEW_COPY.en;
  return (
    <div
      data-slot="canvas-source-overview"
      className={`${inspectorVisualClasses.inspectorForm} ${styles.panel}`}
    >
      <SourceRelationFacts node={editing.node} readModel={readModel} copy={copy} />
      <SourceDvtMetadata {...editing} copy={copy} />
    </div>
  );
}

function SourceRelationFacts({
  node,
  readModel,
  copy,
}: Pick<SourceOverviewPanelProps, 'node' | 'readModel'> &
  Readonly<{ copy: SourceOverviewCopy }>): JSX.Element {
  const generalSection = readModel.sections.find((section) => section.id === 'general');
  const columnsSection = readModel.sections.find((section) => section.id === 'columns');
  const schema = readRowValue(readModel, 'general', 'schema') ?? copy.empty;
  const table = readRowValue(readModel, 'general', 'table') ?? copy.empty;
  const relationType = RelationalSourceObjectLocatorSchema.shape.relationType.safeParse(
    node.metadata?.relationType
  );
  const columnCount = String(columnsSection?.tableRows.length ?? 0);
  const hasGeneralFacts = generalSection != null;
  const sourceComment = SourceObjectSchema.shape.comment.safeParse(node.metadata?.sourceComment);

  return (
    <section data-slot="canvas-source-overview-external" className={styles.section}>
      <div className={styles.header}>
        <h3 className={inspectorVisualClasses.contextPanelSectionTitle}>{copy.sourceMetadata}</h3>
        <span className={styles.readOnly}>{copy.readOnly}</span>
      </div>

      <NodePropertyFacts
        layout="compact"
        rows={[
          {
            label: copy.kind,
            value: relationType.success ? copy.relationTypes[relationType.data] : copy.unknownKind,
          },
          { label: copy.schema, value: schema },
          { label: copy.relation, value: table },
          { label: copy.columns, value: columnCount },
        ]}
      />
      <div className={styles.comment}>
        <h4 className={inspectorVisualClasses.inspectorLabel}>{copy.sourceComment}</h4>
        <p data-slot="source-table-comment" className={styles.text}>
          {sourceComment.success ? (sourceComment.data ?? copy.empty) : copy.empty}
        </p>
      </div>

      {!hasGeneralFacts ? (
        <p className={inspectorVisualClasses.inspectorSubtle}>{copy.empty}</p>
      ) : null}
    </section>
  );
}

type SourceDraftEditing = ReturnType<typeof useSourceOverviewDraft>;

function SourceDraftField({
  layout,
  slot,
  field,
  label,
  editLabel,
  canEdit,
  editing,
  editor,
  children,
}: Readonly<{
  layout?: 'block';
  slot?: string;
  field: SourceOverviewEditableField;
  label: string;
  editLabel: string;
  canEdit: boolean;
  editing: SourceDraftEditing;
  editor: ReactNode;
  children: ReactNode;
}>): JSX.Element {
  const active = editing.editingField === field;
  const action =
    canEdit && !active
      ? { label: editLabel, onSelect: () => editing.setEditingField(field) }
      : null;
  return (
    <InspectorPropertyField label={label} slot={slot} layout={layout} action={action}>
      {active ? editor : children}
    </InspectorPropertyField>
  );
}

function SourceTagList({ text, empty }: Readonly<{ text: string; empty: string }>): JSX.Element {
  const tags = visibleBusinessTags(text);
  return (
    <div className={styles.tags}>
      {tags.length > 0 ? (
        tags.map((tag) => (
          <Badge key={tag} variant="secondary">
            {tag}
          </Badge>
        ))
      ) : (
        <span className={inspectorVisualClasses.inspectorSubtle}>{empty}</span>
      )}
    </div>
  );
}

function SourceAlias({
  alias,
  copy,
}: Readonly<{ alias: string; copy: SourceOverviewCopy }>): JSX.Element | null {
  if (!alias) return null;
  return (
    <details className={styles.disclosure}>
      <summary className={styles.summary}>{copy.systemMetadata}</summary>
      <NodePropertyFacts
        layout="compact"
        rows={[
          {
            label: copy.alias,
            value: (
              <span className={styles.identifier}>
                {alias}{' '}
                <span className={inspectorVisualClasses.inspectorSubtle}>· {copy.derived}</span>
              </span>
            ),
          },
        ]}
      />
    </details>
  );
}

function SourceDvtMetadata({
  copy,
  ...props
}: SourceOverviewDraftProps & Readonly<{ copy: SourceOverviewCopy }>): JSX.Element {
  const { authoring, draftController } = props;
  const { draft, tagsText, onDraftChange, onTagsTextChange } = draftController;
  const editing = useSourceOverviewDraft(props);
  const fields = { editing, canEdit: authoring.canEditNode };
  return (
    <section data-slot="canvas-source-overview-dvt" className={styles.section}>
      <h3 className={inspectorVisualClasses.contextPanelSectionTitle}>{copy.dvtMetadata}</h3>
      <SourceDraftField
        {...fields}
        slot="source-dvt-name"
        field="name"
        label={copy.name}
        editLabel={copy.edit}
        editor={
          <Input
            autoFocus
            aria-label={copy.name}
            value={draft.name}
            aria-invalid={editing.errors.name ? true : undefined}
            onChange={(event) =>
              onDraftChange((current) => ({ ...current, name: event.target.value }))
            }
            onKeyDown={(event) => editing.handleKeyDown(event, 'name')}
            onBlur={editing.commitCurrentDraft}
          />
        }
      >
        <p className={styles.name}>{draft.name}</p>
      </SourceDraftField>
      <SourceDraftField
        {...fields}
        field="tags"
        label={copy.tags}
        editLabel={copy.addTag}
        editor={
          <Input
            autoFocus
            aria-label={copy.tags}
            value={tagsText}
            onChange={(event) => onTagsTextChange(event.target.value)}
            onKeyDown={(event) => editing.handleKeyDown(event, 'tags')}
            onBlur={editing.commitCurrentDraft}
          />
        }
      >
        <SourceTagList text={tagsText} empty={copy.empty} />
      </SourceDraftField>
      <SourceDraftField
        {...fields}
        field="description"
        label={copy.description}
        layout="block"
        editLabel={copy.edit}
        editor={
          <Textarea
            autoFocus
            aria-label={copy.description}
            value={draft.description}
            onChange={(event) =>
              onDraftChange((current) => ({ ...current, description: event.target.value }))
            }
            onKeyDown={(event) => editing.handleKeyDown(event, 'description')}
            onBlur={editing.commitCurrentDraft}
          />
        }
      >
        <p className={styles.text}>{draft.description || copy.empty}</p>
      </SourceDraftField>
      <SourceAlias copy={copy} alias={draft.dvt?.kind === 'source' ? draft.dvt.alias : ''} />
    </section>
  );
}
