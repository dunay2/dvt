/** Owns regression evidence that LIVE consumers use the pathname they validated. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const consumers = [
  {
    file: 'cypress/e2e/canvas/canvas-dbt-author-code-run-live.cy.ts',
    expectedKinds: ['snapshot', 'events'],
    expectedUiChecks: [],
  },
  {
    file: 'cypress/support/semanticLive/execution.ts',
    expectedKinds: ['completion', 'events'],
    expectedUiChecks: [],
  },
  {
    file: 'cypress/e2e/dbt/dbt-project-preview-run-live.cy.ts',
    expectedKinds: ['completion'],
    expectedUiChecks: [],
  },
  {
    file: 'cypress/support/postgresPublicationFlow.ts',
    expectedKinds: ['publication'],
    expectedUiChecks: [
      {
        selector: '[data-slot="run-detail-status"]',
        chainer: 'be.visible',
        expected: undefined,
      },
      {
        selector: '[data-slot="run-detail-status"]',
        chainer: 'have.text',
        expected: 'completed',
      },
    ],
  },
] as const;

type ObservedAssertion = { selector: string; chainer: string; expected: unknown };
type CypressAssertion = (chainer: string, expected?: unknown) => { and: CypressAssertion };

// Both Cypress assertion commands enqueue observations in order.
function observeAssertions(
  selector: string,
  queue: Array<() => void>,
  checks: ObservedAssertion[]
): { should: CypressAssertion } {
  const record: CypressAssertion = (chainer, expected) => {
    queue.push(() => checks.push({ selector, chainer, expected }));
    return { and: record };
  };
  return { should: record };
}

function isPathnameCall(call: ts.CallExpression, property: ts.PropertyAccessExpression): boolean {
  const [argument] = call.arguments;
  return (
    ts.isIdentifier(property.expression) &&
    property.expression.text === 'cy' &&
    property.name.text === 'location' &&
    argument !== undefined &&
    ts.isStringLiteral(argument) &&
    argument.text === 'pathname'
  );
}

function readsPathname(statement: ts.Statement): boolean {
  if (!ts.isExpressionStatement(statement) && !ts.isReturnStatement(statement)) return false;
  let call = statement.expression;
  while (call) {
    if (!ts.isCallExpression(call)) return false;
    if (!ts.isPropertyAccessExpression(call.expression)) return false;
    if (isPathnameCall(call, call.expression)) return true;
    call = call.expression.expression;
  }
  return false;
}

function readPathnameChain(block: ts.Block, source: ts.SourceFile): string | undefined {
  const index = block.statements.findIndex(
    (statement) => readsPathname(statement) && statement.getText(source).includes('.should(')
  );
  if (index < 0) return undefined;
  const chain = block.statements.slice(index);
  const next = chain.findIndex((statement, offset) => offset > 0 && readsPathname(statement));
  const length = chain[0]!.getText(source).includes('.then(') || next < 0 ? 1 : next + 1;
  return chain
    .slice(0, length)
    .map((statement) =>
      ts.isReturnStatement(statement)
        ? `${statement.expression!.getText(source)};`
        : statement.getText(source)
    )
    .join('\n');
}

function readLocationConsumer(file: string): string {
  const source = ts.createSourceFile(
    file,
    readFileSync(resolve(process.cwd(), file), 'utf8'),
    ts.ScriptTarget.Latest,
    true
  );
  const matches: string[] = [];
  function visit(node: ts.Node): void {
    const chain = ts.isBlock(node) ? readPathnameChain(node, source) : undefined;
    if (chain) matches.push(chain);
    ts.forEachChild(node, visit);
  }
  visit(source);
  expect(matches).toHaveLength(1);
  return ts.transpileModule(matches[0]!, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
}

function exerciseConsumer(
  file: string,
  initialPathname: string,
  expectedRunId: string,
  nextPathname?: string
): Readonly<{
  requests: Array<{ kind: string; runId: string }>;
  uiChecks: ObservedAssertion[];
  run: () => void;
}> {
  let pathname = initialPathname;
  const queue: Array<() => void> = [];
  const requests: Array<{ kind: string; runId: string }> = [];
  const uiChecks: ObservedAssertion[] = [];
  const observeRequest = (kind: string) => (runId: string) => {
    requests.push({ kind, runId });
    // Observe call arguments only: no synthetic HTTP response or successful run.
    return { then: () => undefined };
  };
  runInNewContext(readLocationConsumer(file), {
    expect,
    expectedRunId,
    readLiveRunSnapshot: observeRequest('snapshot'),
    readLiveRunEvents: observeRequest('events'),
    waitForCompletedRun: observeRequest('completion'),
    waitForCompletedDbtRun: observeRequest('completion'),
    URLSearchParams,
    scope: { tenantId: 'tenant', projectId: 'project', environmentId: 'dev' },
    Cypress: {
      env: (key: string) =>
        key === 'apiBaseUrl' ? 'https://run-identity.invalid' : 'request-observer-only',
    },
    cy: {
      get: (selector: string) => observeAssertions(selector, queue, uiChecks),
      request({ url }: { url: string }) {
        return observeRequest('publication')(new URL(url).pathname.split('/').pop()!);
      },
      location(key: string) {
        expect(key).toBe('pathname');
        let subject: string;
        queue.push(() => {
          subject = pathname;
        });
        const chain = {
          should(chainer: string, pattern: RegExp) {
            queue.push(() => {
              expect(chainer).toBe('match');
              expect(subject).toMatch(pattern);
              if (nextPathname !== undefined) pathname = nextPathname;
            });
            return chain;
          },
          then(consume: (value: string) => void) {
            queue.push(() => consume(subject));
            return chain;
          },
        };
        return chain;
      },
    },
  });
  return {
    requests,
    uiChecks,
    run() {
      while (queue.length > 0) queue.shift()!();
    },
  };
}

it('rejects a valid publication route for a different admitted run before requesting evidence', () => {
  const scenario = exerciseConsumer(
    'cypress/support/postgresPublicationFlow.ts',
    '/runs/other-run',
    'accepted-run'
  );
  expect(() => scenario.run()).toThrow(/other-run.*accepted-run/);
  expect(scenario.requests).toEqual([]);
  expect(scenario.uiChecks).toEqual([]);
});

describe.each(consumers)(
  '$file run-location consumption',
  ({ file, expectedKinds, expectedUiChecks }) => {
    it('retains the validated run identity when navigation changes before consumption', () => {
      const scenario = exerciseConsumer(file, '/runs/accepted-run', 'accepted-run', '/login');
      scenario.run();
      expect(scenario.requests).toEqual(
        expectedKinds.map((kind) => ({ kind, runId: 'accepted-run' }))
      );
      expect(scenario.uiChecks).toEqual(expectedUiChecks);
    });

    it('reads the expected Run evidence for an unchanged valid route', () => {
      const scenario = exerciseConsumer(file, '/runs/stable-run', 'stable-run');
      scenario.run();
      expect(scenario.requests).toEqual(
        expectedKinds.map((kind) => ({ kind, runId: 'stable-run' }))
      );
      expect(scenario.uiChecks).toEqual(expectedUiChecks);
    });

    it('rejects login before issuing any run-evidence request', () => {
      const scenario = exerciseConsumer(file, '/login', 'accepted-run');
      expect(() => scenario.run()).toThrow();
      expect(scenario.requests).toEqual([]);
      expect(scenario.uiChecks).toEqual([]);
    });
  }
);
