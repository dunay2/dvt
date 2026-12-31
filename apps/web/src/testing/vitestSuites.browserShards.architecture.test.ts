// @vitest-environment node
/** @ownedConcern Preserve complete browser evidence across bounded CI shards. */
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  WEB_CYPRESS_SPECS,
  resolveWebCypressChangedPlan,
  selectWebCypressShard,
  type WebCypressCommand,
} from '../../cypress.changed';
import { buildLocalLiveCommands } from '../../cypress.commands';
import { main } from '../../scripts/run-vitest-changed-suites';
import { parseChangedSuiteArgs } from '../../scripts/changed-suite-args';

vi.mock('../../scripts/changed-suite-impact', () => ({ readWebVitestImpactWitness: () => null }));
vi.mock('node:child_process', async (original) => ({
  ...(await original<typeof import('node:child_process')>()),
  spawnSync: vi.fn(() => ({ status: 0 })),
}));
vi.mock('../../scripts/web-evidence-environment', () => ({
  resolveWebEvidenceEnvironment: vi.fn((_commands, env) => env),
}));
vi.mock('node:fs', async (original) => ({
  ...(await original<typeof import('node:fs')>()),
  appendFileSync: vi.fn(),
  existsSync: vi.fn(() => true),
}));

afterEach(() => {
  vi.clearAllMocks();
  vi.mocked(existsSync).mockImplementation(() => true);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe.each([
  ['available', 3],
  ['available', 6],
  ['controlled', 3],
  ['controlled', 6],
] as const)('%s browser partition into %s', (capability, count) => {
  const command = resolveWebCypressChangedPlan([], true).commands.find(
    (entry) => entry.capability === capability
  )!;
  const selectors = ['--phase=browser', `--browser-capability=${capability}`];

  const indices = Array.from({ length: count }, (_, index) => index + 1);

  // Changing hosted parallelism must neither omit a consumer nor run one twice.
  it('executes the complete catalog exactly once across ordered nonempty shards', () => {
    const shards = indices.map((index) => selectWebCypressShard(command, { index, count }));
    const union = shards.flatMap((shard) => shard?.specPaths ?? []);
    expect([...union].sort()).toEqual([...WEB_CYPRESS_SPECS[capability]].sort());
    expect(new Set(union).size).toBe(union.length);
    const sizes = shards.map((shard) => shard?.specPaths.length ?? 0);
    expect(Math.min(...sizes)).toBeGreaterThan(0);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    for (const [index, shard] of shards.entries()) {
      if (!shard) throw new Error('The complete catalog must fill every browser shard.');
      expect(shard.specPaths).toEqual(command.specPaths.filter((_, i) => i % count === index));
      expect(shard.command).toBe(
        capability === 'controlled'
          ? `pnpm run test:e2e:native --browser chrome --spec ${shard.specPaths.map((path) => path.slice('apps/web/'.length)).join(',')}`
          : `pnpm run test:e2e:selected-closure:live --spec ${shard.specPaths.join(',')}`
      );
      expect(shard.env).toEqual(command.env);
      expect(shard.capability).toBe(capability);
    }
  });

  it.each([0, count + 1, -1, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1])(
    'rejects invalid shard index %s',
    (index) => {
      expect(() => selectWebCypressShard(command, { index, count })).toThrow(/shard/i);
    }
  );

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1])(
    'rejects invalid shard count %s',
    (invalidCount) => {
      expect(() => selectWebCypressShard(command, { index: 1, count: invalidCount })).toThrow(
        /shard/i
      );
    }
  );

  it('rejects an empty source request instead of reporting success', () => {
    expect(() => selectWebCypressShard({ ...command, specPaths: [] }, { index: 1, count })).toThrow(
      /empty/i
    );
  });

  it.each(indices)('plans and executes exactly shard %s', (index) => {
    const args = [
      ...selectors,
      `--browser-shard=${index}/${count}`,
      '--full',
      '--files',
      'README.md',
    ];
    const output = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    main(['--plan', ...args]);
    const plan = JSON.parse(String(output.mock.calls[0]![0]));
    expect(plan.browserCommands).toEqual([selectWebCypressShard(command, { index, count })]);
    expect(spawnSync).not.toHaveBeenCalled();
    main(args);
    expect(spawnSync).toHaveBeenCalledTimes(1);
    expect(spawnSync).toHaveBeenCalledWith(
      plan.browserCommands[0].command,
      expect.objectContaining({ env: expect.objectContaining(command.env) })
    );
    expect(parseChangedSuiteArgs(args).browserShard).toEqual({ index, count });
  });

  it.each([
    [...selectors, '--browser-shard=0/3'],
    [...selectors, '--browser-shard=4/3'],
    [...selectors, '--browser-shard=1/0'],
    [...selectors, '--browser-shard=1/9007199254740992'],
    [...selectors, '--browser-shard=7/6'],
    [...selectors, '--browser-shard=1/06'],
    [...selectors, '--browser-shard=01/3'],
    [...selectors, '--browser-shard=1/3', '--browser-shard=2/3'],
  ])('rejects malformed selectors %s', (...args) => {
    expect(() => parseChangedSuiteArgs(args)).toThrow();
  });

  it('validates consumers excluded from the shard before planning or executing', () => {
    const excluded = WEB_CYPRESS_SPECS[capability][1];
    if (!excluded) throw new Error('The browser catalog must cover multiple shards.');
    vi.mocked(existsSync).mockImplementation(
      (path) => !String(path).replaceAll('\\', '/').endsWith(excluded)
    );
    for (const plan of [[], ['--plan']]) {
      expect(() =>
        main([...plan, ...selectors, '--browser-shard=1/3', '--full', '--files', 'README.md'])
      ).toThrow(/existing consumer/);
    }
    expect(spawnSync).not.toHaveBeenCalled();
  });

  it.each([
    ['apps/web/cypress/e2e/unknown.cy.ts', /not admitted/],
    [
      'apps/web/cypress/e2e/canvas/canvas-node-data-actions.cy.ts',
      /Retired browser evidence must remain absent/,
    ],
  ] as const)('rejects invalid consumer %s before shard filtering', (path, error) => {
    for (const plan of [[], ['--plan']]) {
      expect(() => main([...plan, ...selectors, '--browser-shard=3/3', '--files', path])).toThrow(
        error
      );
    }
    expect(spawnSync).not.toHaveBeenCalled();
  });

  it('does not allocate a browser when the complete plan has no browser obligation', () => {
    main([...selectors, '--browser-shard=1/3', '--files', 'README.md']);
    expect(spawnSync).not.toHaveBeenCalled();
  });
});

it('preserves explicit unpartitioned policy requests', () => {
  for (const command of resolveWebCypressChangedPlan([], true).commands) {
    expect(selectWebCypressShard(command)).toBe(command);
  }
});

it.each([1, 2, WEB_CYPRESS_SPECS.controlled.length])(
  'executes all %s local controlled consumers through one native browser command',
  (count) => {
    const files = WEB_CYPRESS_SPECS.controlled.slice(0, count);
    const command = resolveWebCypressChangedPlan(files).commands[0]!;
    const batches = [1, 2, 3]
      .map((index) => selectWebCypressShard(command, { index, count: 3 }))
      .filter((entry) => entry !== undefined);
    const batchArguments = batches.map(
      (entry) =>
        `--spec-batch ${entry.specPaths.map((path) => path.slice('apps/web/'.length)).join(',')}`
    );
    const expected =
      count === 1
        ? command
        : {
            ...command,
            command: `pnpm run test:e2e:native --browser chrome ${batchArguments.join(' ')}`,
          };
    const output = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    main(['--plan', '--files', ...files]);
    const plan = JSON.parse(String(output.mock.calls[0]![0]));
    expect(plan.browserCommands).toEqual([expected]);
    expect(spawnSync).not.toHaveBeenCalled();
    main(['--files', ...files]);
    const executed = vi
      .mocked(spawnSync)
      .mock.calls.filter(
        ([command]) =>
          typeof command === 'string' && command.startsWith('pnpm run test:e2e:native ')
      );
    expect(executed.map(([command]) => command)).toEqual([expected.command]);
    expect(batches.flatMap((entry) => entry.specPaths)).toHaveLength(files.length);
    expect(new Set(batches.flatMap((entry) => entry.specPaths))).toEqual(new Set(files));
  }
);

it('preserves an explicit unsharded controlled browser request', () => {
  const files = WEB_CYPRESS_SPECS.controlled;
  const command = resolveWebCypressChangedPlan(files).commands[0]!;
  const output = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  const args = ['--phase=browser', '--browser-capability=controlled', '--files', ...files];
  main(['--plan', ...args]);
  expect(JSON.parse(String(output.mock.calls[0]![0])).browserCommands).toEqual([command]);
  main(args);
  expect(spawnSync).toHaveBeenCalledExactlyOnceWith(
    command.command,
    expect.objectContaining({ env: expect.objectContaining(command.env) })
  );
});

it('preserves the other local capability commands', () => {
  const output = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  main(['--plan', '--files', 'apps/web/cypress.config.ts']);
  const plan: { browserCommands: WebCypressCommand[] } = JSON.parse(
    String(output.mock.calls[0]![0])
  );
  expect(plan.browserCommands.filter((entry) => entry.capability !== 'controlled')).toEqual(
    resolveWebCypressChangedPlan(['apps/web/cypress.config.ts']).commands.filter(
      (entry) => entry.capability !== 'controlled'
    )
  );
});

it.each([1, 2, WEB_CYPRESS_SPECS.available.length])(
  'splits %s admitted LIVE files into independent local progress commands',
  (size) => {
    for (const key of ['CI', 'GITHUB_ACTIONS', 'DVT_CI']) vi.stubEnv(key, undefined);
    const files = WEB_CYPRESS_SPECS.available.slice(0, size);
    const command = resolveWebCypressChangedPlan(files).commands[0]!;
    const count = Math.min(6, size);
    const selected = { ...command, specPaths: files };
    const expected = Array.from({ length: count }, (_, index) =>
      selectWebCypressShard(selected, { count, index: index + 1 })
    );
    const groups = buildLocalLiveCommands(selected);
    expect(groups).toEqual(expected);
    const assigned = groups.flatMap((entry) => entry.specPaths);
    expect(assigned).toHaveLength(size);
    expect(new Set(assigned)).toEqual(new Set(files));
  }
);

it('plans complete local provider leases after admitting every capability', () => {
  for (const key of ['CI', 'GITHUB_ACTIONS', 'DVT_CI']) vi.stubEnv(key, undefined);
  const files = ['apps/web/cypress.config.ts'];
  const output = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  main(['--plan', '--files', ...files], true);
  const plan: { browserCommands: WebCypressCommand[] } = JSON.parse(
    String(output.mock.calls[0]![0])
  );
  const complete = resolveWebCypressChangedPlan(files).commands;
  expect(plan.browserCommands.filter((entry) => entry.capability === 'available')).toEqual(
    buildLocalLiveCommands(complete[1]!)
  );
  expect(plan.browserCommands.at(-1)).toEqual(complete[2]);
  expect(plan.browserCommands[0]?.specPaths).toEqual(complete[0]?.specPaths);
  expect(spawnSync).not.toHaveBeenCalled();
});

it('preserves explicit browser requests and hosted execution when progress is requested', () => {
  const files = WEB_CYPRESS_SPECS.available;
  const command = resolveWebCypressChangedPlan(files).commands[0]!;
  const output = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  main(['--plan', '--phase=browser', '--files', ...files], true);
  expect(JSON.parse(String(output.mock.calls[0]![0])).browserCommands).toEqual([command]);
  output.mockClear();
  vi.stubEnv('CI', 'true');
  main(['--plan', '--files', ...files], true);
  expect(JSON.parse(String(output.mock.calls[0]![0])).browserCommands).toEqual([command]);
});

it('rejects unavailable and empty available partitions', () => {
  const commands = resolveWebCypressChangedPlan([], true).commands;
  const unavailable = commands.find((command) => command.capability === 'unavailable')!;
  const available = commands.find((command) => command.capability === 'available')!;
  expect(() => selectWebCypressShard(unavailable, { index: 1, count: 3 })).toThrow(/capability/);
  expect(() =>
    selectWebCypressShard(
      { ...available, specPaths: available.specPaths.slice(0, 1) },
      { index: 3, count: 3 }
    )
  ).toThrow(/empty/i);
});

it.each([
  ['--phase=vitest', '--browser-shard=1/3'],
  ['--phase=browser', '--browser-capability=unavailable', '--browser-shard=1/3'],
  ['--phase=browser', '--browser-shard=1/3'],
])('rejects incompatible selectors %s', (...args) => {
  expect(() => parseChangedSuiteArgs(args)).toThrow();
});

it.each([
  [1, 3],
  [2, 3],
  [1, 6],
  [2, 6],
  [6, 6],
])(
  'covers %s changed controlled specs across %s partitions without empty browser execution',
  (count, partitions) => {
    const files = WEB_CYPRESS_SPECS.controlled.slice(0, count);
    const selected = resolveWebCypressChangedPlan(files).commands[0]!;
    const output = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    const assigned: string[] = [];
    vi.stubEnv('GITHUB_OUTPUT', 'controlled-shard-output');
    for (const index of Array.from({ length: partitions }, (_, index) => index + 1)) {
      vi.clearAllMocks();
      const args = [
        '--phase=browser',
        '--browser-capability=controlled',
        `--browser-shard=${index}/${partitions}`,
        '--files',
        ...files,
      ];
      main(['--plan', ...args]);
      const plan: { browserCommands: WebCypressCommand[] } = JSON.parse(
        String(output.mock.calls[0]![0])
      );
      const shard = selectWebCypressShard(selected, { index, count: partitions });
      expect(plan.browserCommands).toEqual(shard ? [shard] : []);
      expect(appendFileSync).toHaveBeenCalledWith(
        'controlled-shard-output',
        `vitest_required=false\nbrowser_required=${index <= count}\nprovider_required=false\n`
      );
      expect(spawnSync).not.toHaveBeenCalled();
      main(args);
      expect(spawnSync).toHaveBeenCalledTimes(index <= count ? 1 : 0);
      assigned.push(...plan.browserCommands.flatMap((command) => command.specPaths));
    }
    expect(assigned).toEqual(files);
    expect(new Set(assigned).size).toBe(files.length);
  }
);

it('rejects a missing controlled consumer even when its requested partition is unassigned', () => {
  const selected = WEB_CYPRESS_SPECS.controlled[0]!;
  vi.mocked(existsSync).mockImplementation(
    (path) => !String(path).replaceAll('\\', '/').endsWith(selected)
  );
  vi.stubEnv('GITHUB_OUTPUT', 'controlled-shard-output');
  for (const plan of [[], ['--plan']]) {
    expect(() =>
      main([
        ...plan,
        '--phase=browser',
        '--browser-capability=controlled',
        '--browser-shard=3/3',
        '--files',
        selected,
      ])
    ).toThrow(/existing consumer/);
  }
  expect(spawnSync).not.toHaveBeenCalled();
  expect(appendFileSync).not.toHaveBeenCalled();
});
