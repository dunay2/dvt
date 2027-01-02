/** Validate Chromium capture structure before projecting public evidence. */
import { getNodeValue, parseTree, printParseErrorCode, visit, type ParseError } from 'jsonc-parser';

export const captureSyntaxReasons = Object.freeze([
  'rootMissing',
  'eventsNotArray',
  'constantsNotObject',
  'constantsNotClosed',
  'eventNotObject',
  'eventNotClosed',
  'interiorSyntaxError',
  'unsupportedEofError',
  'lastEventMissing',
  'suffixNotAdmitted',
] as const);
export type CaptureSyntaxReason = (typeof captureSyntaxReasons)[number];

export class ChromiumProjectionError extends Error {
  constructor(reason: 'captureSyntax' | 'logShape' | 'eventShape');
  constructor(reason: 'captureSyntax', syntaxReason: CaptureSyntaxReason);
  constructor(
    readonly reason: 'captureSyntax' | 'logShape' | 'eventShape',
    readonly syntaxReason?: CaptureSyntaxReason
  ) {
    super(
      reason === 'captureSyntax'
        ? 'Invalid Chromium network capture'
        : 'Invalid Chromium network log'
    );
  }
}

type Span = Readonly<{ start: number; end: number }>;

type CaptureIndex = {
  hasRoot: boolean;
  keys: string[];
  constants?: Span;
  constantsClosed: boolean;
  events: Span[];
  hasEvents: boolean;
  invalidEvent?: CaptureSyntaxReason;
  errors: ParseError[];
};

const options = { allowTrailingComma: true, disallowComments: true };

// Keep offsets until syntax is validated. Constants can follow the event array.
function indexCapture(text: string): CaptureIndex {
  const index: CaptureIndex = {
    hasRoot: false,
    hasEvents: false,
    constantsClosed: false,
    keys: [],
    events: [],
    errors: [],
  };
  let depth = 0;
  let inEvents = false;
  let recordStart = 0;
  const isEvent = (): boolean => inEvents && depth === 2;
  const isConstants = (): boolean => depth === 1 && index.keys.at(-1) === 'constants';
  const rejectNonObject = (): void => {
    if (isEvent()) index.invalidEvent ??= 'eventNotObject';
  };
  visit(
    text,
    {
      onObjectProperty(key) {
        if (depth === 1) index.keys.push(key);
      },
      onObjectBegin(offset) {
        if (depth === 0) index.hasRoot = true;
        if (isConstants() || isEvent()) recordStart = offset;
        depth += 1;
      },
      onObjectEnd(offset, length) {
        depth -= 1;
        if (isConstants()) {
          index.constants = { start: recordStart, end: offset + length };
          index.constantsClosed = length > 0;
        }
        if (isEvent()) {
          if (length === 0) index.invalidEvent ??= 'eventNotClosed';
          index.events.push({ start: recordStart, end: offset + length });
        }
      },
      onArrayBegin() {
        rejectNonObject();
        if (depth === 1 && index.keys.at(-1) === 'events') inEvents = true;
        depth += 1;
      },
      onArrayEnd() {
        depth -= 1;
        if (inEvents && depth === 1) {
          index.hasEvents = true;
          inEvents = false;
        }
      },
      onLiteralValue: rejectNonObject,
      onError(error, offset, length) {
        index.errors.push({ error, offset, length });
      },
    },
    options
  );
  return index;
}

function requireConstants(index: CaptureIndex): Span {
  if (index.constants === undefined)
    throw new ChromiumProjectionError('captureSyntax', 'constantsNotObject');
  if (!index.constantsClosed)
    throw new ChromiumProjectionError('captureSyntax', 'constantsNotClosed');
  return index.constants;
}

function validateSyntax(text: string, index: CaptureIndex): void {
  if (index.invalidEvent) throw new ChromiumProjectionError('captureSyntax', index.invalidEvent);
  const invalidError = index.errors.find(
    (error) =>
      error.offset !== text.length ||
      !['CloseBraceExpected', 'CloseBracketExpected', 'ValueExpected'].includes(
        printParseErrorCode(error.error)
      )
  );
  if (invalidError !== undefined) {
    throw new ChromiumProjectionError(
      'captureSyntax',
      invalidError.offset !== text.length ? 'interiorSyntaxError' : 'unsupportedEofError'
    );
  }
  if (index.errors.length > 0) validateTermination(text, index);
}

function validateTermination(text: string, index: CaptureIndex): void {
  const tail = index.events.at(-1);
  if (tail === undefined) throw new ChromiumProjectionError('captureSyntax', 'lastEventMissing');
  const suffix = text.slice(tail.end);
  if (/^\s*(?:,\s*|\]\s*)?$/u.test(suffix)) return;
  // Chromium writes optional polledData after closing the events array.
  const hasTrailer = index.keys.length === 3 && index.keys[2] === 'polledData';
  if (hasTrailer && /^\s*\]\s*,\s*"polledData"\s*:\s*\{/u.test(suffix)) return;
  throw new ChromiumProjectionError('captureSyntax', 'suffixNotAdmitted');
}

function decodeRecord(text: string, span: Span): unknown {
  const record = parseTree(text.slice(span.start, span.end), [], options);
  return record && getNodeValue(record);
}

function* decodeEvents(text: string, spans: readonly Span[]): Iterable<unknown> {
  for (const span of spans) yield decodeRecord(text, span);
}

export function readChromiumCapture(text: string): Readonly<{
  constants: unknown;
  entries: Iterable<unknown>;
  captureState: 'complete' | 'terminated';
}> {
  const index = indexCapture(text);
  if (!index.hasRoot) throw new ChromiumProjectionError('captureSyntax', 'rootMissing');
  if (!index.hasEvents) throw new ChromiumProjectionError('captureSyntax', 'eventsNotArray');
  const constants = requireConstants(index);
  validateSyntax(text, index);
  return {
    constants: decodeRecord(text, constants),
    entries: decodeEvents(text, index.events),
    captureState: index.errors.length === 0 ? 'complete' : 'terminated',
  };
}
