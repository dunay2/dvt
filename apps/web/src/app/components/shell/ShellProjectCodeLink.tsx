/**
 * Owned concern: open project Code from the shell rail without disrupting native link activation.
 * @decision Keep Code navigation on the existing Canvas route and contribution.
 * @version 1.1.0
 */
import type { MouseEvent } from 'react';
import { GitFork } from 'lucide-react';
import { NavLink } from 'react-router';
import { canvasCodeRouteEntryState } from '../../views/canvas/CanvasCodeRouteEntry';
import { useCanvasWorkspaceMenuContributionStore } from '../../views/canvas/canvasWorkspaceMenuContributionStore';
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip';
import { cn } from '../ui/utils';
import navigationStyles from '../LeftNavigation.module.css';

export function isDirectShellLinkActivation(event: MouseEvent<HTMLAnchorElement>): boolean {
  const hasModifier = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
  const isPrimary = !event.defaultPrevented && event.button === 0;
  return isPrimary && !hasModifier;
}

export function ShellProjectCodeLink({
  to,
  label,
  onCanvasRoute,
  foreground,
  onActivate,
}: Readonly<{
  to: string;
  label: string;
  onCanvasRoute: boolean;
  foreground: boolean;
  onActivate: () => void;
}>): JSX.Element {
  const tabActive = useCanvasWorkspaceMenuContributionStore(
    (state) => state.contribution?.codeTab?.active === true
  );
  const open = useCanvasWorkspaceMenuContributionStore((state) =>
    state.contribution?.canOpenProjectCode === true
      ? state.contribution.onOpenProjectCode
      : undefined
  );
  const presentation = projectCodeLinkPresentation({ onCanvasRoute, foreground, tabActive, open });

  function handleCodeLink(event: MouseEvent<HTMLAnchorElement>): void {
    if (!onCanvasRoute || !isDirectShellLinkActivation(event)) return;
    event.preventDefault();
    if (open == null) return;
    onActivate();
    open();
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <NavLink
          to={to}
          state={canvasCodeRouteEntryState}
          id="shell-project-code-command"
          data-slot="shell-project-code-command"
          {...presentation}
          aria-label={label}
          aria-current={false}
          className={cn(navigationStyles.link, navigationStyles.linkInteractive)}
          onClick={handleCodeLink}
        >
          <GitFork aria-hidden="true" className={navigationStyles.icon} />
          <span className={navigationStyles.caption}>{label}</span>
        </NavLink>
      </TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

function projectCodeLinkPresentation({
  onCanvasRoute,
  foreground,
  tabActive,
  open,
}: {
  onCanvasRoute: boolean;
  foreground: boolean;
  tabActive: boolean;
  open: (() => void) | undefined;
}) {
  const active = onCanvasRoute && tabActive;
  const disabled = onCanvasRoute && open == null;
  return {
    'data-active': foreground && active,
    'aria-expanded': active,
    'aria-controls': active ? 'canvas-code-workspace-surface' : undefined,
    'aria-disabled': disabled || undefined,
  };
}
