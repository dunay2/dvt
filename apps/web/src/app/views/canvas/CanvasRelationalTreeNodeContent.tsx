/** Present the visible identity and secondary information of a relational card. */
import type { resolveCanvasRelationalNodeCopy } from './canvasRelationalNodePresentation';
import type { CanvasRelationalTreePlacedNode } from './canvasRelationalTreeGeometry';
import styles from './CanvasRelationalTreeCard.module.css';

type RelationalNodeView = ReturnType<typeof resolveCanvasRelationalNodeCopy>;

function RelationalNodeTitle({
  title,
  sourceName,
}: Readonly<{ title: string; sourceName?: string }>): JSX.Element {
  const suffix =
    sourceName != null && title.startsWith(`${sourceName} `) ? title.slice(sourceName.length) : '';
  return (
    <span data-slot="canvas-relational-node-title" title={title} className={styles.title}>
      <span className={styles.titleLead}>{suffix ? sourceName : title}</span>
      {suffix ? <span className={styles.titleEnd}>{suffix}</span> : null}
    </span>
  );
}

export function RelationalNodeContent({
  view,
  editableJoin,
  pending,
  pendingLabel,
  detail,
  detailId,
  roleLabel,
  inputRole,
  sourceName,
}: Readonly<{
  view: RelationalNodeView;
  editableJoin: boolean;
  pending: boolean;
  pendingLabel: string;
  detail: string | undefined;
  detailId: string;
  roleLabel: string | null;
  inputRole: CanvasRelationalTreePlacedNode['role'];
  sourceName?: string;
}>): JSX.Element {
  const Icon = view.presentation.icon;
  return (
    <>
      <span className={styles.identity}>
        {editableJoin ? null : <Icon aria-hidden="true" className={styles.icon} />}
        <RelationalNodeTitle title={view.title} sourceName={sourceName} />
        <span aria-hidden="true" className={styles.branchMarker} data-role={inputRole} />
      </span>
      {pending ? (
        <span className={styles.pending}>{pendingLabel}</span>
      ) : detail == null ? null : (
        <span
          id={detailId}
          title={detail}
          data-slot={view.operation === 'read' ? 'canvas-relational-source-detail' : undefined}
          className={styles.detail}
        >
          {detail}
        </span>
      )}
      {roleLabel == null ? null : <span className="sr-only">{roleLabel}</span>}
    </>
  );
}
