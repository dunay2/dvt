/**
 * Owned concern: present Canvas document selection and project snapshot commands.
 * @baseline GH-3765: project snapshots belong in the rail Project menu; files belong in Code.
 * @decision Retain the native picker receiver; notify its menu owner only after capturing a file.
 * @consequence Cancellation retains the receiver; file selection closes Project before existing dispatch.
 * @version 1.0.0
 */
import { Download, Upload, PanelsTopLeft } from 'lucide-react';
import { useRef, type ChangeEvent } from 'react';

import {
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from '../../components/ui/dropdown-menu';
import type { CanvasWorkspaceMenuContribution } from './canvasWorkspaceMenuContributionStore';
import { useCanvasWorkspaceMenuContributionStore } from './canvasWorkspaceMenuContributionStore';
import { canvasViewCopy } from './copy';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import styles from './CanvasWorkspaceMenuControls.module.css';

type CanvasWorkspaceMenuControlsProps = Readonly<{
  onSnapshotFileSelected?: () => void;
}>;

function CanvasDocumentSelectionMenu({
  canvasDocuments,
  activeCanvas,
  onSelectCanvas,
}: Pick<
  CanvasWorkspaceMenuContribution,
  'canvasDocuments' | 'activeCanvas' | 'onSelectCanvas'
>): JSX.Element | null {
  if (canvasDocuments == null || canvasDocuments.length <= 1) return null;
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger
        data-slot="canvas-workspace-canvases-command"
        disabled={onSelectCanvas == null}
      >
        <PanelsTopLeft aria-hidden="true" className={styles.menuIcon} />
        {canvasViewCopy.projectCanvasMenuLabel}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        <DropdownMenuRadioGroup value={activeCanvas?.id} onValueChange={onSelectCanvas}>
          {canvasDocuments.map((canvas) => (
            <DropdownMenuRadioItem key={canvas.id} value={canvas.id}>
              {canvas.title}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

export function CanvasWorkspaceMenuControls({
  onSnapshotFileSelected,
}: CanvasWorkspaceMenuControlsProps = {}): JSX.Element | null {
  const contribution = useCanvasWorkspaceMenuContributionStore((state) => state.contribution);
  useApplicationLanguageStore((state) => state.language);
  const importInputRef = useRef<HTMLInputElement>(null);

  if (contribution == null) {
    return null;
  }

  return (
    <>
      <CanvasDocumentSelectionMenu
        canvasDocuments={contribution.canvasDocuments}
        activeCanvas={contribution.activeCanvas}
        onSelectCanvas={contribution.onSelectCanvas}
      />
      <DropdownMenuSeparator />
      <DropdownMenuLabel>{canvasViewCopy.toolbarProjectSnapshotMenuLabel}</DropdownMenuLabel>
      <DropdownMenuItem
        data-slot="canvas-workspace-export-command"
        disabled={
          !contribution.canExportProjectSnapshot || contribution.onExportProjectSnapshot == null
        }
        onSelect={() => contribution.onExportProjectSnapshot?.()}
      >
        <Download className={styles.menuIcon} />
        {canvasViewCopy.toolbarExportSnapshotLabel}
      </DropdownMenuItem>
      <DropdownMenuItem
        data-slot="canvas-workspace-import-command"
        disabled={
          !contribution.canImportProjectSnapshot || contribution.onImportProjectSnapshotFile == null
        }
        onSelect={(event) => {
          event.preventDefault();
          importInputRef.current?.click();
        }}
      >
        <Upload className={styles.menuIcon} />
        {canvasViewCopy.toolbarImportSnapshotLabel}
      </DropdownMenuItem>
      <input
        ref={importInputRef}
        type="file"
        accept="application/json,.json"
        data-slot="canvas-workspace-import-input"
        className={styles.fileInput}
        aria-label={canvasViewCopy.toolbarImportSnapshotLabel}
        onChange={(event) =>
          handoffProjectSnapshotFile(
            event,
            onSnapshotFileSelected,
            contribution.onImportProjectSnapshotFile
          )
        }
      />
    </>
  );
}

function handoffProjectSnapshotFile(
  event: ChangeEvent<HTMLInputElement>,
  onSnapshotFileSelected: (() => void) | undefined,
  onImportProjectSnapshotFile: CanvasWorkspaceMenuContribution['onImportProjectSnapshotFile']
): void {
  const file = event.currentTarget.files?.[0];
  event.currentTarget.value = '';
  if (file == null) return;
  onSnapshotFileSelected?.();
  onImportProjectSnapshotFile?.(file);
}
