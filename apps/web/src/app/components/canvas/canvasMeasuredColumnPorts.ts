/** Admit column edges after React Flow measures the exact handles rendered by both cards. */
import { useReactFlow, type Edge } from '@xyflow/react';
import { createContext, useCallback, useMemo, useState } from 'react';

type ColumnLayoutListener = (nodeId: string, mountedHandleIds: readonly string[]) => () => void;
export const CanvasMeasuredColumnPorts = createContext<ColumnLayoutListener | null>(null);

type PortsByNode = ReadonlyMap<string, ReadonlySet<string>>;
const emptyPorts: ReadonlySet<string> = new Set();

function updateMountedPorts(
  current: PortsByNode,
  nodeId: string,
  next: ReadonlySet<string>
): PortsByNode {
  const previous = current.get(nodeId) ?? emptyPorts;
  if (previous.size === next.size && [...next].every((id) => previous.has(id))) return current;
  const updated = new Map(current);
  if (next.size === 0) updated.delete(nodeId);
  else updated.set(nodeId, next);
  return updated;
}

function fieldEndpointsMounted(edge: Edge, ports: PortsByNode | null): boolean {
  if (edge.type !== 'columnLineage') return true;
  return (
    ports?.get(edge.source)?.has(edge.sourceHandle ?? '') === true &&
    ports.get(edge.target)?.has(edge.targetHandle ?? '') === true
  );
}

export function useMeasuredColumnEdges(edges: Edge[], compact: boolean) {
  const { getInternalNode } = useReactFlow();
  const [mounted, setMounted] = useState<PortsByNode>(() => new Map());
  const onColumnLayout = useCallback(
    (nodeId: string, mountedHandleIds: readonly string[]) => {
      const requested = new Set(mountedHandleIds);
      const publish = () => {
        const bounds = getInternalNode(nodeId)?.internals.handleBounds;
        const measured = [...(bounds?.source ?? []), ...(bounds?.target ?? [])];
        const ids = new Set(
          measured.flatMap((handle) => (handle.id && requested.has(handle.id) ? [handle.id] : []))
        );
        setMounted((previous) => updateMountedPorts(previous, nodeId, ids));
      };
      // Withdraw removed rows before the native measurement and admit new rows once measured.
      publish();
      const frame = requestAnimationFrame(publish);
      return () => {
        cancelAnimationFrame(frame);
        setMounted((previous) => updateMountedPorts(previous, nodeId, emptyPorts));
      };
    },
    [getInternalNode]
  );

  const visiblePorts = compact ? null : mounted;
  const visibleEdges = useMemo(
    () => edges.filter((edge) => fieldEndpointsMounted(edge, visiblePorts)),
    [edges, visiblePorts]
  );
  return { edges: visibleEdges, onColumnLayout: compact ? null : onColumnLayout };
}
