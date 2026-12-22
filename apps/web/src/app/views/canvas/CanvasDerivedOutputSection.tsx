/**
 * Owned concern: retain a calculated SELECT draft and submit it through the existing projection command.
 * @baseline ADR-0064: canonical ProjectRel owns calculated fields, independently of JOIN predicates.
 * @decision Keep the output-list slot mounted across schema queries and hide it during formula editing.
 * @consequence Formula editing fills Output; closing it restores the retained list and drafts.
 * @version 1.2.1
 */
import type { SubstraitDocument } from '@dvt/substrait-analysis';
import { Pencil, Plus } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '../../components/ui/button';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { applySelectedRelationDerivedOutput } from './canvasSelectedRelationDerivedOutput';
import { DerivedOutputFormulaForm } from './DerivedOutputFormulaForm';
import {
  formatCanvasTransformDependencyError,
  resolveCanvasSemanticEditorCopy,
} from './canvasSemanticEditorCopy';
import { useCanvasDerivedOutputAuthoring } from './useCanvasDerivedOutputAuthoring';
import { useRelationCommand } from './useRelationCommand';

type OutputModel = NonNullable<ReturnType<typeof useCanvasDerivedOutputAuthoring>>;
type OutputEdit = Readonly<{
  model: OutputModel;
  outputFieldId?: string;
  initial?: Readonly<{ alias: string; formula: string }>;
}>;

function DerivedOutputList({
  model,
  managedFieldId,
  onEdit,
  copy,
}: Readonly<{
  model: OutputModel;
  managedFieldId?: string;
  onEdit: (value: OutputEdit) => void;
  copy: ReturnType<typeof resolveCanvasSemanticEditorCopy>;
}>) {
  return (
    <>
      {model.outputs
        .filter((output) => output.fieldId !== managedFieldId)
        .map((output) => (
          <div
            key={output.fieldId}
            data-slot="canvas-derived-output"
            data-field-id={output.fieldId}
            className="rounded border border-(--border-subtle) p-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold">{output.name}</span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-label={`${copy.edit} ${output.name}`}
                disabled={output.formula == null}
                onClick={() => {
                  if (output.formula != null)
                    onEdit({
                      model,
                      outputFieldId: output.fieldId,
                      initial: { alias: output.name, formula: output.formula },
                    });
                }}
              >
                <Pencil aria-hidden="true" />
                {copy.edit}
              </Button>
            </div>
            <code className="block break-words text-xs">
              {output.formula ?? copy.inspectionOnly}
            </code>
          </div>
        ))}
      <Button
        type="button"
        size="sm"
        variant="ghost"
        data-slot="canvas-derived-output-trigger"
        onClick={() => onEdit({ model })}
      >
        <Plus aria-hidden="true" />
        {copy.derivedOutput.add}
      </Button>
    </>
  );
}

async function saveFormula({
  relationId,
  editing,
  command,
  copy,
  onSaved,
  request,
}: Readonly<{
  relationId: string;
  editing: OutputEdit;
  command: ReturnType<typeof useRelationCommand>;
  copy: ReturnType<typeof resolveCanvasSemanticEditorCopy>;
  onSaved?: (id: string) => void;
  request: Readonly<{ alias: string; formula: string }>;
}>) {
  const { model } = editing;
  let savedRelationId = relationId;
  const result = await command.executeDetailed(async (session, identity) => {
    const document = await applySelectedRelationDerivedOutput(session, {
      ...identity,
      ...request,
      expectedRevision: model.dragScope.revision,
      outputFieldId: editing.outputFieldId,
      intent: model.intent,
    });
    if (model.intent === 'insert') {
      const consumerId = session.locate(relationId, session.revision).consumers[0]!;
      const { binding } = session.locate(consumerId, session.revision);
      savedRelationId = binding.authoringOwnerRelationId ?? binding.relationId;
    }
    return document;
  });
  if (result.ok) onSaved?.(savedRelationId);
  return result.ok
    ? null
    : (formatCanvasTransformDependencyError(result.error, copy) ?? copy.derivedOutput.failed);
}

export function CanvasDerivedOutputSection({
  relationId,
  onChange,
  onPendingChange,
  onSaved,
  managedFieldId,
  children,
}: Readonly<{
  relationId: string;
  onChange: (document: SubstraitDocument) => void | boolean;
  onPendingChange?: (pending: boolean) => void;
  onSaved?: (relationId: string) => void;
  managedFieldId?: string;
  children?: ReactNode;
}>): JSX.Element {
  const language = useApplicationLanguageStore((state) => state.language);
  const copy = resolveCanvasSemanticEditorCopy(language);
  const current = useCanvasDerivedOutputAuthoring(relationId);
  const command = useRelationCommand(relationId, onChange);
  const [editing, setEditing] = useState<OutputEdit | null>(null);
  const model = editing?.model ?? current;
  const pendingCallback = useRef(onPendingChange);
  pendingCallback.current = onPendingChange;
  const pending = editing != null;
  useEffect(() => {
    pendingCallback.current?.(pending);
    return () => pendingCallback.current?.(false);
  }, [pending]);
  return (
    <section className="space-y-3">
      {children == null ? null : <div hidden={pending}>{children}</div>}
      {model == null ? null : editing != null ? (
        <DerivedOutputFormulaForm
          initial={editing.initial}
          fields={model.fields.filter((field) => field.fieldId !== editing.outputFieldId)}
          provider={model.provider}
          dragScope={{
            ...model.dragScope,
            references: model.dragScope.references.filter(
              (field) => field.fieldId !== editing.outputFieldId
            ),
          }}
          copy={copy.derivedOutput}
          unavailableAliases={model.fields
            .filter((field) => field.fieldId !== editing.outputFieldId)
            .map((field) => field.name)}
          onCancel={() => setEditing(null)}
          onSubmit={(request) =>
            saveFormula({ relationId, editing, command, copy, onSaved, request })
          }
        />
      ) : (
        <DerivedOutputList
          model={model}
          managedFieldId={managedFieldId}
          onEdit={setEditing}
          copy={copy}
        />
      )}
    </section>
  );
}
