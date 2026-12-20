/** Read-only navigation and status for the current model neighborhood. */
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { resolveCodeInlineReferenceCopy } from '../code/codeViewCopy';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';
import { DbtDependencyViewport } from './DbtDependencyViewport';
import type { DbtDependencyInspection } from './dbtDependencyInspection';
import styles from './DbtDependencyCanvas.module.css';

export type DependencyCanvasProps = Readonly<{
  graph?: DbtDependencyInspection;
  open: (path?: string) => Promise<boolean>;
  dismiss: () => void;
}>;

function DependencyHeader({
  graph,
  navigate,
  dismiss,
  labels,
}: Readonly<{
  graph?: DbtDependencyInspection;
  navigate: () => void;
  dismiss: () => void;
  labels: ReturnType<typeof resolveCodeInlineReferenceCopy>;
}>): JSX.Element {
  const back = useRef<HTMLButtonElement>(null);
  const model = graph?.nodes.find((node) => node.id === graph.modelId);
  useLayoutEffect(() => {
    if (!graph) back.current?.focus({ preventScroll: true });
  }, [graph]);
  return (
    <header className={styles.header}>
      <Button ref={back} type="button" size="sm" variant="ghost" onClick={() => navigate()}>
        <ArrowLeft aria-hidden="true" />
        {labels.backToCode}
      </Button>
      <strong>{model?.name}</strong>
      <span>{labels.readOnly}</span>
      {graph?.edges.length === 0 && <span role="status">{labels.noInputs}</span>}
      <Button type="button" size="sm" variant="outline" onClick={dismiss}>
        {labels.showFullFlow}
      </Button>
    </header>
  );
}

export function DbtDependencyCanvas({ graph, open, dismiss }: DependencyCanvasProps): JSX.Element {
  const language = useApplicationLanguageStore((s) => s.language);
  const labels = useMemo(() => resolveCodeInlineReferenceCopy(language), [language]);
  const copy = useMemo(() => resolveCanvasViewCopy(language), [language]);
  const [failed, setFailed] = useState(false);
  const navigate = useCallback(
    (path?: string): void => {
      void open(path).then((accepted) => setFailed(!accepted));
    },
    [open]
  );
  return (
    <section
      className={styles.inspection}
      data-slot="dbt-dependency-inspection"
      aria-label={labels.inspectDependencies}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        event.preventDefault();
        event.stopPropagation();
        navigate();
      }}
    >
      <DependencyHeader graph={graph} navigate={navigate} dismiss={dismiss} labels={labels} />
      {(!graph || failed) && (
        <p role="alert" className="p-3">
          {labels.dependencyUnavailable}
        </p>
      )}
      {graph && (
        <DbtDependencyViewport copy={copy} labels={labels} graph={graph} onOpen={navigate} />
      )}
    </section>
  );
}
