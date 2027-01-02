/**
 * Owned concern: project trusted Chromium net-log into credential-free correlation evidence.
 * Why: a finite rejection branch diagnoses refusal without exposing private capture text.
 * Corner: child braces cannot close parents; root-only EOF remains terminated, never complete.
 */
import { ChromiumProjectionError, readChromiumCapture } from './chromiumCaptureSyntax';

export {
  captureSyntaxReasons,
  ChromiumProjectionError,
  type CaptureSyntaxReason,
} from './chromiumCaptureSyntax';

type NetworkEvent = Readonly<{
  kind: string;
  sourceId: number;
  dependencySourceId?: number;
  time?: string;
  phase?: number;
  netError?: number;
  statusCode?: number;
  method?: string;
  origin?: string;
  route?: string;
}>;

export { projectChromiumProcessLog } from './chromiumProcessLogProjection';

function asObject(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown> | null;
}

function record(value: unknown): Record<string, unknown> {
  return asObject(value) ?? {};
}

const publicPaths = new Set([
  '/session',
  '/capabilities',
  '/healthz',
  '/workspace/context',
  '/workspace/graph/draft',
]);
const routePrefixes = new Map([
  ['/workspace/files/', '/workspace/files/:path'],
  ['/workspace/dbt/', '/workspace/dbt/:operation'],
]);

function publicRoute(path: string): string {
  const compiledCss = /^\/assets\/(?:index|Canvas|RunsView)-[A-Za-z0-9_-]{8}\.css$/u.test(path);
  if (publicPaths.has(path) || compiledCss) return path;
  for (const [prefix, route] of routePrefixes) {
    if (path.startsWith(prefix)) return route;
  }
  return '/other';
}

function safeRoute(value: unknown): Readonly<{ origin: string; route: string }> | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
    )
      return null;
    return { origin: url.origin, route: publicRoute(url.pathname) };
  } catch {
    return null;
  }
}

function readResponseStatus(kind: string, headers: unknown): number | undefined {
  if (kind !== 'HTTP_TRANSACTION_READ_RESPONSE_HEADERS') return;
  if (!Array.isArray(headers)) return;
  if (typeof headers[0] !== 'string') return;
  const status = /^HTTP\/(?:1\.[01]|2|3) ([1-5]\d{2})(?: |$)/u.exec(headers[0]);
  return status ? Number(status[1]) : undefined;
}

function safeInteger(value: unknown): number | undefined {
  return Number.isSafeInteger(value) ? Number(value) : undefined;
}

function eventNames(kinds: Record<string, unknown>): ReadonlyMap<number, string> {
  const allowed =
    /^(CORS_|URL_REQUEST_|HTTP_TRANSACTION_|HTTP_STREAM_|CONNECT_JOB_|TRANSPORT_CONNECT_JOB_|SOCKET_|TCP_CONNECT|SSL_CONNECT)[A-Z0-9_]*$/u;
  const names = new Map<number, string>();
  for (const [kind, code] of Object.entries(kinds)) {
    const id = safeInteger(code);
    if (id !== undefined && allowed.test(kind)) names.set(id, kind);
  }
  return names;
}

function matchingString(value: unknown, pattern: RegExp): string | undefined {
  if (typeof value === 'string' && pattern.test(value)) return value;
  return undefined;
}

function eventDetails(event: Record<string, unknown>, kind: string): Partial<NetworkEvent> {
  const params = record(event.params);
  const dependency = safeInteger(record(params.source_dependency).id);
  const facts = {
    dependencySourceId: dependency !== undefined && dependency >= 0 ? dependency : undefined,
    phase: safeInteger(event.phase),
    netError: safeInteger(params.net_error),
    time: matchingString(event.time, /^\d+(?:\.\d+)?$/u),
    method: matchingString(params.method, /^(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)$/u),
    statusCode: readResponseStatus(kind, params.headers),
    ...safeRoute(params.url),
  };
  return Object.fromEntries(Object.entries(facts).filter(([, value]) => value !== undefined));
}

function projectEvent(entry: unknown, names: ReadonlyMap<number, string>): NetworkEvent | null {
  const event = record(entry);
  if (typeof event.type !== 'number') throw new ChromiumProjectionError('eventShape');
  const sourceId = safeInteger(record(event.source).id);
  if (sourceId === undefined) throw new ChromiumProjectionError('eventShape');
  const kind = names.get(event.type);
  if (kind === undefined) return null;
  return { ...eventDetails(event, kind), kind, sourceId };
}

type NetworkReport = Readonly<{
  schemaVersion: 1;
  events: readonly NetworkEvent[];
  timeTickOffset?: string;
}>;

function readConstants(value: unknown): Readonly<{
  names: ReadonlyMap<number, string>;
  offset: unknown;
}> {
  const constants = record(value);
  const kinds = asObject(constants.logEventTypes);
  if (kinds === null) throw new ChromiumProjectionError('logShape');
  return { names: eventNames(kinds), offset: constants.timeTickOffset };
}

function projectEvents(constants: unknown, entries: Iterable<unknown>): NetworkReport {
  const { names, offset } = readConstants(constants);
  const events: NetworkEvent[] = [];
  let hasEntry = false;
  for (const entry of entries) {
    hasEntry = true;
    const event = projectEvent(entry, names);
    if (event != null) events.push(event);
  }
  if (!hasEntry) throw new ChromiumProjectionError('logShape');
  const numericOffset = safeInteger(offset);
  const timeTickOffset = matchingString(
    numericOffset === undefined ? offset : String(numericOffset),
    /^-?\d+$/u
  );
  return {
    schemaVersion: 1,
    events,
    ...(timeTickOffset === undefined ? {} : { timeTickOffset }),
  };
}

export function projectChromiumNetworkLog(value: unknown): NetworkReport {
  const input = record(value);
  if (!Array.isArray(input.events)) throw new ChromiumProjectionError('logShape');
  return projectEvents(input.constants, input.events);
}

export function projectChromiumNetworkCapture(
  text: string
): NetworkReport & Readonly<{ captureState: 'complete' | 'terminated' }> {
  const { constants, entries, captureState } = readChromiumCapture(text);
  return { ...projectEvents(constants, entries), captureState };
}
