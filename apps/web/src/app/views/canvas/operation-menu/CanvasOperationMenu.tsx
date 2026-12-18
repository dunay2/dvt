/** Owned concern: accessible, compact discovery of already-admitted operation actions. */
import { ArrowDownUp, FunctionSquare, Grid2x2, Grid2x2Plus } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { Button } from '../../../components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '../../../components/ui/tooltip';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '../../../components/ui/command';
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
} from '../../../components/ui/popover';
import { useCanvasRelationalOperationMenu } from './CanvasRelationalOperationMenuContext';
import { matchesCanvasCatalogQuery } from '../canvasCatalogSearch';
import {
  canvasRelationalOperationPresentation,
  resolveCanvasRelationalOperationPresentation,
} from '../canvasRelationalOperationPresentation';
import { writeCanvasRelationalOperationDrag } from '../canvasRelationalTreeDrag';
import {
  CanvasRelationalJoinIcon,
  type CanvasRelationalSetRegion,
} from '../CanvasRelationalJoinIcon';
import { operationDescription, type CanvasOperationMenuCopy } from './canvasOperationMenuCopy';
import type { CanvasMenuOperation, CanvasOperationMenuItem } from './canvasOperationMenuModel';
import styles from '../CanvasRelationalTreeWorkbench.module.css';

const groups = [
  { id: 'combine', icon: CanvasRelationalJoinIcon },
  { id: 'transform', icon: FunctionSquare },
  { id: 'order', icon: ArrowDownUp },
] as const;

const setRegions: Partial<Record<CanvasMenuOperation, CanvasRelationalSetRegion>> = {
  inner_join: 'intersection',
  left_join: 'left',
  right_join: 'right',
  full_outer_join: 'union',
  left_semi_join: 'left-semi',
  right_semi_join: 'right-semi',
  left_anti_join: 'left-only',
  right_anti_join: 'right-only',
  union_all: 'union',
  union_distinct: 'union',
  intersect_all: 'intersection',
  intersect_distinct: 'intersection',
  except_all: 'left-only',
  except_distinct: 'left-only',
};

type MenuProps = Readonly<{
  items: readonly CanvasOperationMenuItem[];
  copy: CanvasOperationMenuCopy;
  onStage: (operation: CanvasMenuOperation) => void;
}>;

export function CanvasOperationMenu({ items, copy, onStage }: MenuProps): JSX.Element {
  const [localOpen, setLocalOpen] = useState(false);
  const scopedMenu = useCanvasRelationalOperationMenu();
  const open = scopedMenu?.open ?? localOpen;
  const setOpen = scopedMenu?.setOpen ?? setLocalOpen;
  const request = scopedMenu?.request;
  const virtualAnchor = useMemo(
    () =>
      request == null
        ? undefined
        : {
            current: {
              getBoundingClientRect: () =>
                new DOMRect(request.screenPosition.x, request.screenPosition.y, 0, 0),
              contextElement: request.opener,
            },
          },
    [request]
  );
  const close = () => setOpen(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      {virtualAnchor == null ? null : <PopoverAnchor virtualRef={virtualAnchor} />}
      <OperationTrigger label={copy.add} onOpen={() => setOpen(true)} />
      <PopoverContent
        data-canvas-operation-palette=""
        align="start"
        collisionPadding={8}
        aria-label={copy.add}
        onCloseAutoFocus={(event) => {
          if (request?.opener.isConnected) {
            event.preventDefault();
            request.opener.focus();
          }
        }}
        className={styles.operationPalette}
      >
        <OperationChoices items={items} copy={copy} onStage={onStage} close={close} />
      </PopoverContent>
    </Popover>
  );
}

function OperationTrigger({ label, onOpen }: Readonly<{ label: string; onOpen: () => void }>) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="icon"
            data-slot="canvas-operation-menu-trigger"
            aria-label={label}
            onKeyDown={(event) => {
              if (!['Enter', ' ', 'ArrowDown'].includes(event.key) || event.repeat) return;
              event.preventDefault();
              onOpen();
            }}
            className={styles.operationTrigger}
          >
            <Grid2x2Plus aria-hidden="true" />
          </Button>
        </PopoverTrigger>
      </TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

function OperationChoices({ items, copy, onStage, close }: MenuProps & { close: () => void }) {
  const [selectedId, select] = useState('');
  const reason = items.find((item) => item.id === selectedId)?.reason;
  return (
    <Command
      label={copy.add}
      loop
      value={selectedId}
      onValueChange={select}
      filter={(value, query, keywords) =>
        matchesCanvasCatalogQuery([value, ...(keywords ?? [])].join(' '), query) ? 1 : 0
      }
    >
      <CommandInput aria-label={copy.search} placeholder={copy.search} />
      <CommandList className={styles.operationList}>
        <CommandEmpty>{copy.empty}</CommandEmpty>
        {groups.map(({ id, icon: Icon }) => {
          const choices = items.filter((item) => item.group === id);
          if (choices.length === 0) return null;
          return (
            <CommandGroup
              key={id}
              value={id}
              className={styles.operationGroup}
              heading={
                <>
                  <Icon aria-hidden="true" />
                  <span>{copy[id]}</span>
                  {id === 'combine' ? <small>{copy.combineInputs}</small> : null}
                </>
              }
            >
              {choices.map((item) => (
                <OperationTile
                  key={item.id}
                  item={item}
                  groupLabel={copy[id]}
                  description={operationDescription(copy, item.id)}
                  close={close}
                  onStage={onStage}
                />
              ))}
            </CommandGroup>
          );
        })}
      </CommandList>
      <p className={styles.operationReason} role="status">
        {reason}
      </p>
    </Command>
  );
}

function OperationTile({
  item,
  groupLabel,
  description,
  close,
  onStage,
}: Readonly<{
  item: CanvasOperationMenuItem;
  groupLabel: string;
  description?: string;
  close: () => void;
  onStage: MenuProps['onStage'];
}>) {
  const reasonId = useId();
  const { id, label, reason, draggable } = item;
  return (
    <CommandItem
      value={id}
      keywords={[label, groupLabel, description ?? '']}
      disabled={!draggable}
      aria-label={label}
      aria-description={description}
      aria-describedby={reason == null ? undefined : reasonId}
      title={reason ?? undefined}
      data-operation={id}
      data-slot={`dvt-select-operation-${id.replaceAll('_', '-')}`}
      data-operator-tool={Object.hasOwn(canvasRelationalOperationPresentation, id) ? undefined : id}
      draggable={draggable}
      onDragStart={(event) => {
        if (draggable) writeCanvasRelationalOperationDrag(event.dataTransfer, id);
        else event.preventDefault();
      }}
      onDragEnd={close}
      onSelect={() => {
        if (!draggable) return;
        close();
        onStage(id);
      }}
      className={styles.operationTile}
    >
      <OperationGlyph id={id} />
      <span>{label}</span>
      {description == null ? null : (
        <small className={styles.operationDescription}>{description}</small>
      )}
      {reason == null ? null : (
        <span id={reasonId} hidden={draggable} className={styles.operationDescription}>
          {reason}
        </span>
      )}
    </CommandItem>
  );
}

function OperationGlyph({ id }: Readonly<{ id: CanvasMenuOperation }>) {
  const region = setRegions[id];
  if (region != null)
    return <CanvasRelationalJoinIcon region={region} className={styles.operationGlyph} />;
  const Icon =
    id === 'cross_join' ? Grid2x2 : resolveCanvasRelationalOperationPresentation(id).icon;
  return <Icon aria-hidden="true" className={styles.operationGlyph} />;
}
