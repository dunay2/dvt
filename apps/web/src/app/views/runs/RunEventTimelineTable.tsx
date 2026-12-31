/**
 * Owned concern: render run event chronology as a dense table while shared
 * event presentation models own severity, headline, detail, and step semantics.
 */
import { flexRender, getCoreRowModel, useReactTable, type ColumnDef } from '@tanstack/react-table';
import { useMemo } from 'react';

import { Badge } from '../../components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table';
import { cn } from '../../components/ui/utils';
import {
  getRouteWorkbenchStatusToneClassName,
  routeWorkbenchDenseTableClasses,
} from '../../components/workbench/routeWorkbenchTableTokens';
import type { RunEvent } from '../../types/engine';
import { buildRunEventTableRows, type RunEventTableRow } from './runEventTableModel';
import { DbtStepEvidenceDialog } from './DbtStepEvidenceDialog';
import { useRunStatesCopy } from './runStatesCopy';

type RunEventTimelineTableProps = {
  events: RunEvent[];
};

function levelTone(level: string): string {
  if (level === 'ERROR') {
    return getRouteWorkbenchStatusToneClassName('danger');
  }
  if (level === 'WARN') {
    return getRouteWorkbenchStatusToneClassName('warning');
  }
  if (level === 'SUCCESS') {
    return getRouteWorkbenchStatusToneClassName('success');
  }
  return getRouteWorkbenchStatusToneClassName('info');
}

export function RunEventTimelineTable({ events }: RunEventTimelineTableProps) {
  const { copy, language } = useRunStatesCopy();
  const rows = useMemo(() => buildRunEventTableRows(events, language), [events, language]);
  const columns = useMemo<ColumnDef<RunEventTableRow>[]>(
    () => [
      {
        accessorKey: 'runSeq',
        header: '#',
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.runSeq}</span>,
      },
      {
        accessorKey: 'level',
        header: copy.eventTableHeaders.level,
        cell: ({ row }) => (
          <Badge className={levelTone(row.original.level)}>
            {copy.eventLevelLabels[row.original.level]}
          </Badge>
        ),
      },
      {
        accessorKey: 'emittedAt',
        header: copy.eventTableHeaders.emitted,
        cell: ({ row }) => row.original.emittedAtLabel,
      },
      {
        accessorKey: 'headline',
        header: copy.eventTableHeaders.event,
        cell: ({ row }) => (
          <div className="min-w-[16rem]">
            <div>{row.original.headline}</div>
            {row.original.detail ? (
              <div className={cn('mt-1 text-xs', routeWorkbenchDenseTableClasses.mutedText)}>
                {row.original.detail}
              </div>
            ) : null}
            {row.original.diagnostic && (
              <DbtStepEvidenceDialog {...row.original.diagnostic} language={language} />
            )}
          </div>
        ),
      },
      {
        accessorKey: 'stepId',
        header: copy.eventTableHeaders.step,
        cell: ({ row }) =>
          row.original.stepId ? (
            <span className="font-mono text-xs">{row.original.stepId}</span>
          ) : (
            <span className={routeWorkbenchDenseTableClasses.subtleText}>-</span>
          ),
      },
      {
        accessorKey: 'eventType',
        header: copy.eventTableHeaders.type,
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.eventType}</span>,
      },
    ],
    [copy, language]
  );
  const table = useReactTable({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.eventId,
  });

  return (
    <div data-slot="run-event-timeline-table">
      <Table className="min-w-[760px]">
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id}>
              {headerGroup.headers.map((header) => (
                <TableHead key={header.id}>
                  {flexRender(header.column.columnDef.header, header.getContext())}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => (
            <TableRow key={row.id}>
              {row.getVisibleCells().map((cell) => (
                <TableCell key={cell.id}>
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
