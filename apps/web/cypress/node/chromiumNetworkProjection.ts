/**
 * Owned concern: project trusted Chromium net-log into credential-free correlation evidence.
 * Why: a finite rejection branch diagnoses refusal without exposing private capture text.
 * Corner: child braces cannot close parents; root-only EOF remains terminated, never complete.
 */
import { findNodeAtLocation, getNodeValue, parseTree, type ParseError } from 'jsonc-parser';

import { assertCaptureSyntax, ChromiumProjectionError } from './chromiumCaptureSyntax';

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

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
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
    const exact = [
      '/session',
      '/capabilities',
      '/healthz',
      '/workspace/context',
      '/workspace/graph/draft',
    ];
    const compiledCss = /^\/assets\/(?:index|Canvas|RunsView)-[A-Za-z0-9_-]{8}\.css$/u.test(
      url.pathname
    );
    const route =
      exact.includes(url.pathname) || compiledCss
        ? url.pathname
        : url.pathname.startsWith('/workspace/files/')
          ? '/workspace/files/:path'
          : url.pathname.startsWith('/workspace/dbt/')
            ? '/workspace/dbt/:operation'
            : '/other';
    return { origin: url.origin, route };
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
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) return;
  return value;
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
  return {
    ...networkEventFacts(event, params),
    ...httpEventFacts(kind, params),
  };
}

function networkEventFacts(
  event: Record<string, unknown>,
  params: Record<string, unknown> | null
): Partial<NetworkEvent> {
  const dependency = safeInteger(record(params?.source_dependency)?.id);
  const phase = safeInteger(event.phase);
  const netError = safeInteger(params?.net_error);
  const time = matchingString(event.time, /^\d+(?:\.\d+)?$/u);
  return {
    ...sourceDependency(dependency),
    ...(phase === undefined ? {} : { phase }),
    ...(netError === undefined ? {} : { netError }),
    ...(time === undefined ? {} : { time }),
  };
}

function sourceDependency(id: number | undefined): Partial<NetworkEvent> {
  if (id === undefined || id < 0) return {};
  return { dependencySourceId: id };
}

function httpEventFacts(
  kind: string,
  params: Record<string, unknown> | null
): Partial<NetworkEvent> {
  const method = matchingString(params?.method, /^(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)$/u);
  const statusCode = readResponseStatus(kind, params?.headers);
  return {
    ...(method === undefined ? {} : { method }),
    ...(statusCode === undefined ? {} : { statusCode }),
    ...safeRoute(params?.url),
  };
}

function projectEvent(entry: unknown, names: ReadonlyMap<number, string>): NetworkEvent | null {
  const event = record(entry);
  if (event === null || typeof event.type !== 'number')
    throw new ChromiumProjectionError('eventShape');
  const sourceId = safeInteger(record(event.source)?.id);
  if (sourceId === undefined) throw new ChromiumProjectionError('eventShape');
  const kind = names.get(event.type);
  if (kind === undefined) return null;
  return { ...eventDetails(event, kind), kind, sourceId };
}

function readLogShape(value: unknown): Readonly<{
  entries: readonly unknown[];
  kinds: Record<string, unknown>;
  offset: unknown;
}> {
  const input = record(value);
  const constants = record(input?.constants);
  const kinds = record(constants?.logEventTypes);
  if (kinds === null) throw new ChromiumProjectionError('logShape');
  return { entries: requireEvents(input?.events), kinds, offset: constants?.timeTickOffset };
}

function requireEvents(value: unknown): readonly unknown[] {
  if (!Array.isArray(value) || value.length === 0) throw new ChromiumProjectionError('logShape');
  return value;
}

export function projectChromiumNetworkLog(
  value: unknown
): Readonly<{ schemaVersion: 1; events: readonly NetworkEvent[]; timeTickOffset?: string }> {
  const { entries, kinds, offset } = readLogShape(value);
  const names = eventNames(kinds);
  const events: NetworkEvent[] = [];
  for (const entry of entries) {
    const event = projectEvent(entry, names);
    if (event != null) events.push(event);
  }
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

export function projectChromiumNetworkCapture(
  text: string
): ReturnType<typeof projectChromiumNetworkLog> &
  Readonly<{ captureState: 'complete' | 'terminated' }> {
  const errors: ParseError[] = [];
  const root = parseTree(text, errors, { allowTrailingComma: true, disallowComments: true });
  assertCaptureSyntax(text, root, errors);
  return {
    ...projectChromiumNetworkLog({
      constants: getNodeValue(findNodeAtLocation(root, ['constants'])!),
      events: getNodeValue(findNodeAtLocation(root, ['events'])!),
    }),
    captureState: errors.length === 0 ? ('complete' as const) : ('terminated' as const),
  };
}
