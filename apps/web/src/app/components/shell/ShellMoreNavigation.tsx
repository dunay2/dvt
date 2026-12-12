/** Keep secondary links discoverable without reconstructing the session's permissions. */
import { Ellipsis } from 'lucide-react';
import { useState } from 'react';
import { NavLink, matchPath, useLocation } from 'react-router';
import type { ShellNavigationItem } from '../../shell/shellNavigationModel';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { cn } from '../ui/utils';
import { isDirectShellLinkActivation } from './ShellProjectCodeLink';
import styles from '../LeftNavigation.module.css';

export function ShellMoreNavigation({
  items,
  label,
  foreground,
  onActivate,
}: Readonly<{
  items: readonly ShellNavigationItem[];
  label: string;
  foreground: boolean;
  onActivate: () => void;
}>) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  const active =
    foreground && items.some((item) => matchPath({ path: item.to, end: false }, pathname));
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(styles.link, styles.linkInteractive)}
          aria-label={label}
          title={label}
          data-slot="shell-more-navigation"
          data-active={active}
        >
          <Ellipsis className={styles.icon} aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="right"
        align="start"
        data-slot="shell-more-destinations"
        className={styles.more}
        aria-label={label}
      >
        {items.map(({ to, label: name, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            data-slot="left-navigation-link"
            aria-label={name}
            className={cn(styles.link, styles.linkInteractive)}
            onClick={(event) => {
              if (!isDirectShellLinkActivation(event)) return;
              setOpen(false);
              onActivate();
            }}
          >
            <Icon aria-hidden="true" size={17} />
            <span data-slot="left-navigation-caption" className={styles.caption}>
              {name}
            </span>
          </NavLink>
        ))}
      </PopoverContent>
    </Popover>
  );
}
