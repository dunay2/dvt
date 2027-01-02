/**
 * Owned concern: prove sanitized Chromium error evidence without credential or payload publication.
 * Why: finite rejection reasons must not turn malformed capture into accepted or disclosed data.
 * Corner: complete and terminated captures retain their existing strict projection behavior.
 */
require('tsx/cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const {
  ChromiumProjectionError,
  captureSyntaxReasons,
  projectChromiumNetworkLog,
  projectChromiumNetworkCapture,
  projectChromiumProcessLog,
} = require('../apps/web/cypress/node/chromiumNetworkProjection.ts');

test('process log admits only the exact restart signal, never raw diagnostics or lookalikes', () => {
  const line =
    '[21:34:1016/093012.123456:ERROR:content/browser/network_service_instance_impl.cc:608] Network service crashed or was terminated, restarting service.';
  assert.deepEqual(
    projectChromiumProcessLog(
      [
        line,
        line.replace(':608]', '(608)]'),
        line + ' private',
        line.replace('network_service_instance_impl.cc', 'private.cc'),
        'private Authorization: Bearer secret https://private.invalid/?token=secret',
      ].join('\n')
    ),
    {
      state: 'observed',
      networkServiceRestarts: [
        { processId: 21, threadId: 34, time: '1016/093012.123456' },
        { processId: 21, threadId: 34, time: '1016/093012.123456' },
      ],
      validationErrors: [],
    }
  );
  assert.deepEqual(projectChromiumProcessLog(undefined), { state: 'unavailable' });
  assert.deepEqual(projectChromiumProcessLog(''), {
    state: 'observed',
    networkServiceRestarts: [],
    validationErrors: [],
  });
});

function netlog(url = 'http://user:secret@127.0.0.1:3300/workspace/graph/draft?token=private') {
  return {
    constants: { logEventTypes: { URL_REQUEST_START_JOB: 1, CORS_PREFLIGHT_ERROR: 2 } },
    events: [
      {
        type: 1,
        time: '123',
        phase: 0,
        source: { id: 7, type: 1 },
        params: {
          url,
          method: 'PUT',
          net_error: -2,
          headers: ['Authorization: Bearer private'],
          body: 'private',
        },
      },
    ],
  };
}

const completeCapture = JSON.stringify(netlog());

test('large terminated captures retain every projected event under a bounded heap', () => {
  const modulePath = require.resolve('../apps/web/cypress/node/chromiumNetworkProjection.ts');
  const program = `
    const assert = require('node:assert/strict');
    const { projectChromiumNetworkCapture } = require(${JSON.stringify(modulePath)});
    const { constants, events } = ${completeCapture};
    const entry = JSON.stringify(events[0]);
    const count = 60000;
    const capture = '{"constants":' + JSON.stringify(constants) + ',"events":['
      + (entry + ',').repeat(count - 1) + entry + ']';
    const report = projectChromiumNetworkCapture(capture);
    assert.equal(report.captureState, 'terminated');
    assert.equal(report.events.length, count);
    assert.equal(report.events.at(-1).sourceId, 7);
    assert.equal(report.events.at(-1).route, '/workspace/graph/draft');
  `;
  execFileSync(process.execPath, ['--max-old-space-size=384', '-r', 'tsx/cjs', '-e', program], {
    cwd: require('node:path').resolve(__dirname, '..'),
    stdio: 'pipe',
  });
});

test('projection preserves order when constants follow events and ignores nested event names', () => {
  const { constants, events } = netlog();
  const entries = [events[0], { ...events[0], source: { id: 8 } }];
  const capture = JSON.stringify({ events: entries, constants, polledData: { events: [null] } });
  assert.deepEqual(projectChromiumNetworkCapture(capture), {
    ...projectChromiumNetworkLog({ constants, events: entries }),
    captureState: 'complete',
  });
  assert.throws(
    () => projectChromiumNetworkCapture(capture.replace('"id":8', '"id":8 invalid')),
    /Invalid Chromium network capture/
  );
});

test('capture syntax vocabulary is immutable at the publication boundary', () => {
  assert.equal(Object.isFrozen(captureSyntaxReasons), true);
});
for (const [syntaxReason, capture] of [
  ['rootMissing', ''],
  ['eventsNotArray', '{"constants":{},"events":{}}'],
  ['constantsNotObject', '{"constants":null,"events":[]}'],
  ['constantsNotClosed', '{"events":[],"constants":{'],
  ['eventNotObject', '{"constants":{},"events":[1]}'],
  ['eventNotClosed', '{"constants":{},"events":[{'],
  ['interiorSyntaxError', completeCapture + ' private-token'],
  ['unsupportedEofError', completeCapture.slice(0, -1) + ',"unfinished"'],
  ['lastEventMissing', '{"constants":{},"events":['],
  ['suffixNotAdmitted', completeCapture.slice(0, -1) + ',"unknownFooter":{}'],
]) {
  test(`capture rejection identifies its first existing condition: ${syntaxReason}`, () => {
    assert.throws(
      () => projectChromiumNetworkCapture(capture),
      (error) => {
        assert.equal(error.constructor, ChromiumProjectionError);
        assert.equal(error.reason, 'captureSyntax');
        assert.equal(error.syntaxReason, syntaxReason);
        assert.doesNotMatch(JSON.stringify(error), /private|secret|token|https/iu);
        return true;
      }
    );
  });
}

for (const [label, capture, syntaxReason] of [
  ['event object', completeCapture.slice(0, -3), 'eventNotClosed'],
  [
    'event object and nested array',
    JSON.stringify({ ...netlog(), events: [{ ...netlog().events[0], params: [{}] }] }).slice(0, -4),
    'eventNotClosed',
  ],
  [
    'constants object',
    JSON.stringify({ events: netlog().events, constants: netlog().constants }).slice(0, -2),
    'constantsNotClosed',
  ],
]) {
  test(`a completed nested child cannot close its missing ${label} parent`, () => {
    for (const suffix of ['', '\n', ' \r\n ']) {
      assert.throws(
        () => projectChromiumNetworkCapture(capture + suffix),
        (error) => {
          assert.equal(error.constructor, ChromiumProjectionError);
          assert.equal(error.reason, 'captureSyntax');
          assert.equal(error.syntaxReason, syntaxReason);
          assert.doesNotMatch(JSON.stringify(error), /private|secret|token|https/iu);
          return true;
        }
      );
    }
  });
}

test('a closed events array remains terminated evidence with an unfinished Chromium footer', () => {
  const complete = projectChromiumNetworkCapture(completeCapture);
  const endings = ['', '\n', ' \r\n ', ',"polledData":{"token":"private"}', ',"polledData":{'];
  for (const ending of endings) {
    const result = projectChromiumNetworkCapture(completeCapture.slice(0, -1) + ending);
    assert.deepEqual(result, { ...complete, captureState: 'terminated' });
    assert.doesNotMatch(JSON.stringify(result), /private|secret|Authorization|headers|body|token/);
  }
  for (const suffix of [
    ',"polledData":[]',
    ',"polledData":{},"other":1',
    ',"other":1',
    'private-token',
  ]) {
    assert.throws(
      () => projectChromiumNetworkCapture(completeCapture.slice(0, -1) + suffix),
      /Invalid Chromium network capture/
    );
  }
});

for (const [reason, capture] of [
  ['captureSyntax', 'https://private.invalid/?token=secret malformed capture'],
  ['logShape', JSON.stringify({ constants: { logEventTypes: {} }, events: [] })],
  [
    'eventShape',
    JSON.stringify({
      constants: { logEventTypes: { URL_REQUEST_START_JOB: 1 } },
      events: [{ type: 1, source: { id: 'private-secret' } }],
    }),
  ],
]) {
  test(`capture refusal identifies only its existing finite branch: ${reason}`, () => {
    assert.throws(
      () => projectChromiumNetworkCapture(capture),
      (error) => {
        assert.equal(error.reason, reason);
        assert.equal(error.constructor, ChromiumProjectionError);
        assert.doesNotMatch(JSON.stringify(error), /private|secret|token|https/iu);
        return true;
      }
    );
  });
}

test('exports only event correlation, method, numeric error and safe loopback route', () => {
  const result = projectChromiumNetworkLog(netlog());
  assert.deepEqual(result, {
    schemaVersion: 1,
    events: [
      {
        kind: 'URL_REQUEST_START_JOB',
        time: '123',
        phase: 0,
        sourceId: 7,
        method: 'PUT',
        netError: -2,
        origin: 'http://127.0.0.1:3300',
        route: '/workspace/graph/draft',
      },
    ],
  });
  assert.doesNotMatch(JSON.stringify(result), /private|secret|Authorization|headers|body|token/);
});

test('unknown routes and external URLs cannot publish their path or credentials', () => {
  const unknown = projectChromiumNetworkLog(netlog('http://127.0.0.1:3300/private-token'));
  assert.equal(unknown.events[0].route, '/other');
  const external = projectChromiumNetworkLog(
    netlog('https://user:secret@example.com/private-token')
  );
  assert.equal(external.events[0].origin, undefined);
  assert.doesNotMatch(JSON.stringify(external), /secret|example|private/);
});

test('projects CORS event kind and numeric error without arbitrary failure parameters', () => {
  const input = netlog();
  input.events[0].type = 2;
  input.events[0].params = { net_error: -2, failed_parameter: 'private', cookie: 'private' };
  const result = projectChromiumNetworkLog(input);
  assert.equal(result.events[0].kind, 'CORS_PREFLIGHT_ERROR');
  assert.equal(result.events[0].netError, -2);
  assert.doesNotMatch(JSON.stringify(result), /private|cookie|failed_parameter/);
});

test('correlates known compiled CSS assets with observed HTTP status without exporting headers', () => {
  for (const asset of ['index-Cq5vnsls', 'Canvas-Dqu6Pn90', 'RunsView-Dcs-ZTu0']) {
    const input = netlog(`http://user:secret@127.0.0.1:4173/assets/${asset}.css?token=private`);
    input.constants.logEventTypes.HTTP_TRANSACTION_READ_RESPONSE_HEADERS = 3;
    input.events.push({
      type: 3,
      source: { id: 7, type: 1 },
      params: { headers: ['HTTP/1.1 404 Not Found', 'Set-Cookie: private', 'X-Token: private'] },
    });
    const result = projectChromiumNetworkLog(input);
    assert.equal(result.events[0].route, `/assets/${asset}.css`);
    assert.equal(result.events[1].sourceId, result.events[0].sourceId);
    assert.equal(result.events[1].statusCode, 404);
    assert.doesNotMatch(JSON.stringify(result), /private|secret|Cookie|headers|Token/);
  }
});

test('only recognized response status lines supply an HTTP outcome', () => {
  for (const [headers, statusCode] of [
    [['HTTP/1.1 200 OK'], 200],
    [['HTTP/2 503 Unavailable'], 503],
    [['HTTP/9 200 Unknown'], undefined],
    [['Authorization: HTTP/1.1 200 private'], undefined],
    [['HTTP/1.1 999 private'], undefined],
    [['HTTP/1.1 099 private'], undefined],
    [[null, 'X-Private: secret'], undefined],
    [undefined, undefined],
  ]) {
    const input = netlog();
    input.constants.logEventTypes.HTTP_TRANSACTION_READ_RESPONSE_HEADERS = 3;
    input.events[0].type = 3;
    input.events[0].params = { headers, net_error: -101 };
    const result = projectChromiumNetworkLog(input);
    assert.equal(result.events[0].statusCode, statusCode);
    assert.equal(result.events[0].netError, -101);
    assert.doesNotMatch(JSON.stringify(result), /private|secret|headers|Authorization/);
  }
});

test('arbitrary CSS names and non-loopback assets retain the existing redaction boundary', () => {
  for (const url of [
    'http://127.0.0.1:4173/assets/customer-secret.css',
    'http://127.0.0.1:4173/assets/RunsView-private.css',
    'http://127.0.0.1:4173/assets/RunsView-private/path.css',
    'https://secret.example/assets/RunsView-Dcs-ZTu0.css',
  ]) {
    const result = projectChromiumNetworkLog(netlog(url));
    assert.ok(result.events[0].route === '/other' || result.events[0].route === undefined);
    assert.doesNotMatch(JSON.stringify(result), /customer|secret|private|example|RunsView/);
  }
});

test('missing or malformed capture rejects without including raw input', () => {
  for (const input of [
    null,
    {},
    { constants: {}, events: [] },
    { ...netlog(), events: ['private'] },
  ]) {
    assert.throws(() => projectChromiumNetworkLog(input), /Invalid Chromium network log/);
  }
});

test('correlates the request clock, dependent socket and status without raw headers', () => {
  const input = netlog();
  input.constants.logEventTypes.HTTP_TRANSACTION_READ_RESPONSE_HEADERS = 3;
  input.events[0].type = 3;
  input.constants.timeTickOffset = '1789123456000';
  input.events[0].params.source_dependency = { id: 42, type: 9, private: 'secret' };
  input.events[0].params.headers = ['HTTP/1.1 204 No Content', 'Set-Cookie: private'];
  const result = projectChromiumNetworkLog(input);
  assert.equal(result.timeTickOffset, '1789123456000');
  assert.equal(result.events[0].dependencySourceId, 42);
  assert.equal(result.events[0].statusCode, 204);
  assert.doesNotMatch(JSON.stringify(result), /secret|private|Set-Cookie|No Content/);
});

test('invalid correlation values cannot publish arbitrary strings or non-integral IDs', () => {
  for (const value of ['private', null, {}, 1.5, Infinity]) {
    const input = netlog();
    input.constants.logEventTypes.HTTP_TRANSACTION_READ_RESPONSE_HEADERS = 3;
    input.events[0].type = 3;
    input.constants.timeTickOffset = value;
    input.events[0].params.source_dependency = { id: value };
    input.events[0].params.headers = [value, 'HTTP/1.1 200 private'];
    const result = projectChromiumNetworkLog(input);
    assert.equal(result.timeTickOffset, undefined);
    assert.equal(result.events[0].dependencySourceId, undefined);
    assert.equal(result.events[0].statusCode, undefined);
    assert.doesNotMatch(JSON.stringify(result), /private/);
  }
});

test('normalizes the safe integer clock offset emitted by current Chromium', () => {
  const input = netlog();
  input.constants.timeTickOffset = 1789123456000;
  assert.equal(projectChromiumNetworkLog(input).timeTickOffset, '1789123456000');
  input.constants.timeTickOffset = Number.MAX_SAFE_INTEGER + 1;
  assert.equal(projectChromiumNetworkLog(input).timeTickOffset, undefined);
});

test('terminated footer is explicit and retains only complete observed records', () => {
  const complete = JSON.stringify(netlog());
  const result = projectChromiumNetworkCapture(complete.slice(0, -2) + ',\n');
  assert.equal(result.captureState, 'terminated');
  assert.equal(result.events.length, 1);
  assert.equal(projectChromiumNetworkCapture(complete).captureState, 'complete');
  assert.doesNotMatch(JSON.stringify(result), /private|secret|Authorization/);
});

test('middle corruption and unfinished event bodies cannot become observed evidence', () => {
  const complete = JSON.stringify(netlog());
  for (const input of [
    complete.replace('"source":', 'bad "source":'),
    complete.slice(0, complete.indexOf('"params"') + 10),
    '{"constants":',
  ]) {
    assert.throws(() => projectChromiumNetworkCapture(input), /Invalid Chromium network capture/);
  }
});

test('process log retains known Mojo codes without descriptions or raw log data', () => {
  const codes = [
    'MISALIGNED_OBJECT',
    'ILLEGAL_MEMORY_RANGE',
    'UNEXPECTED_STRUCT_HEADER',
    'UNEXPECTED_ARRAY_HEADER',
    'ILLEGAL_HANDLE',
    'UNEXPECTED_INVALID_HANDLE',
    'ILLEGAL_POINTER',
    'UNEXPECTED_NULL_POINTER',
    'ILLEGAL_INTERFACE_ID',
    'UNEXPECTED_INVALID_INTERFACE_ID',
    'MESSAGE_HEADER_INVALID_FLAGS',
    'MESSAGE_HEADER_MISSING_REQUEST_ID',
    'MESSAGE_HEADER_UNKNOWN_METHOD',
    'DIFFERENT_SIZED_ARRAYS_IN_MAP',
    'UNKNOWN_UNION_TAG',
    'UNKNOWN_ENUM_VALUE',
    'DESERIALIZATION_FAILED',
    'MAX_RECURSION_DEPTH',
  ].map((name) => `VALIDATION_ERROR_${name}`);
  const header = '[21:34:1017/093012.123456:ERROR:validation_errors.cc(136)] ';
  const secret = 'Authorization: Bearer private https://user:secret@private.invalid/?token=secret';
  const result = projectChromiumProcessLog(
    codes
      .flatMap((code) => [
        `${header}Invalid message: ${code}`,
        `${header.replace('validation_errors.cc(136)', 'mojo/public/cpp/bindings/lib/validation_errors.cc:125')}Invalid message: ${code} (${secret})`,
      ])
      .join('\r\n')
  );
  assert.deepEqual(result, {
    state: 'observed',
    networkServiceRestarts: [],
    validationErrors: codes.flatMap((code) => [
      { processId: 21, threadId: 34, time: '1017/093012.123456', code },
      { processId: 21, threadId: 34, time: '1017/093012.123456', code },
    ]),
  });
  assert.doesNotMatch(JSON.stringify(result), /private|secret|Authorization|description|token/);
});

test('process log rejects unknown codes, malformed metadata and validation lookalikes', () => {
  const line =
    '[21:34:1017/093012.123456:ERROR:validation_errors.cc:136] Invalid message: VALIDATION_ERROR_ILLEGAL_POINTER';
  for (const invalid of [
    line.replace('ILLEGAL_POINTER', 'NONE'),
    line.replace('ILLEGAL_POINTER', 'FUTURE_PRIVATE_CODE'),
    line + '_PRIVATE',
    line + ' private',
    line + ' (unfinished',
    'private ' + line,
    line.replace('Invalid message:', 'Other message:'),
    line.replace('ERROR:', 'WARNING:'),
    line.replace('validation_errors.cc', 'other.cc'),
    line.replace('validation_errors.cc', 'private/validation_errors.cc'),
    line.replace('[21:', '[9007199254740992:'),
    line.replace(':34:', ':9007199254740992:'),
    line.replace('[21:', '[0:'),
    line.replace(':34:', ':0:'),
    line.replace('093012.123456', 'bad-time'),
    line.replace(':136]', ':bad]'),
  ]) {
    assert.deepEqual(projectChromiumProcessLog(invalid), {
      state: 'observed',
      networkServiceRestarts: [],
      validationErrors: [],
    });
  }
});
