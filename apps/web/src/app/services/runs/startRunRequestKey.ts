/** Retain a pending StartRun key for one authenticated actor and request in the current tab. */
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';

import { getApplicationLanguage } from '../../stores/applicationLanguageStore';
import { useAuthorizationStore } from '../../stores/authorizationStore';
import { createBrowserIdempotencyKey } from '../idempotency/createBrowserIdempotencyKey';

function startRunStorageAddress(request: Readonly<Record<string, unknown>>): string {
  const { principalId, principalType } = useAuthorizationStore.getState();
  if (principalId === null || principalType === null) {
    throw new Error(
      getApplicationLanguage() === 'es'
        ? 'Inicia sesión antes de ejecutar.'
        : 'Sign in before starting a run.'
    );
  }
  const fingerprint = sha256HexUtf8(
    jcsCanonicalize({ actor: [principalType, principalId], request })
  );
  return `dvt:start-run:v2:${fingerprint}`;
}

export function retainStartRunRequestKey(request: Readonly<Record<string, unknown>>) {
  const address = startRunStorageAddress(request);
  const storage = globalThis.sessionStorage;
  const key = storage.getItem(address) ?? createBrowserIdempotencyKey('start-run');
  storage.setItem(address, key);
  return {
    key,
    release: () => {
      if (storage.getItem(address) === key) storage.removeItem(address);
    },
  };
}
