/** Validate Chromium capture structure before projecting public evidence. */
import {
  findNodeAtLocation,
  printParseErrorCode,
  type Node as JsonNode,
  type ParseError,
} from 'jsonc-parser';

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

export function assertCaptureSyntax(
  text: string,
  root: JsonNode | undefined,
  errors: readonly ParseError[]
): asserts root is JsonNode {
  if (root === undefined) throw new ChromiumProjectionError('captureSyntax', 'rootMissing');
  const events = findNodeAtLocation(root, ['events']);
  const constants = findNodeAtLocation(root, ['constants']);
  if (events?.type !== 'array')
    throw new ChromiumProjectionError('captureSyntax', 'eventsNotArray');
  if (constants?.type !== 'object')
    throw new ChromiumProjectionError('captureSyntax', 'constantsNotObject');
  const closedObject = (node: JsonNode): boolean =>
    text[node.offset + node.length - 1] === '}' &&
    (node.children ?? []).every(
      (property) => property.offset + property.length < node.offset + node.length
    );
  if (!closedObject(constants))
    throw new ChromiumProjectionError('captureSyntax', 'constantsNotClosed');
  const invalidEvent = events.children?.find(
    (event) => event.type !== 'object' || !closedObject(event)
  );
  if (invalidEvent !== undefined) {
    throw new ChromiumProjectionError(
      'captureSyntax',
      invalidEvent.type !== 'object' ? 'eventNotObject' : 'eventNotClosed'
    );
  }
  const invalidError = errors.find(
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
  if (errors.length === 0) return;
  const tail = events.children?.at(-1);
  if (tail === undefined) throw new ChromiumProjectionError('captureSyntax', 'lastEventMissing');
  const suffix = text.slice(tail.offset + tail.length);
  if (!/^\s*(?:,\s*|\]\s*)?$/u.test(suffix) && !hasChromiumTrailer(text, root, events, suffix)) {
    throw new ChromiumProjectionError('captureSyntax', 'suffixNotAdmitted');
  }
}

function hasChromiumTrailer(
  text: string,
  root: JsonNode,
  events: JsonNode,
  suffix: string
): boolean {
  // Chromium writes optional polledData after closing the events array.
  const eventsEnd = events.offset + events.length;
  if (text[eventsEnd - 1] !== ']') return false;
  const keys = root.children?.map((property) => property.children?.[0]?.value);
  if (keys?.length !== 3 || keys[2] !== 'polledData') return false;
  return /^\s*\]\s*,\s*"polledData"\s*:\s*\{/u.test(suffix);
}
