/** Create a named Canvas through the current workspace's guarded document command. */
import { CanvasHumanNameV1Schema } from '@dvt/contracts';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '../../components/ui/popover';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { useCanvasWorkspaceMenuContributionStore } from './canvasWorkspaceMenuContributionStore';
import { resolveCanvasExplorerCopy } from './explorer/canvasExplorerCopy';
import styles from './CanvasWorkspaceMenuControls.module.css';

export function CanvasCreateDocumentControl() {
  const copy = resolveCanvasExplorerCopy(useApplicationLanguageStore((state) => state.language));
  const addCanvas = useCanvasWorkspaceMenuContributionStore(
    (state) => state.contribution?.onAddCanvas
  );
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          data-slot="canvas-create-document"
          type="button"
          size="icon"
          variant="ghost"
          disabled={!addCanvas}
          aria-label={copy.addCanvas}
          title={copy.addCanvas}
        >
          <Plus aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" aria-label={copy.addCanvas}>
        <CanvasNameForm onAdd={addCanvas} copy={copy} />
      </PopoverContent>
    </Popover>
  );
}

function CanvasNameForm({
  onAdd,
  copy,
}: Readonly<{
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
        if (parsed.success) onAdd?.(parsed.data);
      }}
    >
      <label>
        {copy.canvasName}
        <Input value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <Button type="submit" size="sm" disabled={!parsed.success || !onAdd}>
        {copy.createCanvas}
      </Button>
    </form>
  );
}
