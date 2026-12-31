/** Report explicit dependency resolution alongside the project being prepared. */
import { LoaderCircle, Package } from 'lucide-react';

import type { JSX } from 'react';
import { Button } from '../ui/button';
import type { DbtProjectImportCopy } from './dbtProjectImportCopy';
import type { DbtProjectImportPresentationModel } from './dbtProjectImportPresentationModel';

export function DbtPackageInstallation({
  model,
  copy,
  onInstall,
}: Readonly<{
  model: DbtProjectImportPresentationModel;
  copy: DbtProjectImportCopy;
  onInstall: () => void;
}>): JSX.Element {
  const receipt = model.installation;
  const pending = model.phase === 'installing';
  return (
    <section className="mt-4 flex flex-wrap items-center gap-3">
      <Button
        type="button"
        size="sm"
        variant="outline"
        data-slot="dbt-project-packages-command"
        disabled={!model.canInstall}
        onClick={onInstall}
      >
        {pending ? <LoaderCircle className="animate-spin" aria-hidden /> : <Package aria-hidden />}
        {pending ? copy.statusByPhase.installing : copy.install}
      </Button>
      <div role="status" className="min-w-0 flex-1 text-xs text-(--text-muted)">
        {receipt ? (
          <div data-slot="dbt-installed-packages" className="grid gap-1">
            <strong className="break-words">
              {copy[receipt.disposition]} ·{' '}
              {receipt.packages.map((pkg) => pkg.name + ' ' + pkg.version).join(', ')}
            </strong>
            <code className="break-all">package-lock.yml · SHA-256 {receipt.lockSha256}</code>
          </div>
        ) : (
          copy.installHelp
        )}
      </div>
    </section>
  );
}
