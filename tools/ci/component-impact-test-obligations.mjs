/** Collect candidate test obligations and identify missing proof. */
export function checkedTests(paths, subject, state) {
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

export function includeUncertainImports(observations, state) {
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
