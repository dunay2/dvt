/** Bind shared connection metadata to the passive project explorer, with an explicit unavailable boundary. */
import { useWarehouseConnectionsQuery } from '../../../queries/warehouseConnectionQueries';
import { useOptionalWarehouseSourceImportPort } from '../../../services/AppServicesContext';
import type { IWarehouseSourceImportPort } from '../../../ports/workspace';
import { useSourceImportLocalization } from '../../../components/sourceImportWizard/copy';
import { useExplorerCatalogue } from './ExplorerResources';
import { useCanvasModelBrowserPresentation } from '../CanvasModelBrowser';
import {
  CanvasExplorerConnections,
  type CanvasExplorerConnectionState,
  type CanvasExplorerConnectionsProps,
} from './CanvasExplorerConnections';

type Props = Pick<CanvasExplorerConnectionsProps, 'onManage'>;

export function CanvasWarehouseConnections(props: Props): JSX.Element {
  const port = useOptionalWarehouseSourceImportPort();
  const browser = useCanvasModelBrowserPresentation();
  const presentation = browser?.cataloguePresentation.connections;
  return port == null ? (
    <CanvasExplorerConnections
      state={{ status: 'unavailable' }}
      presentation={presentation}
      {...props}
    />
  ) : (
    <ConnectedWarehouseConnections port={port} presentation={presentation} {...props} />
  );
}

function ConnectedWarehouseConnections({
  port,
  ...props
}: Omit<CanvasExplorerConnectionsProps, 'state' | 'onRetry'> &
  Readonly<{ port: IWarehouseSourceImportPort }>): JSX.Element {
  const { readConnections } = useExplorerCatalogue();
  const query = useWarehouseConnectionsQuery(port, { enabled: readConnections });
  const { copy } = useSourceImportLocalization();
  const state: CanvasExplorerConnectionState =
    query.data !== undefined
      ? {
          status: 'ready',
          connections: query.data,
          refreshing: query.isFetching,
          ...(query.isError ? { refreshErrorMessage: copy.loadConnectionsError } : {}),
        }
      : query.isError
        ? { status: 'error', message: copy.loadConnectionsError }
        : { status: query.fetchStatus === 'idle' ? 'idle' : 'loading' };
  return (
    <CanvasExplorerConnections
      state={state}
      {...props}
      onRetry={() => {
        void query.refetch();
      }}
    />
  );
}
