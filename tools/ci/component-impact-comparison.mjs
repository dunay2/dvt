/** Compare observed contract consumers with current architectural ownership. */
const dependencyTypes = new Set(['depends_on', 'consumes', 'reads']);

function observedConsumers(observations) {
  const paths = new Map();
  for (const { revision, consumers } of observations) {
    for (const { path, symbols } of consumers) {
      const row = paths.get(path) ?? { path, revisions: new Set(), symbols: new Set() };
      row.revisions.add(revision);
      for (const symbol of symbols) row.symbols.add(symbol);
      paths.set(path, row);
    }
  }
  return [...paths.values()].map(({ path, revisions, symbols }) => ({
    path,
    revisions: [...revisions],
    symbols: [...symbols].sort(),
  }));
}

function checkedTests(paths, subject, state) {
  const tests = [...new Set(paths)];
  if (!tests.length) state.findings.push({ code: 'missing-test-binding', subject });
  for (const path of tests) {
    if (!state.candidatePaths.has(path))
      state.findings.push({ code: 'missing-test', subject, path });
    else if (!state.admittedTests.has(path))
      state.findings.push({ code: 'uncollected-test', subject, path });
    else state.requiredTests.add(path);
  }
}

function inspectConsumer(consumer, authority, dependencies, state) {
  const { path } = consumer;
  if (/\.(?:test|spec|cy)\.[cm]?[jt]sx?$/u.test(path)) {
    checkedTests([path], path, state);
    return { ...consumer, role: 'test', tests: [path] };
  }
  const support = /(?:^|\/)(?:test|tests|cypress)\/|\.test-support\./u.test(path);
  const bindings = authority.bindings.filter(
    (binding) => binding.path === path && (support || binding.role !== 'verifies')
  );
  const owners = [...new Set(bindings.map((binding) => binding.owner))];
  if (owners.length !== 1) {
    state.findings.push({ code: 'unresolved-owner', path, owners });
    return { ...consumer, role: support ? 'test-support' : 'consumer', owners };
  }
  const [owner] = owners;
  const tests = [...new Set(bindings.flatMap((binding) => binding.tests))].sort();
  checkedTests(tests, path, state);
  if (support) {
    return { ...consumer, role: 'test-support', owner, tests };
  }
  const relationId = implementedDependency(consumer, owner, dependencies, state);
  return { ...consumer, role: 'consumer', owner, relationId, tests };
}

function implementedDependency(consumer, owner, dependencies, state) {
  if (consumer.revisions.includes(state.head)) state.observedOwners.add(owner);
  const relation = dependencies.find(
    (edge) => edge.owner === owner && edge.status === 'implemented'
  );
  if (!relation) state.findings.push({ code: 'unverified-dependency', path: consumer.path, owner });
  return relation?.id ?? null;
}

function inspectProvider(contractPath, providers, state) {
  if (providers.length !== 1)
    state.findings.push({ code: 'unresolved-provider', path: contractPath });
  if (!state.candidatePaths.has(contractPath))
    state.findings.push({ code: 'removed-provider', path: contractPath });
  for (const provider of providers) checkedTests(provider.tests, provider.id, state);
}

function includeUncertainImports(observations, state) {
  const additionalTestReasons = [];
  for (const { revision, uncertainties } of observations) {
    for (const { path, reason } of uncertainties) {
      if (reason === 'opaque-import' && state.admittedTests.has(path)) {
        state.requiredTests.add(path);
        additionalTestReasons.push({ revision, path, reason });
      } else {
        state.findings.push({ code: 'incomplete-observation', revision, path, reason });
      }
    }
  }
  return additionalTestReasons;
}

export function compareContractImpact({
  contractPath,
  observations,
  authority,
  candidatePaths,
  admittedTests,
}) {
  const state = {
    candidatePaths,
    admittedTests,
    head: observations.at(-1).revision,
    findings: [],
    requiredTests: new Set(),
    observedOwners: new Set(),
  };
  const { providers } = authority;
  inspectProvider(contractPath, providers, state);
  const additionalTestReasons = includeUncertainImports(observations, state);
  const dependencies = authority.relations.filter((edge) => dependencyTypes.has(edge.type));
  const consumers = observedConsumers(observations).map((consumer) =>
    inspectConsumer(consumer, authority, dependencies, state)
  );
  for (const edge of dependencies) {
    if (edge.status === 'implemented' && !state.observedOwners.has(edge.owner)) {
      state.findings.push({
        code: 'unobserved-dependency',
        relationId: edge.id,
        owner: edge.owner,
      });
    }
  }
  return {
    mode: state.findings.length ? 'exhaustive' : 'add-required-tests',
    providers,
    consumers,
    requiredTests: [...state.requiredTests].sort(),
    additionalTestReasons,
    findings: state.findings,
  };
}
