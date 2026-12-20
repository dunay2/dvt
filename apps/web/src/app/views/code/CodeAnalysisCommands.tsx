/** Present compilation feedback and SQL with no model execution controls. */
import { FileCode2 } from 'lucide-react';
import { useRef } from 'react';

import { Button } from '../../components/ui/button';
import { CodeCompiledSqlDialog } from './CodeCompiledSqlDialog';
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
        <CodeCompiledSqlDialog
          kind="analysis"
          trigger={button}
          dismiss={dismiss}
          fileName={session.file.name}
          originalFilePath={receipt.request.originalFilePath}
          targetName={receipt.request.targetName}
          contentSetSha256={receipt.request.contentSetSha256}
          dependencyUniqueIds={receipt.dependencyUniqueIds}
          compiledSql={receipt.compiledSql}
        />
      )}
    </>
  );
}
