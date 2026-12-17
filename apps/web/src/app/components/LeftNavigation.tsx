/** Owned concern: present direct shell destinations and compose the active contextual rail. */
import { Link, NavLink } from 'react-router';
import type { ShellNavigationItem, ShellNavigationModel } from '../shell/shellNavigationModel';
import { ShellAbout } from './shell/ShellAbout';
import { isDirectShellLinkActivation, ShellProjectCodeLink } from './shell/ShellProjectCodeLink';
import { ShellModelViewNavigation } from './shell/ShellModelViewNavigation';
import type { ShellTopBarCopy } from './shell/copy';
import { ShellMoreNavigation } from './shell/ShellMoreNavigation';
import type { ShellOperationalView } from './shell/types';
import { useShellCanvasNavigation } from './shell/useShellCanvasNavigation';
import styles from './LeftNavigation.module.css';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './ui/tooltip';
import { cn } from './ui/utils';

function canvasLinkAttributes(canvas: ReturnType<typeof useShellCanvasNavigation>) {
  return {
    id: 'shell-canvas-navigation',
    'aria-current': canvas.canActivateCanvas ? ('page' as const) : undefined,
    'aria-expanded': canvas.canvasExpanded,
    'data-active': canvas.canvasActive,
  };
}

export function LeftNavigationRail({
  navigationModel,
  copy,
  operationalView,
  onOperationalViewChange,
}: Readonly<{
  navigationModel: ShellNavigationModel;
  copy: ShellTopBarCopy;
  operationalView?: ShellOperationalView | null;
  onOperationalViewChange?: (view: ShellOperationalView | null) => void;
}>) {
  const canvas = useShellCanvasNavigation(operationalView);
  const items = [...navigationModel.primaryItems, ...navigationModel.footerItems];
  const canvasItem = items.find((item) => item.to === '/canvas');
  const direct = items.filter((item) =>
    ['/sql', '/runs', '/entities', '/local-data'].includes(item.to)
  );
  const projectsItem = items.find((item) => item.to === '/projects');
  const costItem = items.find((item) => item.to === '/cost');
  const routeActiveOverride = operationalView == null ? undefined : false;
  const renderDestination = (item: ShellNavigationItem): JSX.Element => {
    const Icon = item.icon;
    const isCanvas = item === canvasItem;
    // Canvas shares its URL with Model and Code. Route matching alone would highlight it in transit.
    const Destination = isCanvas ? Link : NavLink;
    return (
      <Tooltip key={item.to}>
        <TooltipTrigger asChild>
          <Destination
            to={item.to}
            aria-label={item.label}
            {...(isCanvas ? canvasLinkAttributes(canvas) : { 'data-active': routeActiveOverride })}
            className={cn(styles.link, styles.linkInteractive)}
            data-slot="left-navigation-link"
            onClick={(event) => {
              if (!isDirectShellLinkActivation(event)) return;
              onOperationalViewChange?.(null);
              if (!isCanvas || !canvas.canActivateCanvas) return;
              event.preventDefault();
              canvas.activateCanvas();
            }}
          >
            <Icon aria-hidden="true" className={styles.icon} />
            <span data-slot="left-navigation-caption" className={styles.caption}>
              {item.label}
            </span>
          </Destination>
        </TooltipTrigger>
        <TooltipContent side="right">{item.label}</TooltipContent>
      </Tooltip>
    );
  };
  return (
    <div data-slot="left-navigation-rail" className={styles.rail}>
      <TooltipProvider delayDuration={300}>
        <div className={styles.scroll}>
          <nav
            data-slot="left-navigation-nav"
            data-workbench-navigation=""
            className={styles.nav}
            aria-label={copy.globalNavigation}
          >
            {canvasItem == null ? null : renderDestination(canvasItem)}
            {canvasItem == null ? null : (
              <ShellModelViewNavigation
                tab={canvas.modelTab}
                browser={canvas.modelBrowser}
                available={canvas.onCanvasRoute}
                entryPath={canvasItem.to}
                foreground={canvas.workbenchForeground}
                routeActiveOverride={routeActiveOverride}
                onActivate={() => onOperationalViewChange?.(null)}
                copy={copy}
              />
            )}
            <div className={cn(styles.nav, styles.destinations)}>
              {direct.map(renderDestination)}
              <ShellMoreNavigation
                items={items.filter(
                  (item) => ![canvasItem, costItem, projectsItem, ...direct].includes(item)
                )}
                label={copy.moreNavigation}
                foreground={operationalView == null}
                onActivate={() => onOperationalViewChange?.(null)}
              />
            </div>
          </nav>
        </div>
        <div className={styles.footer}>
          {costItem == null ? null : renderDestination(costItem)}
          {canvasItem == null ? null : (
            <ShellProjectCodeLink
              to={canvasItem.to}
              label={copy.projectCode}
              onCanvasRoute={canvas.onCanvasRoute}
              foreground={operationalView == null}
              onActivate={() => onOperationalViewChange?.(null)}
            />
          )}
          {projectsItem == null ? null : renderDestination(projectsItem)}
          <ShellAbout copy={copy} />
        </div>
      </TooltipProvider>
    </div>
  );
}

export default LeftNavigationRail;
