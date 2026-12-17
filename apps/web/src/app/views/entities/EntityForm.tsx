/** Present semantic attributes and the fields that identify an instance. */
import { EntityDefinitionSchema, type EntityDefinition, type EntitySource } from '@dvt/contracts';
import { Plus, Save, X } from 'lucide-react';

import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Textarea } from '../../components/ui/textarea';
import type { EntityCopy } from './entityCopy';
import { assignSource, boundSource, removeAttribute, toggleKey } from './entityDraft';
import { entityError, type useEntityEditor } from './useEntityEditor';
import styles from './EntitiesView.module.css';

type Common = Readonly<{ sources: EntitySource[]; copy: EntityCopy }>;
type EditorProps = Common &
  Readonly<{ definition: EntityDefinition; editor: ReturnType<typeof useEntityEditor> }>;

function SourcePicker({ definition, sources, copy, editor }: EditorProps): JSX.Element | null {
  if (!sources.length && !definition.source) return null;
  const source = boundSource(definition, sources);
  const stale = definition.source && !source;
  function choose(id: string): void {
    const filled = definition.attributes.some((item) => item.name);
    if (filled && !window.confirm(copy.change)) return;
    editor.change(
      assignSource(
        definition,
        sources.find((item) => item.sourceId === id)
      )
    );
  }
  return (
    <label>
      {copy.source}
      <select
        value={stale ? 'stale' : (source?.sourceId ?? '')}
        onChange={(event) => choose(event.target.value)}
      >
        {stale && (
          <option value="stale" disabled>
            {copy.missing}
          </option>
        )}
        <option value="">{copy.manual}</option>
        {sources.map((item) => (
          <option key={item.sourceId} value={item.sourceId}>
            {item.name} ({item.columns.length})
          </option>
        ))}
      </select>
    </label>
  );
}

function AttributeRow({
  definition,
  editor,
  copy,
  index,
}: EditorProps & { index: number }): JSX.Element {
  const item = definition.attributes[index]!;
  const label = item.name || String(index + 1);
  function rename(name: string): void {
    const attributes = definition.attributes.map((field) =>
      field.id === item.id ? { ...field, name } : field
    );
    editor.change({ ...definition, attributes });
  }
  return (
    <div className={styles.attribute}>
      <input
        type="checkbox"
        checked={definition.key.includes(item.id)}
        aria-label={copy.key + ' ' + label}
        onChange={() => editor.change({ ...definition, key: toggleKey(definition.key, item.id) })}
      />
      <Input
        aria-label={copy.attribute + ' ' + String(index + 1)}
        value={item.name}
        required
        maxLength={200}
        onChange={(event) => rename(event.target.value)}
      />
      {item.column && <code>{item.column}</code>}
      <Button
        size="icon"
        variant="ghost"
        type="button"
        aria-label={copy.remove + ' ' + label}
        disabled={definition.attributes.length === 1}
        onClick={() => editor.change(removeAttribute(definition, item.id))}
      >
        <X />
      </Button>
    </div>
  );
}

function Attributes(props: EditorProps): JSX.Element {
  const { definition, editor, copy, sources } = props;
  const source = boundSource(definition, sources);
  const remaining = source?.columns.filter(
    (column) => !definition.attributes.some((item) => item.column === column)
  );
  function add(column?: string): void {
    const next = { id: crypto.randomUUID(), name: column ?? '', ...(column ? { column } : {}) };
    editor.change({ ...definition, attributes: [...definition.attributes, next] });
  }
  return (
    <>
      <h3>
        {copy.attributes} ({definition.attributes.length})
      </h3>
      <p>{copy.identity}</p>
      {definition.attributes.map((item, index) => (
        <AttributeRow key={item.id} {...props} index={index} />
      ))}
      {remaining?.length ? (
        <select aria-label={copy.add} value="" onChange={(event) => add(event.target.value)}>
          <option value="" disabled>
            {copy.choose}
          </option>
          {remaining.map((field) => (
            <option key={field}>{field}</option>
          ))}
        </select>
      ) : null}
      {!definition.source && (
        <Button
          size="sm"
          type="button"
          variant="outline"
          disabled={definition.attributes.length >= 512}
          onClick={() => add()}
        >
          <Plus />
          {copy.add}
        </Button>
      )}
    </>
  );
}

function FormActions({ editor, definition, copy, sources }: EditorProps): JSX.Element {
  const { save } = editor;
  const stale = definition.source && !boundSource(definition, sources);
  const valid = !stale && EntityDefinitionSchema.safeParse(definition).success;
  const hint = definition.key.length === 0 ? copy.noKey : copy.invalid;
  return (
    <div className={styles.actions}>
      {save.isError && <p role="alert">{entityError(save.error, copy)}</p>}
      {!valid && <p>{stale ? copy.missing : hint}</p>}
      <Button size="sm" type="button" variant="ghost" onClick={editor.cancel}>
        {copy.cancel}
      </Button>
      <Button size="sm" type="submit" disabled={!valid}>
        <Save />
        {save.isPending ? copy.saving : copy.save}
      </Button>
    </div>
  );
}

export function EntityForm(props: EditorProps): JSX.Element {
  const { editor, copy, definition } = props;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        editor.submit();
      }}
    >
      <fieldset disabled={editor.save.isPending}>
        <legend>{editor.draft?.expectedRevision ? copy.edit : copy.create}</legend>
        <SourcePicker {...props} />
        <label>
          {copy.name}
          <Input
            required
            autoFocus
            value={definition.name}
            maxLength={200}
            onChange={(event) => editor.change({ ...definition, name: event.target.value })}
          />
        </label>
        <label>
          {copy.grain}
          <Input
            required
            value={definition.grain}
            maxLength={200}
            onChange={(event) => editor.change({ ...definition, grain: event.target.value })}
          />
        </label>
        <label>
          {copy.description}
          <Textarea
            value={definition.description}
            maxLength={2000}
            onChange={(event) => editor.change({ ...definition, description: event.target.value })}
          />
        </label>
        <Attributes {...props} />
        <FormActions {...props} />
      </fieldset>
    </form>
  );
}
