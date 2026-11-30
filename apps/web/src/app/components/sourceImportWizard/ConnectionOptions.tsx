import { CheckCircle2, Database } from 'lucide-react';
import { useEffect, useMemo, useRef, type Ref } from 'react';
import type { WarehouseConnection } from '../../ports/workspace';
import { Card } from '../ui/card';
import { useSourceImportLocalization } from './copy';

function filterConnections(
  connections: readonly WarehouseConnection[],
  searchValue: string
): readonly WarehouseConnection[] {
  const normalizedSearch = searchValue.trim().toLowerCase();
  if (!normalizedSearch) {
    return connections;
  }

  return connections.filter((connection) =>
    [
      connection.id,
      connection.name,
      connection.type,
      connection.database,
      'database source registry governed catalog connection warehouse',
    ]
      .join(' ')
      .toLowerCase()
      .includes(normalizedSearch)
  );
}

type Options = Readonly<{
  connections: readonly WarehouseConnection[];
  selectedConnection: string | null;
  hasConnectionSnapshot: boolean;
  searchValue: string;
  onSelectConnection: (id: string) => void;
}>;

function ConnectionOption({
  connection,
  isSelected,
  focusRef,
  onSelect,
}: Readonly<{
  connection: WarehouseConnection;
  isSelected: boolean;
  focusRef?: Ref<HTMLButtonElement>;
  onSelect: Options['onSelectConnection'];
}>) {
  return (
    <button
      type="button"

      ref={focusRef}
      data-slot="source-import-connection-option"
      aria-pressed={isSelected}
      className={`flex w-full min-w-0 flex-col gap-6 overflow-hidden rounded-xl border bg-card p-4 text-left text-card-foreground transition-all ${
        isSelected ? 'border-blue-500 bg-blue-900/20' : 'border-slate-600 hover:border-gray-600'
      }`}
      onClick={() => onSelect(connection.id)}
    >
      <div className="flex items-center justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <Database className="size-5 shrink-0 text-blue-400" />
          <div className="min-w-0">
            <div className="truncate font-medium">{connection.name}</div>
            <div className="text-xs text-slate-300">
              {connection.type} - {connection.database}
            </div>
            <div className="mt-1 truncate text-[11px] text-slate-400">{connection.id}</div>
          </div>
        </div>
        {isSelected ? <CheckCircle2 className="size-5 shrink-0 text-blue-400" /> : null}
      </div>
    </button>
  );
}

export function ConnectionOptions({
  connections,
  selectedConnection,
  hasConnectionSnapshot,
  searchValue,
  onSelectConnection,
}: Options) {
  const { copy } = useSourceImportLocalization();
  const selectedRef = useRef<HTMLButtonElement>(null);
  const visibleConnections = useMemo(
    () => filterConnections(connections, searchValue),
    [connections, searchValue]
  );
  useEffect(() => {
    selectedRef.current?.scrollIntoView?.({ block: 'center', inline: 'nearest' });
  }, [selectedConnection]);
  if (hasConnectionSnapshot && connections.length === 0)
    return (
      <Card className="border-slate-700 bg-slate-950/40 p-4 text-sm text-slate-300">
        <div className="font-medium text-slate-100">{copy.connection.empty}</div>
        <div className="mt-1">{copy.connection.emptyHint}</div>
      </Card>
    );
  if (hasConnectionSnapshot && visibleConnections.length === 0)
    return (
      <Card className="border-slate-700 bg-slate-950/40 p-4 text-sm text-slate-300">
        {copy.connection.noMatches}
      </Card>
    );
  return visibleConnections.map((connection) => (
    <ConnectionOption
      key={connection.id}
      connection={connection}
      isSelected={connection.id === selectedConnection}
      focusRef={connection.id === selectedConnection ? selectedRef : undefined}
      onSelect={onSelectConnection}
    />
  ));
}
