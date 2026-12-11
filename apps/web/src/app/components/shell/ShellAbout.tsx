/** Owned concern: present compiled browser metadata and return focus to the direct About trigger. */
import { useRef, useState } from 'react';
import { Info } from 'lucide-react';
import AppBrandMark from '../AppBrandMark';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip';
import { cn } from '../ui/utils';
import { resolveCompiledApplicationMetadata } from './appBuildMetadata';
import type { ShellTopBarCopy } from './copy';
import styles from './ShellAbout.module.css';
import railStyles from '../LeftNavigation.module.css';

export function ShellAbout({ copy }: Readonly<{ copy: ShellTopBarCopy }>) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const metadata = resolveCompiledApplicationMetadata();
  const timestamp = metadata.buildDate ?? metadata.devStartedAt;
  const timestampLabel =
    metadata.devStartedAt != null && metadata.buildDate == null
      ? copy.aboutDevStartedAtLabel
      : copy.aboutBuildDateLabel;
  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            ref={trigger}
            type="button"
            data-slot="shell-about-command"
            aria-label={copy.aboutCommand}
            className={cn(railStyles.link, railStyles.linkInteractive)}
            onClick={() => setOpen(true)}
          >
            <Info aria-hidden="true" className={railStyles.icon} />
          </button>
        </TooltipTrigger>
        <TooltipContent side="right">{copy.aboutCommand}</TooltipContent>
      </Tooltip>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          data-slot="shell-about-dialog"
          className={styles.aboutDialog}
          closeLabel={copy.aboutClose}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.focus();
          }}
        >
          <DialogHeader className={styles.aboutHeader}>
            <AppBrandMark className={styles.aboutMark} />
            <DialogTitle className={styles.aboutTitle}>{copy.aboutTitle}</DialogTitle>
            <DialogDescription className={styles.aboutDescription}>
              {copy.aboutDescription}
            </DialogDescription>
          </DialogHeader>
          <dl className={styles.aboutMetadata}>
            <div className={styles.aboutMetadataRow}>
              <dt className={styles.aboutLabel}>{copy.aboutVersionLabel}</dt>
              <dd className={styles.aboutValue}>{metadata.version}</dd>
            </div>
            <div className={styles.aboutMetadataRow}>
              <dt className={styles.aboutLabel}>{timestampLabel}</dt>
              <dd className={styles.aboutValue}>
                {timestamp == null ? (
                  copy.aboutBuildDateUnavailable
                ) : (
                  <time dateTime={timestamp}>
                    {timestamp.replace('T', ' ').replace(/Z$/u, ' UTC')}
                  </time>
                )}
              </dd>
            </div>
          </dl>
        </DialogContent>
      </Dialog>
    </>
  );
}
