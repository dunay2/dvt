/** Shared contextual removal for one admitted relational connection. */
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import { resolveCanvasSemanticEditorCopy } from '../canvasSemanticEditorCopy';
import { Plus, Trash2 } from 'lucide-react';
import type { ReactElement } from 'react';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '../../../components/ui/context-menu';

export function RelationalConnectionMenu({
  children,
  removeLabel,
  onDisconnect,
  onInsert,
}: Readonly<{
  children: ReactElement;
  removeLabel: string;
  onDisconnect?: () => void;
  onInsert?: () => void;
}>): JSX.Element {
  const language = useApplicationLanguageStore((state) => state.language);
  return (
    <ContextMenu modal={false}>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent className="min-w-48 text-sm">
        {onInsert && (
          <ContextMenuItem data-slot="canvas-insert-connection" onSelect={onInsert}>
            <Plus aria-hidden="true" className="size-4" />
            {resolveCanvasSemanticEditorCopy(language).connections.insert}
          </ContextMenuItem>
        )}
        {onDisconnect && (
          <ContextMenuItem
            data-slot="canvas-relational-remove-connection"
            variant="destructive"
            onSelect={onDisconnect}
          >
            <Trash2 aria-hidden="true" className="size-4" />
            {removeLabel}
          </ContextMenuItem>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
}
