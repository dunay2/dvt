/** A single accessible presentation of accepted SQL for Code analyses and model previews. */
import type { DbtModelPreviewSql } from '@dvt/contracts';
import { FileCode2 } from 'lucide-react';
import { useRef, useState, type RefObject } from 'react';

import { Button } from '../../components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../../components/ui/dialog';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';

import { resolveCodeModelCommandCopy } from './codeViewCopy';
import styles from './CodeModelCommandBar.module.css';

type DocumentIdentity = Readonly<{
  fileName: string;
  targetName: string;
  contentSetSha256: string;
}>;

type DocumentProps = DocumentIdentity &
  Readonly<{
    kind: 'model' | 'analysis';
    originalFilePath: string;
    dependencyUniqueIds: readonly string[];
    compiledSql: string;
    trigger: RefObject<HTMLButtonElement | null>;
    dismiss: () => void;
  }>;

export function CodeCompiledSqlDialog(props: DocumentProps) {
  const language = useApplicationLanguageStore((s) => s.language);
  const copy = resolveCodeModelCommandCopy(language);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) props.dismiss();
      }}
    >
      <DialogContent
        className={styles.analysisDialog}
        closeLabel={copy.close}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          props.trigger.current?.focus();
        }}
      >
        <DialogTitle className={styles.title}>
          {copy.compiledAnalysis} · {props.fileName}
        </DialogTitle>
        <DialogDescription className={styles.description}>
          {props.originalFilePath} · {props.targetName} · {props.contentSetSha256.slice(0, 12)}
        </DialogDescription>
        {props.dependencyUniqueIds.length > 0 && (
          <div className={styles.status}>
            {copy.analysisInputs} · {props.dependencyUniqueIds.join(', ')}
          </div>
        )}
        <pre
          data-slot={props.kind === 'model' ? 'dbt-compiled-model' : 'dbt-compiled-analysis'}
          className={styles.analysisSql}
          tabIndex={0}
        >
          <code>{props.compiledSql}</code>
        </pre>
      </DialogContent>
    </Dialog>
  );
}

export function CodeModelSqlButton({
  receipt,
  ...identity
}: DocumentIdentity & Readonly<{ receipt: DbtModelPreviewSql | undefined }>) {
  const language = useApplicationLanguageStore((s) => s.language);
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button
        ref={button}
        type="button"
        className={styles.command}
        variant="ghost"
        size="sm"
        data-slot="code-inspect-model-sql"
        disabled={!receipt}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <FileCode2 aria-hidden="true" />
        {resolveCodeModelCommandCopy(language).inspectSql}
      </Button>
      {open && receipt && (
        <CodeCompiledSqlDialog
          {...identity}
          {...receipt}
          kind="model"
          trigger={button}
          dismiss={() => setOpen(false)}
        />
      )}
    </>
  );
}
