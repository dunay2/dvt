/** Owned concern: present compact, accessible model commands using shared visual tokens. */
import { Hammer, LoaderCircle, Play, SlidersHorizontal } from 'lucide-react';
import { useId, type Ref, type ReactNode } from 'react';
import { Link } from 'react-router';

import { resolveCanvasViewCopy } from '../canvas/canvasCopyCatalog';
import { Button } from '../../components/ui/button';
import { resolveCodeModelCommandCopy } from './codeViewCopy';
import styles from './CodeModelCommandBar.module.css';

export type CodeModelCommandBarProps = Readonly<{
  language: string;
  modelName: string;
  csv?: boolean;
  synchronized: boolean;
  compiled: boolean;
  parameterized?: boolean;
  recovering?: boolean;
  children?: ReactNode;
  compileRef?: Ref<HTMLButtonElement>;
  executeRef?: Ref<HTMLButtonElement>;
  parametersRef?: Ref<HTMLButtonElement>;
  unavailable: boolean;
  blockedReason: string;
  phase: 'idle' | 'compiling' | 'running';
  canCompile: boolean;
  canExecute: boolean;
  runId?: string;
  compile: () => Promise<void>;
  execute: () => Promise<void>;
  configureParameters: () => void;
}>;

function commandLabels({ language, csv, recovering }: CodeModelCommandBarProps) {
  const copy = resolveCodeModelCommandCopy(language);
  if (recovering) {
    const shared = resolveCanvasViewCopy(language);
    return {
      ...copy,
      commands: csv ? copy.csvCommands : copy.commands,
      execute: shared.planPreviewRecoverRunAction,
      running: copy.recovering,
      ready: shared.runReceiptUnavailableMessage,
      scope: shared.runReceiptUnavailableMessage,
    };
  }
  if (!csv) return copy;
  return {
    ...copy,
    commands: copy.csvCommands,
    compile: copy.csvPrepare,
    execute: copy.csvExecute,
    ready: copy.csvReady,
    compileFirst: copy.csvPrepareFirst,
    scope: copy.csvScope,
  };
}

/** Compile and Run share a toolbar; only an accepted current plan enables execution. */
export function CodeModelCommandBar(props: CodeModelCommandBarProps) {
  const copy = commandLabels(props);
  const descriptionId = useId();
  const status = resolveCodeModelCommandStatus(props, copy);
  return (
    <div
      className={styles.bar}
      role="group"
      aria-label={`${copy.commands}: ${props.modelName}`}
      data-slot="code-model-commands"
    >
      <div className={styles.actions}>
        <Button
          ref={props.compileRef}
          type="button"
          className={styles.command}
          variant="outline"
          size="sm"
          data-slot="code-compile-model"
          disabled={!props.canCompile}
          aria-describedby={descriptionId}
          onClick={() => void props.compile()}
        >
          {props.phase === 'compiling' ? (
            <LoaderCircle className={styles.spinner} />
          ) : (
            <Hammer aria-hidden="true" />
          )}
          {copy.compile}
        </Button>
        {props.children}
        <Button
          ref={props.executeRef}
          type="button"
          className={styles.command}
          size="sm"
          data-slot="code-execute-model"
          disabled={!props.canExecute}
          aria-describedby={descriptionId}
          onClick={() => void props.execute()}
        >
          {props.phase === 'running' ? (
            <LoaderCircle className={styles.spinner} />
          ) : (
            <Play aria-hidden="true" />
          )}
          {copy.execute}
        </Button>
        {props.parameterized && (
          <Button
            ref={props.parametersRef}
            type="button"
            className={styles.command}
            variant="ghost"
            size="sm"
            data-slot="code-configure-model-parameters"
            aria-haspopup="dialog"
            disabled={!props.canCompile}
            onClick={props.configureParameters}
          >
            <SlidersHorizontal aria-hidden="true" />
            {copy.parametersAction}
          </Button>
        )}
      </div>
      <span className={styles.status} id={descriptionId} role="status" title={copy.scope}>
        {status}
      </span>
      {props.runId === undefined ? null : (
        <Link className={styles.runLink} to={`/runs/${encodeURIComponent(props.runId)}`}>
          {copy.viewRun}
        </Link>
      )}
    </div>
  );
}

function resolveCodeModelCommandStatus(
  props: CodeModelCommandBarProps,
  copy: ReturnType<typeof resolveCodeModelCommandCopy>
): string {
  if (props.phase === 'compiling') return copy.compiling;
  if (props.phase === 'running') return copy.running;
  if (!props.synchronized) return copy.saveFirst;
  if (props.unavailable) return props.blockedReason;
  return props.compiled ? copy.ready : copy.compileFirst;
}
