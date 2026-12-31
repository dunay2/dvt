/** Consume the dbt JSON stream progressively without retaining provider text. */
import {
  DBT_MAX_EVENTS,
  DBT_MAX_LINE_BYTES,
  DbtNativeEventSchema,
  DbtEventNameSchema,
  type DbtNativeEvent,
  type DbtObservations,
} from '@dvt/contracts';

import type { DbtFailureSampleRequest } from './dbtFailureSample.js';
import { observedDbtResult } from './dbtNativeResult.js';

function eventOf(line: string): DbtNativeEvent | undefined {
  try {
    const info = (JSON.parse(line) as { info?: Record<string, unknown> } | null)?.info;
    if (!info) return undefined;
    const name = DbtEventNameSchema.safeParse(info['name']);
    const parsed = DbtNativeEventSchema.safeParse({
      at: info['ts'],
      code: info['code'],
      level: info['level'],
      name: name.success ? name.data : 'Other',
    });
    return parsed.data;
  } catch {
    return undefined;
  }
}

export class DbtDiagnosticCapture {
  failureTable: DbtFailureSampleRequest | undefined;
  private readonly events: DbtNativeEvent[] = [];
  private pending = '';
  private discarding = false;
  private malformed = 0;
  private truncated = false;
  private summary: Partial<DbtObservations> = {};
  private unavailable = false;

  observe(capture: () => void): void {
    if (this.unavailable) return;
    try {
      capture();
    } catch {
      this.unavailable = true;
    }
  }

  write(chunk: string): void {
    let start = 0;
    while (start < chunk.length) {
      if (this.events.length === DBT_MAX_EVENTS) {
        this.truncated = true;
        return;
      }
      const newline = chunk.indexOf('\n', start);
      this.append(chunk.slice(start, newline < 0 ? chunk.length : newline));
      if (newline < 0) return;
      this.consume();
      start = newline + 1;
    }
  }

  record(document: unknown, expectedId?: string): void {
    this.summary = observedDbtResult(document, expectedId);
  }

  recordMetadata(facts: Partial<DbtObservations>): void {
    this.summary = facts;
  }

  finish(): DbtObservations {
    if (this.unavailable) throw new Error('DBT_DIAGNOSTIC_UNAVAILABLE');
    if (this.pending) this.consume();
    return {
      ...this.summary,
      events: this.events,
      malformed: this.malformed,
      truncated: this.truncated,
    };
  }

  private append(part: string): void {
    if (this.discarding) return;
    if (Buffer.byteLength(this.pending) + Buffer.byteLength(part) > DBT_MAX_LINE_BYTES) {
      this.pending = '';
      this.discarding = true;
      this.truncated = true;
      return;
    }
    this.pending += part;
  }

  private consume(): void {
    if (!this.discarding) this.classify();
    this.discarding = false;
    this.pending = '';
  }

  private classify(): void {
    const event = eventOf(this.pending);
    if (event) {
      this.events.push(event);
      return;
    }
    this.malformed = Math.min(65535, this.malformed + 1);
  }
}
