/** One creation control for the shared strip. Editors own validation and authoring. */
import { CanvasHumanNameV1Schema } from '@dvt/contracts';
import { Plus, PanelsTopLeft, Box, CodeXml } from 'lucide-react';
import { useContext, useRef, useState, useLayoutEffect, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { WorkbenchActivation, type DocumentFamily } from './workbenchContext';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { useAuthorizationStore } from '../../stores/authorizationStore';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { useCanvasWorkspaceMenuContributionStore } from '../../views/canvas/canvasWorkspaceMenuContributionStore';
import {
  getCanvasDraftPresentationState,
  subscribeCanvasDraftPresentationState,
} from '../../views/canvas/canvasDraftPresentationStore';
import { workbenchCopy } from './workbenchCopy';
import styles from './WorkbenchNewDocument.module.css';

type Props = Readonly<{ active: DocumentFamily; onNewSheet: () => void }>;

function isCanvasPending() {
  return getCanvasDraftPresentationState().routeReadiness.status === 'pending';
}

function useModelCatalogue(active: DocumentFamily, unavailable: string) {
  const pending = useSyncExternalStore(
    subscribeCanvasDraftPresentationState,
    isCanvasPending,
    isCanvasPending
  );
  const trigger = useRef<HTMLButtonElement>(null);
  const [requested, request] = useState(false);
  const creation = useCanvasWorkspaceMenuContributionStore((state) => state.creation);
  useLayoutEffect(() => {
    if (!requested) return;
    if (active !== 'canvas') return request(false);
    // A viewport can register before the draft supplies the writable node kinds.
    if (pending) return;
    request(false);
    if (!creation?.addModel || !trigger.current) return void toast.error(unavailable);
    creation.addModel(trigger.current);
  }, [active, requested, pending, creation, unavailable]);
  function open() {
    useCanvasWorkspaceMenuContributionStore.getState().modelBrowser?.onCanvas();
    request(true);
  }
  return { trigger, open, available: !!creation?.addModel };
}

function useCanvasChoices(active: DocumentFamily, modelAvailable: boolean) {
  const canvas = useCanvasWorkspaceMenuContributionStore((state) => state.contribution);
  const permissions = useAuthorizationStore((state) => state.userPermissions);
  // Before the first visit only offer navigation. Only mounted commands can author a document.
  const unmounted = active === 'sql' && !canvas && permissions.canEditEdges;
  return {
    canName: !!canvas?.onAddCanvas || (unmounted && permissions.canPersistGraphDraft),
    canModel: modelAvailable || unmounted,
    addCanvas: canvas?.onAddCanvas,
  };
}

function useDocumentMenu({ active, onNewSheet }: Props, unavailable: string) {
  const activate = useContext(WorkbenchActivation);
  const model = useModelCatalogue(active, unavailable);
  const [panel, setPanel] = useState<'closed' | 'choices' | 'name'>('closed');
  const handedOff = useRef(false);
  const choices = useCanvasChoices(active, model.available);
  function changeOpen(next: boolean) {
    if (next) handedOff.current = false;
    setPanel(next ? 'choices' : 'closed');
  }
  function select(family: DocumentFamily, command: () => void) {
    handedOff.current = true;
    changeOpen(false);
    activate(family, command);
  }
  return {
    trigger: model.trigger,
    handedOff,
    changeOpen,
    panel,
    ...choices,
    requestName: () =>
      select('canvas', () => {
        handedOff.current = false;
        setPanel('name');
      }),
    addModel: () => select('canvas', model.open),
    addSheet: () => select('sql', onNewSheet),
  };
}

export function WorkbenchNewDocument(props: Props) {
  const copy = workbenchCopy[useApplicationLanguageStore((state) => state.language)];
  const menu = useDocumentMenu(props, copy.newUnavailable);
  const naming = menu.panel === 'name';
  return (
    <Popover open={menu.panel !== 'closed'} onOpenChange={menu.changeOpen}>
      <PopoverTrigger asChild>
        <Button
          data-slot="canvas-new"
          ref={menu.trigger}
          type="button"
          size="icon"
          className={styles.newButton}
          variant="ghost"
          aria-label={copy.newItem}
          title={copy.newItem}
        >
          <Plus aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label={copy.newItem}
        data-slot={naming ? 'document-name' : 'document-choices'}
        className={naming ? styles.createDocumentForm : styles.creationList}
        onCloseAutoFocus={(event) => {
          if (menu.handedOff.current) event.preventDefault();
        }}
      >
        {naming ? (
          <CanvasNameForm
            onAdd={menu.addCanvas}
            onDone={() => menu.changeOpen(false)}
            copy={copy}
          />
        ) : (
          <>
            <Button
              data-slot="canvas-create-document"
              size="sm"
              variant="ghost"
              disabled={!menu.canName}
              onClick={menu.requestName}
            >
              <PanelsTopLeft aria-hidden="true" />
              {copy.addCanvas}
            </Button>
            <Button size="sm" variant="ghost" disabled={!menu.canModel} onClick={menu.addModel}>
              <Box aria-hidden="true" />
              {copy.addModel}
            </Button>
            <Button size="sm" variant="ghost" onClick={menu.addSheet}>
              <CodeXml aria-hidden="true" />
              SQL
            </Button>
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
  copy: typeof workbenchCopy.en;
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
