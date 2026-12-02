/** Present the staged inputs and delegate disconnection to the owning draft. */
import type { CanvasRelationalTreeWorkbenchCopy } from './canvasRelationalTreeWorkbench.types';
import { canvasRelationalInputPortLabel } from './canvasRelationalInputPorts';
import {
  readCanvasStagedCompositionSignature,
  type CanvasStagedOperation,
} from './canvasStagedOperation';
import type { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import styles from './CanvasStagedOperationInspector.module.css';

export function CanvasStagedOperationInputs({
  staged,
  copy,
  joinCopy,
  summaries,
  onDisconnect,
}: Readonly<{
  staged: CanvasStagedOperation;
  copy: CanvasRelationalTreeWorkbenchCopy;
  joinCopy: ReturnType<typeof resolveCanvasSemanticEditorCopy>['joinRecovery'];
  summaries?: readonly string[];
  onDisconnect?: (port: number) => void;
}>): JSX.Element {
  const isJoin = readCanvasStagedCompositionSignature(staged.operation).operator === 'join';
  const disconnect = isJoin ? onDisconnect : undefined;
  return (
    <>
      <dl className={styles.inputs}>
        {staged.inputs.map((connected, port) => (
          <div
            key={port}
            data-slot="canvas-staged-operation-input-property"
            data-port={port}
            className={styles.input}
          >
            <dt className={styles.inputLabel}>
              {canvasRelationalInputPortLabel(staged, port, copy)}
            </dt>
            <dd className={styles.inputValue}>
              <span>
                {summaries?.[port] ??
                  (connected == null
                    ? copy.relationalTreeMissingLabel
                    : copy.relationalTreeParticipatingLabel)}
              </span>
              {connected != null && disconnect != null ? (
                <button
                  type="button"
                  className={styles.disconnect}
                  data-slot="canvas-staged-join-disconnect"
                  aria-label={port === 0 ? joinCopy.disconnectLeft : joinCopy.disconnectRight}
                  onClick={() => disconnect(port)}
                >
                  {joinCopy.disconnect}
                </button>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
      {disconnect != null && staged.inputs.includes(null) ? (
        <p className={styles.recovery}>{joinCopy.connectMissing}</p>
      ) : null}
    </>
  );
}
