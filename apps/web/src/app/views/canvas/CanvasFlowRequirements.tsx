/** Present publication controls on the confirmed Flow and the reviewed execution. */
import { useState } from 'react';
import { DVT_POSTGRES_MAX_PUBLICATIONS } from '@dvt/contracts';
import { Button } from '../../components/ui/button';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import type { CanvasOutputReview } from './canvasDvtPreviewProjection';
import type { CanvasShellProps } from './canvasShell.types';
import type { CanvasNodeWorkbenchContribution } from './canvasNodeWorkbenchContribution';
import {
  requirementConflict,
  type FlowOutput,
  type FlowRequirements,
  type RequirementChange,
} from './canvasRequirementPolicy';

const labels = {
  es: {
    title: 'Requiere que termine bien',
    cycle: 'Esta publicación depende del resultado actual. Se formaría un ciclo.',
    limit: 'El plan admite hasta tres publicaciones.',
    failed: 'No se guardó el cambio. Revisa la versión del Flow.',
    add: (name: string) => 'Añadir ' + name + ' a la ejecución',
  },
  en: {
    title: 'Requires successful completion',
    cycle: 'This publication depends on the current result. Adding it would create a cycle.',
    limit: 'The plan allows up to three publications.',
    failed: 'The change was not saved. Check the Flow revision.',
    add: (name: string) => 'Add ' + name + ' to the run',
  },
};

type Editor = Readonly<{
  publicationId: string;
  outputs: readonly FlowOutput[];
  rules: FlowRequirements;
  save?: (change: RequirementChange) => Promise<string | null>;
}>;

function useRequirementSave({ save, publicationId }: Editor) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const submit = async (predecessorId: string, checked: boolean): Promise<void> => {
    if (!save || pending) return;
    setPending(true);
    setFailed(false);
    try {
      const result = await save({
        kind: 'requirement',
        publicationId,
        predecessorId,
        required: checked,
      });
      setFailed(result === null);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  };
  return { pending, failed, submit };
}

function alternatives(outputs: readonly FlowOutput[], publicationId: string) {
  const connection = outputs.find((output) => output.id === publicationId)?.publication
    ?.connectionId;
  return outputs.filter(
    (item) => item.id !== publicationId && item.publication?.connectionId === connection
  );
}

export function RequirementEditor(props: Editor) {
  const { publicationId, outputs, rules, save } = props;
  const copy = labels[useApplicationLanguageStore((s) => s.language)];
  const { pending, failed, submit } = useRequirementSave(props);
  const candidates = alternatives(outputs, publicationId);
  const required = rules?.find((rule) => rule.publicationId === publicationId)?.requires ?? [];
  return (
    <fieldset className="space-y-1 text-xs" disabled={!save || pending} aria-busy={pending}>
      <legend className="font-medium">{copy.title}</legend>
      {candidates.map(({ id, name }) => {
        const checked = required.includes(id);
        const conflict = checked
          ? undefined
          : requirementConflict(rules, outputs, publicationId, id);
        return (
          <label key={id} className="flex items-start gap-2">
            <input
              type="checkbox"
              checked={checked}
              disabled={!!conflict}
              onChange={(event) => void submit(id, event.currentTarget.checked)}
            />
            <span className="break-all">
              {name}
              {conflict && <small className="block">{copy[conflict]}</small>}
            </span>
          </label>
        );
      })}
      {failed && <p role="alert">{copy.failed}</p>}
    </fieldset>
  );
}

export function requirementContribution(
  panels: Pick<CanvasShellProps['panels'], 'activeCanvas' | 'inspectorNode'> & {
    canEditNode: boolean;
  },
  readiness: CanvasShellProps['chromeState']['planRunReadiness'] | undefined,
  command: CanvasShellProps['canvasCommands']['flowRevision'],
  revision: string | undefined
): CanvasNodeWorkbenchContribution[] {
  const { activeCanvas, inspectorNode, canEditNode } = panels;
  const outputs = readiness?.outputReview?.outputs ?? readiness?.diagnostic?.outputCandidates;
  if (!activeCanvas || !inspectorNode || !outputs) return [];
  const current = outputs.find(
    (item) => item.id === inspectorNode.id || item.publication?.modelId === inspectorNode.id
  );
  if (!current?.publication) return [];
  const candidates = alternatives(outputs, current.id);
  if (!candidates.length) return [];
  const save =
    canEditNode && revision && command
      ? (change: RequirementChange) => command({ ...change, flowId: activeCanvas.id, revision })
      : undefined;
  return [
    {
      id: 'flow-requirements',
      nodeId: inspectorNode.id,
      sectionId: 'general',
      placement: 'before-body',
      content: (
        <RequirementEditor
          key={JSON.stringify([activeCanvas.id, revision, current.id])}
          publicationId={current.id}
          rules={activeCanvas.publicationRequirements}
          outputs={outputs}
          save={save}
        />
      ),
    },
  ];
}

export function ReviewedRequirements({
  review,
  choose,
}: Readonly<{
  review: CanvasOutputReview;
  choose: (ids: string[], maxParallel: number) => void;
}>) {
  const copy = labels[useApplicationLanguageStore((s) => s.language)];
  if (!review.requirements?.length && !review.missing?.length) return null;
  const names = new Map(review.outputs.map(({ id, name }) => [id, name]));
  const name = (id: string) => names.get(id) ?? id;
  const missing = review.missing ?? [];
  const ids = [...review.selected.map((output) => output.id), ...missing];
  const canAdd =
    ids.length <= DVT_POSTGRES_MAX_PUBLICATIONS && missing.every((id) => names.has(id));
  return (
    <>
      {review.requirements?.map((rule) => (
        <p key={rule.publicationId}>
          {name(rule.publicationId)} · {copy.title} {rule.requires.map(name).join(', ')}
        </p>
      ))}
      {missing.length > 0 && canAdd && (
        <Button size="sm" type="button" onClick={() => choose(ids, review.maxParallel)}>
          {copy.add(missing.map(name).join(', '))}
        </Button>
      )}
    </>
  );
}
