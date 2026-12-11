/** Locate PostgreSQL comments in the original SQL shown in execution history. */
type CommentRange = Readonly<{ start: number; end: number }>;

const quotedTokens = new Map([
  ["'", /'(?:[^']|'')*(?:'|$)/y],
  ['"', /"(?:[^"]|"")*(?:"|$)/y],
  ["e'", /e'(?:[^'\\]|\\.|'')*(?:'|$)/isy],
]);

function blockCommentEnd(sql: string, start: number): number {
  const boundary = /\/\*|\*\//g;
  boundary.lastIndex = start + 2;
  let depth = 1;
  for (let match = boundary.exec(sql); match != null; match = boundary.exec(sql)) {
    depth += match[0] === '/*' ? 1 : -1;
    if (depth === 0) return boundary.lastIndex;
  }
  return sql.length;
}

function sqlTokenEnd(sql: string, start: number, token: string): number {
  if (token === '/*') return blockCommentEnd(sql, start);
  const quoted = quotedTokens.get(token.toLowerCase());
  if (quoted != null) {
    quoted.lastIndex = start;
    return quoted.test(sql) ? quoted.lastIndex : sql.length;
  }
  const end = start + token.length;
  if (!token.startsWith('$')) return end;
  const closingDollarQuote = sql.indexOf(token, end);
  return closingDollarQuote < 0 ? sql.length : closingDollarQuote + token.length;
}

export function sqlHistoryCommentRanges(sql: string): readonly CommentRange[] {
  // Consume unquoted identifiers so an embedded dollar sign cannot start a quoted literal.
  const tokens =
    /--[^\r\n]*|\/\*|e'|['"]|\$(?:[a-z_\u0080-\uFFFF][\w\u0080-\uFFFF]*)?\$|[a-z_\u0080-\uFFFF][\w$\u0080-\uFFFF]*/gi;
  const comments: CommentRange[] = [];
  for (let match = tokens.exec(sql); match != null; match = tokens.exec(sql)) {
    const token = match[0];
    const start = match.index;
    const end = sqlTokenEnd(sql, start, token);
    if (token.startsWith('--') || token === '/*') comments.push({ start, end });
    tokens.lastIndex = end;
  }
  return comments;
}
