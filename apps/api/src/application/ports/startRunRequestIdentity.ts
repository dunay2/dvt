/** Persist the immutable correlation between a request and its platform-generated Run ID. */
export interface StartRunRequestIdentityStore {
  bind(input: StartRunRequestIdentity): Promise<string | null>;
}

export interface StartRunRequestIdentity {
  readonly keyHash: string;
  readonly requestHash: string;
  readonly proposedRunId: string;
}
