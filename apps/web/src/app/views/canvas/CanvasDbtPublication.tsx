/** Confirm the destinations of the current complete model without editing its visual graph. */
import type { TransformSqlProjectionResponse } from '@dvt/contracts';
import { FileOutput } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '../../components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '../../components/ui/dialog';
import { Input } from '../../components/ui/input';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { useAuthorizationStore } from '../../stores/authorizationStore';
import { canvasDbtPublicationCopy } from './canvasDbtPublicationCopy';
import type { useCanvasTransformSqlOutput } from './useCanvasTransformSqlOutput';
import { useCanvasDbtPublication } from './useCanvasDbtPublication';

type PublicationProps = Readonly<{
  result: TransformSqlProjectionResponse;
  modelName: string | undefined;
}>;
type Publication = ReturnType<typeof useCanvasDbtPublication>;
type Copy = (typeof canvasDbtPublicationCopy)[keyof typeof canvasDbtPublicationCopy];

export function ProjectedModelPublication({
  projection,
}: Readonly<{
  projection: ReturnType<typeof useCanvasTransformSqlOutput>['state'] | undefined;
}>): JSX.Element | null {
  if (projection?.status !== 'ready' || projection.input.relationId != null) return null;
  return (
    <CanvasDbtPublication
      result={projection.result}
      modelName={projection.input.transformNode.name}
    />
  );
}

export function CanvasDbtPublication(props: PublicationProps): JSX.Element | null {
  const principal = useAuthorizationStore((s) => s.principalId);
  const permissions = useAuthorizationStore((s) => s.userPermissions);
  const { result } = props;
  if (!principal || result.relationId != null) return null;
  if (!permissions.canBrowseFiles || !permissions.canSaveFiles) return null;
  const key = JSON.stringify([
    principal,
    result.canvasId,
    result.transformNodeId,
    result.draftRevision,
    result.semanticPlanSha256,
  ]);
  return <PublishAction key={key} {...props} />;
}

function PublishAction(props: PublicationProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const copy = canvasDbtPublicationCopy[useApplicationLanguageStore((s) => s.language)];
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline">
          <FileOutput aria-hidden="true" />
          {copy.open}
        </Button>
      </DialogTrigger>
      {open && <PublicationForm {...props} copy={copy} close={() => setOpen(false)} />}
    </Dialog>
  );
}

function PublicationForm({
  result,
  modelName,
  copy,
  close,
}: PublicationProps & Readonly<{ copy: Copy; close: () => void }>): JSX.Element {
  const field = useId();
  const action = useCanvasDbtPublication(result, modelName);
  const invalid = action.paths.length === 0;
  return (
    <DialogContent closeLabel={copy.close}>
      <DialogHeader>
        <DialogTitle>{copy.open}</DialogTitle>
        <DialogDescription>{copy.description}</DialogDescription>
      </DialogHeader>
      <form
        className="grid min-w-0 gap-3 text-sm"
        onSubmit={(event) => {
          event.preventDefault();
          action.submit();
        }}
      >
        <div className="grid gap-1">
          <label htmlFor={field}>{copy.label}</label>
          <Input
            id={field}
            value={action.name}
            onChange={(event) => action.change(event.target.value)}
            disabled={action.locked}
            aria-invalid={invalid}
            aria-describedby={invalid ? field + '-hint' : undefined}
            autoComplete="off"
          />
        </div>
        {invalid ? (
          <p id={field + '-hint'} className="text-xs text-(--text-muted)">
            {copy.rules}
          </p>
        ) : (
          <ul
            aria-label={copy.destination}
            className="rounded border bg-(--surface-panel) p-2 font-mono text-xs leading-5 break-all"
          >
            {action.paths.map((path) => (
              <li key={path}>{path}</li>
            ))}
          </ul>
        )}
        <Feedback action={action} copy={copy} />
        <PublicationActions action={action} copy={copy} close={close} />
      </form>
    </DialogContent>
  );
}

function PublicationActions({
  action,
  copy,
  close,
}: Readonly<{ action: Publication; copy: Copy; close: () => void }>): JSX.Element {
  return (
    <DialogFooter>
      <Button type="button" variant="ghost" onClick={close}>
        {action.locked ? copy.close : copy.cancel}
      </Button>
      {!action.saved && (
        <Button type="submit" disabled={!action.canSubmit}>
          {action.pending ? copy.saving : copy.submit}
        </Button>
      )}
    </DialogFooter>
  );
}

function Feedback({
  action,
  copy,
}: Readonly<{ action: Publication; copy: Copy }>): JSX.Element | null {
  if (action.failure) return <p role="alert">{copy[action.failure]}</p>;
  const receipt = action.receipt;
  if (!receipt) return null;
  if (receipt.kind === 'applied')
    return <p role="status">{receipt.writes.length ? copy.saved : copy.unchanged}</p>;
  return (
    <div role="alert" className="break-all">
      <p>{copy[receipt.kind]}</p>
      {receipt.kind === 'conflict' &&
        receipt.conflicts.map((file) => (
          <p key={file.path} className="font-mono text-xs">
            {file.path}
          </p>
        ))}
    </div>
  );
}
