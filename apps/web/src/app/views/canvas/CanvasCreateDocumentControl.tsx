/** Create a named Canvas through the current workspace's guarded document command. */
import { CanvasHumanNameV1Schema } from '@dvt/contracts';
import { Plus, PanelsTopLeft, Box, Database, Blocks } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '../../components/ui/popover';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import {
  useCanvasWorkspaceMenuContributionStore,
  type CanvasCreationOptions,
} from './canvasWorkspaceMenuContributionStore';
import { resolveCanvasExplorerCopy } from './explorer/canvasExplorerCopy';
import styles from './CanvasWorkspaceMenuControls.module.css';

const creationItems = [
  { key: 'addModel', Icon: Box },
  { key: 'importSource', Icon: Database },
  { key: 'otherComponents', Icon: Blocks },
] as const;

function availableActions(creation: CanvasCreationOptions | null) {
  return creationItems.flatMap(({ key, Icon }) => {
    const action = creation?.[key];
    return action ? [{ key, Icon, action }] : [];
  });
}

export function CanvasCreateDocumentControl() {
  const copy = resolveCanvasExplorerCopy(useApplicationLanguageStore((state) => state.language));
  const addCanvas = useCanvasWorkspaceMenuContributionStore(
    (state) => state.contribution?.onAddCanvas
  );
  const creation = useCanvasWorkspaceMenuContributionStore((state) => state.creation);
  const trigger = useRef<HTMLButtonElement>(null);
  const handedOff = useRef(false);
  const [open, setOpen] = useState(false);
  const [naming, setNaming] = useState(false);
  const actions = availableActions(creation);
  const disabled = !addCanvas && actions.length === 0;
  function changeOpen(next: boolean) {
    if (next) handedOff.current = false;
    setOpen(next);
    setNaming(false);
  }
  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>
        <Button
          data-slot="canvas-new"
          ref={trigger}
          type="button"
          size="sm"
          variant="ghost"
          disabled={disabled}
          aria-label={copy.newItem}
          title={disabled ? copy.newUnavailable : copy.newItem}
        >
          <Plus aria-hidden="true" />
          {copy.newItem}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label={copy.newItem}
        className={naming ? styles.createDocumentForm : styles.creationList}
        onCloseAutoFocus={(event) => {
          if (handedOff.current) event.preventDefault();
        }}
      >
        {naming ? (
          <CanvasNameForm onAdd={addCanvas} onDone={() => changeOpen(false)} copy={copy} />
        ) : (
          <>
            {addCanvas && (
              <Button
                data-slot="canvas-create-document"
                size="sm"
                variant="ghost"
                onClick={() => setNaming(true)}
              >
                <PanelsTopLeft aria-hidden="true" />
                {copy.addCanvas}
              </Button>
            )}
            {actions.map(({ key, Icon, action }) => (
              <Button
                key={key}
                size="sm"
                variant="ghost"
                onClick={() => {
                  if (!trigger.current) return;
                  handedOff.current = true;
                  changeOpen(false);
                  action(trigger.current);
                }}
              >
                <Icon aria-hidden="true" />
                {copy[key]}
              </Button>
            ))}
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}

function CanvasNameForm({
  onDone,
  onAdd,
  copy,
}: Readonly<{
  onDone: () => void;
  onAdd?: (title: string) => void;
  copy: ReturnType<typeof resolveCanvasExplorerCopy>;
}>) {
  const [name, setName] = useState('');
  const parsed = CanvasHumanNameV1Schema.safeParse(name);
  return (
    <form
      data-slot="canvas-document-name-form"
      className={styles.createDocumentForm}
      onSubmit={(event) => {
        event.preventDefault();
        if (parsed.success && onAdd) {
          onAdd(parsed.data);
          onDone();
        }
      }}
    >
      <label>
        {copy.canvasName}
        <Input autoFocus value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <Button type="submit" size="sm" disabled={!parsed.success || !onAdd}>
        {copy.createCanvas}
      </Button>
    </form>
  );
}
