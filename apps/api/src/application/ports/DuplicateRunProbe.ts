export const DUPLICATE_RUN_PROBE_KIND = {
  notFound: 'not_found',
  foundRun: 'found_run',
  foundIntent: 'found_intent',
  expiredIntent: 'expired_intent',
} as const;

export type DuplicateRunMatch = {
  readonly kind: Exclude<
    (typeof DUPLICATE_RUN_PROBE_KIND)[keyof typeof DUPLICATE_RUN_PROBE_KIND],
    typeof DUPLICATE_RUN_PROBE_KIND.notFound
  >;
  readonly runId: string;
};

export type DuplicateRunProbeResult =
  { readonly kind: typeof DUPLICATE_RUN_PROBE_KIND.notFound } | DuplicateRunMatch;

export interface DuplicateRunProbe {
  findExisting(tenantId: string, runId: string): Promise<DuplicateRunProbeResult>;
}
