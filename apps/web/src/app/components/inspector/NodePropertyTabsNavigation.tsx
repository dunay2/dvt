/** Render the shared inspector section navigation, including the overflow menu. */
import { resolveString } from '../../plugins/contracts/PluginManifest';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { Badge } from '../ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import { TabsList, TabsTrigger } from '../ui/tabs';
import { cn } from '../ui/utils';
import { inspectorVisualClasses } from './inspectorVisualTokens';
import type { NodePropertiesTabsProps } from './NodePropertiesTabs';
import type { NodePropertySection } from './nodePropertiesContracts';

const PRIMARY_NODE_WORKBENCH_SECTION_IDS = new Set<NodePropertySection['id']>([
  'general',
  'columns',
  'inputs-outputs',
  'tests',
  'code',
]);

function isPrimarySection(section: NodePropertySection): boolean {
  return PRIMARY_NODE_WORKBENCH_SECTION_IDS.has(section.id);
}

function resolvePrimarySections({
  sections,
  primarySectionIds,
}: Readonly<{
  sections: readonly NodePropertySection[];
  primarySectionIds?: readonly NodePropertySection['id'][];
}>): readonly NodePropertySection[] {
  if (primarySectionIds == null) {
    return sections.filter(isPrimarySection);
  }

  const sectionById = new Map(sections.map((section) => [section.id, section]));
  return primarySectionIds.flatMap((sectionId): readonly NodePropertySection[] => {
    const section = sectionById.get(sectionId);
    return section == null ? [] : [section];
  });
}

function renderTabBadge(section: NodePropertySection): JSX.Element | null {
  return section.tableRows.length > 0 ? (
    <Badge variant="secondary" className={inspectorVisualClasses.contextPanelTabBadge}>
      {section.tableRows.length}
    </Badge>
  ) : null;
}

export function resolveNodePropertySlots(slotPrefix: string | undefined) {
  return slotPrefix == null
    ? {
        root: 'node-inspector-core-tabs',
        list: 'node-inspector-core-tabs-list',
        tabPrefix: 'node-inspector-tab',
        moreTrigger: 'node-inspector-more-trigger',
        moreItemPrefix: 'node-inspector-more-item',
        sectionPrefix: 'node-inspector',
        code: 'node-inspector-code',
      }
    : {
        root: `${slotPrefix}-tabs`,
        list: `${slotPrefix}-tabs-list`,
        tabPrefix: `${slotPrefix}-tab`,
        moreTrigger: `${slotPrefix}-more-trigger`,
        moreItemPrefix: `${slotPrefix}-more-item`,
        sectionPrefix: slotPrefix,
        code: `${slotPrefix}-code`,
      };
}

type NavigationProps = Pick<
  NodePropertiesTabsProps,
  'model' | 'panels' | 'primarySectionIds' | 'activeTab' | 'moreLabel' | 'onActiveTabChange'
> &
  Readonly<{
    slots: ReturnType<typeof resolveNodePropertySlots>;
    detailColumnName: string | null;
    surface: 'inspector' | 'workbench';
  }>;

type MenuProps = Pick<
  NavigationProps,
  'moreLabel' | 'slots' | 'surface' | 'activeTab' | 'onActiveTabChange'
> &
  Readonly<{
    overflowItems: readonly { id: string; label: string; count: number }[];
  }>;

function SectionMenu({
  slots,
  surface,
  activeTab,
  moreLabel,
  overflowItems,
  onActiveTabChange,
}: MenuProps): JSX.Element {
  const activeOverflowItem = overflowItems.find((item) => item.id === activeTab);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          data-slot={slots.moreTrigger}
          className={cn(
            inspectorVisualClasses.contextPanelFlatTabTrigger,
            'shrink-0',
            surface === 'workbench' &&
              'h-auto min-h-8 max-w-[38%] whitespace-normal [overflow-wrap:anywhere]',
            activeOverflowItem != null && 'border-(--focus-ring) text-slate-50'
          )}
        >
          {activeOverflowItem == null ? moreLabel : `${moreLabel}: ${activeOverflowItem.label}`}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="border-slate-700 bg-slate-950 text-slate-50">
        {overflowItems.map((item) => (
          <DropdownMenuItem
            key={item.id}
            data-slot={`${slots.moreItemPrefix}-${item.id}`}
            onSelect={() => onActiveTabChange(item.id)}
          >
            <span className="min-w-0 flex-1 truncate">{item.label}</span>
            {item.count > 0 ? (
              <Badge variant="secondary" className={inspectorVisualClasses.contextPanelTabBadge}>
                {item.count}
              </Badge>
            ) : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function NodePropertyTabsNavigation({
  slots,
  detailColumnName,
  surface,
  model,
  panels,
  primarySectionIds,
  activeTab,
  moreLabel,
  onActiveTabChange,
}: NavigationProps): JSX.Element {
  const applicationLanguage = useApplicationLanguageStore((state) => state.language);
  const primarySections = resolvePrimarySections({
    sections: model.sections,
    primarySectionIds,
  });
  const primarySectionIdsSet = new Set(primarySections.map((section) => section.id));
  const overflowSections = model.sections.filter(
    (section) => !primarySectionIdsSet.has(section.id)
  );
  const overflowItems = [
    ...overflowSections.map((section) => ({
      id: section.id,
      label: section.label,
      count: section.tableRows.length,
    })),
    ...panels.map((panel) => ({
      id: panel.id,
      label: resolveString(panel.label, applicationLanguage),
      count: 0,
    })),
  ];
  return (
    <div
      data-slot={slots.list}
      hidden={detailColumnName != null}
      className={cn(
        inspectorVisualClasses.contextPanelFlatTabsList,
        detailColumnName != null && 'hidden',
        surface === 'workbench' && 'shrink-0 flex-nowrap items-start gap-x-2'
      )}
    >
      <TabsList
        data-slot={`${slots.list}-tablist`}
        className={cn(
          'flex h-auto shrink-0 justify-start gap-x-3 rounded-none bg-transparent p-0',
          surface === 'workbench'
            ? inspectorVisualClasses.contextPanelWorkbenchTabList
            : 'w-full flex-wrap'
        )}
      >
        {primarySections.map((section) => (
          <TabsTrigger
            key={section.id}
            value={section.id}
            data-slot={`${slots.tabPrefix}-${section.id}`}
            className={cn(
              inspectorVisualClasses.contextPanelFlatTabTrigger,
              surface === 'workbench' &&
                'h-auto min-h-8 max-w-full gap-0.5 whitespace-normal text-left'
            )}
          >
            {section.label}
            {renderTabBadge(section)}
          </TabsTrigger>
        ))}
      </TabsList>
      {overflowItems.length > 0 ? (
        <SectionMenu
          slots={slots}
          surface={surface}
          moreLabel={moreLabel}
          activeTab={activeTab}
          overflowItems={overflowItems}
          onActiveTabChange={onActiveTabChange}
        />
      ) : null}
    </div>
  );
}
