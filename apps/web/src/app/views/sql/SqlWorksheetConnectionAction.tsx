import { Link } from 'react-router';
import { Plug } from 'lucide-react';
import { Button } from '../../components/ui/button';
import type { WorkspaceScope } from '../../ports/sessionContext';
import { projectManagementLocation } from '../projects/projectManagementNavigation';
import { sqlConnectionRequest } from './sqlWorksheetConnectionJourney';
import type { SqlWorksheetConnection } from './sqlWorksheet.types';

export function SqlWorksheetConnectionAction({
  scope,
  scopeKey,
  connections,
  label,
  ready,
}: Readonly<{
  scope: WorkspaceScope;
  scopeKey: string;
  connections: readonly SqlWorksheetConnection[];
  label: string;
  ready: boolean;
}>): JSX.Element | null {
  if (!ready) return null;
  if (connections.some((connection) => connection.type === 'postgres')) return null;
  return (
    <Button size="sm" variant="outline" asChild>
      <Link
        to={projectManagementLocation(scope, 'connections')}
        state={sqlConnectionRequest(scopeKey)}
      >
        <Plug aria-hidden="true" />
        {label.replace('{environment}', () => scope.environmentId)}
      </Link>
    </Button>
  );
}
