/** Exercise the real child process and the bounded, message-free dbt event classifier. */
import { writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, it, vi } from 'vitest';

import { runDbtCommand } from '../src/dbtCliProcess.js';
import { DbtDiagnosticCapture } from '../src/diagnostics/DbtDiagnosticCapture.js';

const secret = 'postgres://user:password@disk/private.sql';
const info = {
  level: 'warn',
  ts: '2026-12-20T13:41:54.292930Z',
  name: 'LogTestResult',
  code: 'Q007',
  msg: secret,
};
const line = JSON.stringify({ info, data: { sql: secret, token: secret, unicode: 'árbol' } });

it('only admits structured fields across split lines and counts malformed input', () => {
  const capture = new DbtDiagnosticCapture();
  capture.write(line.slice(0, 15));
  capture.write(line.slice(15) + '\r\n' + secret + '\n{"info":{"code":"X123"}}\n' + line);
  const result = capture.finish();
  expect(result.events).toEqual(
    Array(2).fill({ level: 'warn', at: info.ts, code: 'Q007', name: 'LogTestResult' })
  );
  expect(result.malformed).toBe(2);
  expect(JSON.stringify(result)).not.toContain(secret);
});

it('bounds single lines by bytes, resumes and limits artifact growth', () => {
  const capture = new DbtDiagnosticCapture();
  capture.write('ñ'.repeat(4100));
  capture.write('a'.repeat(50000) + '\n');
  capture.write((line + '\n').repeat(120));
  const result = capture.finish();
  expect(result.events).toHaveLength(100);
  expect(result.truncated).toBe(true);
  expect(Buffer.byteLength(JSON.stringify(result))).toBeLessThan(65536);
});

it('streams events before command close and keeps a warning outcome without raw provider text', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dvt-stream-'));
  const capture = new DbtDiagnosticCapture();
  const record = capture.write.bind(capture);
  vi.spyOn(capture, 'write').mockImplementation((chunk) => {
    record(chunk);
    writeFileSync(join(dir, 'received'), 'ok');
  });
  const program = `
    const fs=require('node:fs'),path=require('node:path');
    process.stdout.write(process.env.LINE+'\\n');
    const target=process.argv[process.argv.indexOf('--target-path')+1];
    const results=[{unique_id:'test.demo.quality',status:'warn',failures:2,execution_time:0.25,message:process.env.LINE}];
    const expire=Date.now()+3000;
    const untilRead=setInterval(()=>{
      if(fs.existsSync('received')){
        clearInterval(untilRead);
        fs.writeFileSync(path.join(target,'run_results.json'),JSON.stringify({results}));
        return;
      }
      if(Date.now()>expire)process.exit(2);
    },10);
  `;
  try {
    await runDbtCommand(process.execPath, ['-e', program, '--'], {
      cwd: dir,
      env: { LINE: line },
      expectedUniqueId: 'test.demo.quality',
      diagnostics: capture,
    });
    const result = capture.finish();
    expect(result.events).toHaveLength(1);
    expect(result.result).toEqual({ status: 'warn', failures: 2, durationMs: 250 });
    expect(JSON.stringify(result)).not.toContain(secret);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

it('drains verbose JSON and discards raw bytes without turning successful execution into an overflow failure', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dvt-verbose-'));
  const capture = new DbtDiagnosticCapture();
  const program = `
   const target=process.argv[process.argv.indexOf('--target-path')+1];
   const results=[{unique_id:'test.demo.quality',status:'pass',failures:0}];
   require('node:fs').writeFileSync(require('node:path').join(target,'run_results.json'),JSON.stringify({results}));
   process.stdout.write("x".repeat(12*1024*1024)+"\\n"+process.env.LINE+"\\n");
   process.stderr.write(process.env.LINE);
 `;
  try {
    const result = await runDbtCommand(process.execPath, ['-e', program, '--'], {
      cwd: dir,
      env: { LINE: line },
      expectedUniqueId: 'test.demo.quality',
      diagnostics: capture,
    });
    expect(result).toEqual({ stdout: '', stderr: '' });
    expect(capture.finish()).toMatchObject({
      truncated: true,
      events: [{ name: 'LogTestResult' }],
      result: { status: 'pass', failures: 0 },
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

it('keeps canonical confirmation even when the observation adapter fails', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dvt-capture-'));
  const capture = new DbtDiagnosticCapture();
  vi.spyOn(capture, 'record').mockImplementation(() => {
    throw new Error(secret);
  });
  const program = `
  const target=process.argv[process.argv.indexOf('--target-path')+1];
  const results=[{unique_id:'test.demo.quality',status:'pass',failures:0}];
  require('node:fs').writeFileSync(require('node:path').join(target,'run_results.json'),JSON.stringify({results}));
 `;
  try {
    await runDbtCommand(process.execPath, ['-e', program, '--'], {
      cwd: dir,
      expectedUniqueId: 'test.demo.quality',
      diagnostics: capture,
    });
    expect(() => capture.finish()).toThrow('DBT_DIAGNOSTIC_UNAVAILABLE');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

it('aborts inside the first real stdout notification and releases the child before settling', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dvt-abort-'));
  const signal = new globalThis.AbortController();
  const capture = new DbtDiagnosticCapture();
  const record = capture.write.bind(capture);
  vi.spyOn(capture, 'write').mockImplementation((chunk) => {
    record(chunk);
    signal.abort();
  });
  try {
    const program =
      'process.stdout.write(process.env.LINE+"\\n");setTimeout(()=>process.exit(1),2000)';
    await expect(
      runDbtCommand(process.execPath, ['-e', program, '--'], {
        cwd: dir,
        env: { LINE: line },
        signal: signal.signal,
        diagnostics: capture,
      })
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(capture.finish().events).toHaveLength(1);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
