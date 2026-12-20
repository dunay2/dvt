/** Present compilation feedback and SQL with no model execution controls. */
import { FileCode2 } from 'lucide-react';
import { useRef } from 'react';

import { Button } from '../../components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../../components/ui/dialog';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';

import { resolveCodeModelCommandCopy } from './codeViewCopy';
import { useCodeAnalysis, type AnalysisSession } from './useCodeAnalysis';
import styles from './CodeModelCommandBar.module.css';

export function CodeAnalysisCommands(session: AnalysisSession) {
  const language = useApplicationLanguageStore((s) => s.language);
  const copy = resolveCodeModelCommandCopy(language);
  const button = useRef<HTMLButtonElement>(null);
  const { receipt, compile, dismiss, status, pending, enabled } = useCodeAnalysis(session);
  return (
    <>
      <div className={styles.bar} data-slot="code-analysis-commands">
        <Button
          ref={button}
          className={styles.command}
          size="sm"
          data-slot="code-compile-analysis"
          disabled={!enabled}
          aria-busy={pending}
          onClick={() => void compile()}
        >
          <FileCode2 aria-hidden="true" />
          {copy.compileAnalysis}
        </Button>
        <span role="status" className={styles.status}>
          {copy[status]}
        </span>
      </div>
      {receipt && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) dismiss();
          }}
        >
          <DialogContent
            className={styles.analysisDialog}
            closeLabel={copy.close}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              button.current?.focus();
            }}
          >
            <DialogTitle className={styles.title}>
              {copy.compiledAnalysis} · {session.file.name}
            </DialogTitle>
            <DialogDescription className={styles.description}>
              {receipt.request.originalFilePath} · {receipt.request.targetName} ·{' '}
              {receipt.request.contentSetSha256.slice(0, 12)}
            </DialogDescription>
            {receipt.dependencyUniqueIds.length > 0 && (
              <div className={styles.status}>
                {copy.analysisInputs} · {receipt.dependencyUniqueIds.join(', ')}
              </div>
            )}
            <pre data-slot="dbt-compiled-analysis" className={styles.analysisSql} tabIndex={0}>
              <code>{receipt.compiledSql}</code>
            </pre>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
