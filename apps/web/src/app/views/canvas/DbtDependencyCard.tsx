/** Accessible file navigation for one projected dbt dependency. */
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { useLayoutEffect, useRef } from 'react';
import { Database, Box } from 'lucide-react';
import type { DependencyCardData } from './dbtDependencyViewportProjection';
import styles from './DbtDependencyCanvas.module.css';

export function DbtDependencyCard({ id, data }: NodeProps<Node<DependencyCardData>>): JSX.Element {
  const target = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (data.focused) target.current?.focus({ preventScroll: true });
  }, [data.focused, id]);
  const Icon = data.source ? Database : Box;
  return (
    <>
      {data.input && <Handle type="target" position={Position.Left} isConnectable={false} />}
      <button
        type="button"
        ref={target}
        data-resource-id={id}
        aria-current={data.focused || undefined}
        className={`nodrag nopan ${styles.card}`}
        onClick={data.open}
        aria-disabled={!data.open}
      >
        <span>
          <Icon size={15} aria-hidden="true" />
          {data.label}
        </span>
        <strong title={data.name}>{data.name}</strong>
      </button>
      {data.output && <Handle type="source" position={Position.Right} isConnectable={false} />}
    </>
  );
}
