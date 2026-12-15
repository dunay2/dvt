/** Translate keyboard and pointer selection into the same connection actions. */
import { useContext, type SVGProps } from 'react';
import { CanvasConnectionIntent } from '../canvasConnectionIntent';
import type { CanvasConnection } from '../canvasEdgeInsertion';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import { resolveCanvasSemanticEditorCopy } from '../canvasSemanticEditorCopy';

function activate(event: React.KeyboardEvent, select?: () => void, disconnect?: () => void) {
  const remove = event.key === 'Delete' || event.key === 'Backspace';
  const invoke = event.key === 'Enter' || event.key === ' ';
  if (!remove && !invoke) return;
  event.stopPropagation();
  event.preventDefault();
  if (remove) disconnect?.();
  else select?.();
}
export function useEdgeGesture({
  connection,
  onSelect,
  onDisconnect,
  removeLabel,
}: Readonly<{
  connection?: CanvasConnection;
  onSelect?: () => void;
  onDisconnect?: () => void;
  removeLabel: string;
}>) {
  const request = useContext(CanvasConnectionIntent);
  const language = useApplicationLanguageStore((s) => s.language);
  const insert = request && connection ? () => request(connection) : undefined;
  const select = onSelect ?? insert;
  const handlers: SVGProps<SVGPathElement> = {
    'aria-label': onDisconnect
      ? removeLabel
      : resolveCanvasSemanticEditorCopy(language).connections.insert,
    onPointerDown: (event) => event.stopPropagation(),
    onClick: (event) => {
      event.stopPropagation();
      if (onDisconnect) onSelect?.();
      else select?.();
    },
    onContextMenu: (event) => {
      event.stopPropagation();
      onSelect?.();
    },
    onKeyDown: (event) => activate(event, select, onDisconnect),
  };
  return { insert, handlers };
}
