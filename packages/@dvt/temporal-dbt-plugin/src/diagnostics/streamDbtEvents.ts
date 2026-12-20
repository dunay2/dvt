/** Owned concern: stream native events until process close, without buffering private provider output. */
import { spawn } from 'node:child_process';

import { DbtProcessExit } from '../dbtCliFailures.js';
import type { DbtCliCommandOptions } from '../dbtCliTypes.js';

import type { DbtDiagnosticCapture } from './DbtDiagnosticCapture.js';

export function streamDbtEvents(
  binary: string,
  args: readonly string[],
  options: DbtCliCommandOptions,
  capture: DbtDiagnosticCapture
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, {
      cwd: options.cwd,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
      ...(options.signal ? { signal: options.signal } : {}),
      ...(options.env ? { env: { ...process.env, ...options.env } } : {}),
    });
    let failure: Error | undefined;
    child.on('error', (error) => {
      failure ??= error;
    });
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => capture.observe(() => capture.write(chunk)));
    child.stdout.on('error', () =>
      capture.observe(() => {
        throw new Error('DBT_DIAGNOSTIC_UNAVAILABLE');
      })
    );
    child.once('close', (code) => {
      if (failure) {
        reject(failure);
        return;
      }
      if (code !== 0) {
        reject(new DbtProcessExit(code));
        return;
      }
      resolve();
    });
  });
}
