/** Preserve only explicit, unconfirmed destination fields for this browser tab. */
import { DVT_TRANSFORM_MATERIALIZATIONS, DvtTransformResultTargetV1Schema } from '@dvt/contracts';
import { z } from 'zod';
import type { WorkspaceScope } from '../../ports/sessionContext';

const destinationSchema = z
  .object({
    materialized: z.enum(DVT_TRANSFORM_MATERIALIZATIONS),
    resultTarget: DvtTransformResultTargetV1Schema.extend({
      schema: z.string(),
      relation: z.string(),
    }).nullable(),
  })
  .strict();
const entries = z.array(z.tuple([z.string(), destinationSchema]));
export type Destination = z.infer<typeof destinationSchema>;

export function destinationJournalKey(
  user: string | null,
  scope: Pick<WorkspaceScope, 'tenantId' | 'projectId' | 'environmentId'> | undefined,
  canvas: string | null | undefined
) {
  if (!scope) return null;
  if (!user || !canvas) return null;
  return JSON.stringify([
    'raven.destination.v1',
    user,
    scope.tenantId,
    scope.projectId,
    scope.environmentId,
    canvas,
  ]);
}

function destinationIdentity(value?: Destination) {
  if (!value) return null;
  const { materialized, resultTarget } = value;
  if (!resultTarget) return materialized;
  const { connectionRef, schema, relation } = resultTarget;
  return JSON.stringify([materialized, connectionRef.connectionId, schema, relation]);
}

export function sameDestination(a?: Destination, b?: Destination) {
  return destinationIdentity(a) === destinationIdentity(b);
}

function readJournal(key: string | null) {
  if (!key) return new Map<string, Destination>();
  try {
    return new Map(entries.parse(JSON.parse(sessionStorage.getItem(key) ?? '[]')));
  } catch {
    return new Map<string, Destination>();
  }
}

export class DestinationJournal {
  private values: Map<string, Destination>;
  private readonly listeners = new Set<() => void>();
  constructor(private readonly key: string | null) {
    this.values = readJournal(key);
  }
  readonly snapshot = (): ReadonlyMap<string, Destination> => this.values;
  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  write(id: string, value: Destination) {
    if (sameDestination(value, this.values.get(id))) return;
    this.publish(new Map(this.values).set(id, value));
  }
  confirm(id: string, value: Destination) {
    if (sameDestination(value, this.values.get(id))) this.discard(id);
  }
  discard(id: string) {
    if (!this.values.has(id)) return;
    const next = new Map(this.values);
    next.delete(id);
    this.publish(next);
  }
  private publish(next: Map<string, Destination>) {
    this.values = next;
    if (this.key) {
      try {
        if (next.size === 0) sessionStorage.removeItem(this.key);
        else sessionStorage.setItem(this.key, JSON.stringify([...next]));
      } catch {
        // The live journal still blocks execution when browser storage is unavailable.
      }
    }
    this.listeners.forEach((listener) => listener());
  }
}

export function readDestination(config: unknown): Destination | undefined {
  if (!config || typeof config !== 'object') return;
  return destinationSchema.safeParse({
    materialized: 'materialized' in config ? config.materialized : 'view',
    resultTarget: 'resultTarget' in config ? (config.resultTarget ?? null) : null,
  }).data;
}
