/** Convert validated dbt UTF-8 byte ranges to Monaco UTF-16 offsets in file order. */
import type { DbtSelectedModelAnalysis } from '@dvt/contracts';
import { sha256Hex } from '@dvt/crypto';
import type { resolveInlineBuffer } from './codeInlineBuffer';
import { scopedProjectPath } from './codeProjectResource';

type SemanticRegion = DbtSelectedModelAnalysis['regions'][number];

function validByteRange({ startByte, endByte }: SemanticRegion['range'], length: number) {
  if (!Number.isSafeInteger(startByte) || !Number.isSafeInteger(endByte)) return false;
  return startByte >= 0 && endByte > startByte && endByte <= length;
}

function bomLength(bytes: Uint8Array) {
  return bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 1 : 0;
}

function readReferenceRange(bytes: Uint8Array, region: SemanticRegion) {
  const { startByte, endByte } = region.range;
  if (!validByteRange(region.range, bytes.length)) return undefined;
  const source = bytes.subarray(startByte, endByte);
  if (sha256Hex(source) !== region.sourceSha256) return undefined;
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
    const startOffset = decoder.decode(bytes.subarray(0, startByte)).length - bomLength(bytes);
    if (startOffset < 0) return undefined;
    const sourceText = decoder.decode(source);
    return { startOffset, endOffset: startOffset + sourceText.length, sourceText };
  } catch {
    return undefined;
  }
}

export function* referenceRanges(
  buffer: Extract<ReturnType<typeof resolveInlineBuffer>, { kind: 'current' }>
) {
  const { root, analysis, filePath, bytes } = buffer;
  const ids = new Set<string>();
  let previousEnd = 0;
  for (const region of analysis.regions) {
    if (scopedProjectPath(root, region.path) !== filePath) continue;
    if (region.range.startByte < previousEnd || ids.has(region.regionId)) {
      yield undefined;
      return;
    }
    previousEnd = region.range.endByte;
    ids.add(region.regionId);
    const range = readReferenceRange(bytes, region);
    yield range && { region, range };
  }
}
