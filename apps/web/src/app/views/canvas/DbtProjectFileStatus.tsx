/** Render the central status and the optional dbt diagnostics banner in the shared Canvas. */
import type { CanvasViewCopy } from './canvasCopy.types';
import { DbtFileCommandBar } from './DbtFileCommandBar';
import type { DbtCommandBarModel } from './useDbtFileCommand';
import { cn } from '../../components/ui/utils';
import { CanvasErrorStateView, CanvasLoadingStateView } from './CanvasStateViews';
import type { DbtProjectFileNotice, DbtProjectFileState } from './dbtProjectFileSurfaceState';

function DbtProjectAuthorityNotice({
  notice,
}: Readonly<{ notice: DbtProjectFileNotice }>): JSX.Element {
  const { label, diagnostics, warning } = notice;
  return (
    <div
      data-slot="dbt-project-file-projection-notice"
      className={cn(
        'border-b px-3 py-1.5 text-xs',
        warning
          ? 'border-(--status-warning) bg-(--surface-elevated)'
          : 'border-(--border-default) bg-(--surface-panel)'
      )}
      aria-live="polite"
    >
      {diagnostics.length === 0 ? (
        label
      ) : (
        <details>
          <summary className="cursor-pointer font-semibold text-(--text-default)">{label}</summary>
          <ul className="mt-2 grid gap-1 text-(--text-muted)">
            {diagnostics.map((diagnostic, index) => (
              <li key={`${diagnostic.code}-${diagnostic.path ?? ''}-${index}`}>
                <span className="font-medium text-(--text-default)">{diagnostic.code}</span>
                {`: ${diagnostic.message}`}
                {diagnostic.path == null ? '' : ` (${diagnostic.path})`}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function renderCenter(center: DbtProjectFileState['center']): JSX.Element | undefined {
  if (!center) return undefined;
  const View = center.kind === 'loading' ? CanvasLoadingStateView : CanvasErrorStateView;
  return <View title={center.title} message={center.message} />;
}

export function renderDbtProjectFileStatus(
  { center, notice }: Pick<DbtProjectFileState, 'center' | 'notice'>,
  commands?: Readonly<{ bar: DbtCommandBarModel; copy: CanvasViewCopy }>
) {
  const message = notice ? <DbtProjectAuthorityNotice notice={notice} /> : undefined;
  return {
    centerSurface: renderCenter(center),
    readOnlyBanner: commands ? (
      <>
        <DbtFileCommandBar {...commands} />
        {message}
      </>
    ) : (
      message
    ),
  };
}
