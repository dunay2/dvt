/** Observe protected browser requests and the terminal state of a file-authoritative dbt run. */
import { APPLICATION_LANGUAGE_STORAGE_KEY } from '../../../src/app/stores/applicationLanguageStore';
import { readLiveRunSnapshot, visitWithLiveWorkspaceSession } from '../liveProtectedRuntime';

export type ObservedRequest = {
  method: string;
  url: string;
  status?: number;
  responseBody?: string;
};

type LiveRunSnapshot = Readonly<{
  runId: string;
  status: string;
  provenance?: Readonly<{
    persistedPlan?: Readonly<{ sourceRef?: string }>;
  }>;
}>;

export type LiveRunEvents = Readonly<{
  items?: ReadonlyArray<Readonly<{ eventType?: string; stepId?: string }>>;
}>;

export function waitForCompletedDbtRun(
  runId: string,
  attempt = 0
): Cypress.Chainable<LiveRunSnapshot> {
  return readLiveRunSnapshot(runId).then((response) => {
    expect(response.status).to.equal(200);
    const snapshot = response.body as LiveRunSnapshot;
    const status = snapshot.status.toLowerCase();

    if (status === 'completed') {
      return cy.wrap(snapshot, { log: false });
    }
    if (status === 'failed') {
      throw new Error(`Live dbt run ${runId} failed before completion.`);
    }
    if (attempt >= 120) {
      throw new Error(`Timed out waiting for live dbt run ${runId} to complete.`);
    }

    return cy.wait(500).then(() => waitForCompletedDbtRun(runId, attempt + 1));
  });
}

export function visitObservedDbtProject(
  projectRoot: string,
  canvasId: string,
  observedRequests: ObservedRequest[]
): void {
  cy.viewport(1500, 900);
  visitWithLiveWorkspaceSession(
    `/canvas?${new URLSearchParams({ authority: 'dbt-project-files', canvasId, projectRoot })}`,
    {
      onBeforeLoad(window) {
        window.localStorage.setItem(
          APPLICATION_LANGUAGE_STORAGE_KEY,
          JSON.stringify({ state: { language: 'en' }, version: 0 })
        );
        const originalFetch = window.fetch.bind(window);
        window.fetch = (input, init) => {
          const request = input instanceof window.Request ? input : undefined;
          const observation: ObservedRequest = {
            method: (init?.method ?? request?.method ?? 'GET').toUpperCase(),
            url: typeof input === 'string' ? input : (request?.url ?? input.toString()),
          };
          observedRequests.push(observation);
          return originalFetch(input, init).then(async (response) => {
            observation.status = response.status;
            if (!response.ok) observation.responseBody = await response.clone().text();
            return response;
          });
        };
      },
    }
  );
}
