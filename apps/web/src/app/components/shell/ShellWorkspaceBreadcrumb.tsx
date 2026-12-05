/**
 * Owned concern: display the active workspace path in the persistent shell header.
 * @baseline GH-3765: identity is visible; operational properties remain in the rail.
 * @decision Present the existing scope selector beside the current organization and environment.
 * @consequence The header delegates workspace changes to the existing selection port.
 * @version 1.0.0
 */
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbSeparator } from '../ui/breadcrumb';
import type { ShellTopBarCopy } from './copy';
import styles from './ShellWorkspaceContext.module.css';
import { useShellProjectIdentity } from './useShellProjectIdentity';
import { ShellWorkspaceScopeSelector } from './ShellWorkspaceScopeSelector';

export function ShellWorkspaceBreadcrumb({ copy }: Readonly<{ copy: ShellTopBarCopy }>) {
  const { badge } = useShellProjectIdentity();

  return (
    <Breadcrumb
      data-slot="shell-workspace-breadcrumb"
      aria-label={copy.workspaceContext}
      className={styles.workspaceBreadcrumb}
    >
      <BreadcrumbList className={styles.workspacePath}>
        <BreadcrumbItem className={styles.workspaceSegment}>
          <span
            data-slot="shell-workspace-tenant-context"
            title={`${copy.tenantScope}: ${badge.tenantLabel}`}
            className={styles.workspaceSegmentLabel}
          >
            {badge.tenantLabel}
          </span>
        </BreadcrumbItem>
        <BreadcrumbSeparator className={styles.workspaceSeparator}>/</BreadcrumbSeparator>
        <BreadcrumbItem className={styles.workspaceSegment}>
          <ShellWorkspaceScopeSelector copy={copy} projectLabel={badge.projectLabel} />
        </BreadcrumbItem>
        <BreadcrumbSeparator className={styles.workspaceSeparator}>/</BreadcrumbSeparator>
        <BreadcrumbItem className={styles.workspaceSegment}>
          <span
            data-slot="shell-workspace-environment-context"
            title={`${copy.environmentScope}: ${badge.environmentLabel}`}
            aria-current="location"
            className={styles.workspaceSegmentLabel}
          >
            {badge.environmentLabel}
          </span>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
