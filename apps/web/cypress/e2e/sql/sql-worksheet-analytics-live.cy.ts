/** Match the exact twenty analytical queries to newly prepared and reopened models in Chrome. */
import { analyticalExamples } from '../../support/analyticalWorksheetExamples';
import {
  openWorksheetProject,
  proveWorksheetExample,
} from '../../support/analyticalWorksheetJourney';
import { resetE2eApiStubs } from '../../support/e2eApiStub';
import { hasLiveProtectedRuntimeEnv } from '../../support/liveProtectedRuntime';

describe('PostgreSQL analytical worksheet to saved Flow models', () => {
  beforeEach(function () {
    if (!hasLiveProtectedRuntimeEnv()) this.skip();
    resetE2eApiStubs();
  });
  for (let offset = 0; offset < 20; offset += 4) {
    const cases = analyticalExamples.slice(offset, offset + 4);
    const title = cases.map((example) => example.id).join(' ');
    it('checks original data, prepared columns and stored models for ' + title, () => {
      expect(cases).to.have.length(4);
      openWorksheetProject('Analytics ' + cases[0]!.id).then((connectionId) => {
        for (const example of cases) cy.then(() => proveWorksheetExample(example, connectionId));
      });
    });
  }
});
