/** Open the authoritative Canvas Model recorded by the confirmed proposal. */
import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import type { ValidWorksheetCanvasModelProposal } from '@dvt/contracts';
import { Button } from '../../components/ui/button';
import { worksheetCanvasModelMessages } from './worksheetCanvasModelMessages';
import styles from './SqlWorksheetConversion.module.css';

import { worksheetFlowHref } from '../canvas/worksheetFlowDestination';

export function WorksheetCanvasModelSaved({
  proposal,
  copy,
  onKeepSql,
}: Readonly<{
  proposal: ValidWorksheetCanvasModelProposal;
  copy: (typeof worksheetCanvasModelMessages)[keyof typeof worksheetCanvasModelMessages];
  onKeepSql: () => void;
}>) {
  const openButton = useRef<HTMLAnchorElement>(null);
  useEffect(() => openButton.current?.focus(), []);
  return (
    <section>
      <p role="status">
        {copy.created} · <strong>{proposal.name}</strong> · {proposal.draft.canvas.title} /{' '}
        {proposal.scope.environmentId}
      </p>
      <div className={styles.receiptActions}>
        <Button size="sm" asChild>
          <Link
            ref={openButton}
            to={worksheetFlowHref(proposal.scope, proposal.canvasId, proposal.modelId)}
            onClick={onKeepSql}
          >
            {copy.openModel}
          </Link>
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onKeepSql}>
          {copy.keepSql}
        </Button>
      </div>
    </section>
  );
}
