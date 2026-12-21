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

function attemptIdentity(address: string, key: string): string {
  return sha256HexUtf8(jcsCanonicalize([address, key]));
}

function requirePendingKey(address: string, key: string | null, retryOf: string): string {
  if (key && attemptIdentity(address, key) === retryOf) return key;
  throw new Error(
    getApplicationLanguage() === 'es'
      ? 'El intento ya no está disponible en esta pestaña. Revisa Ejecuciones antes de iniciar otro.'
      : 'This attempt is no longer available in this tab. Check Runs before starting another.'
  );
}

export function retainStartRunRequestKey(
  request: Readonly<Record<string, unknown>>,
  retryOf?: string
) {
  const address = startRunStorageAddress(request);
  const storage = globalThis.sessionStorage;
  const stored = storage.getItem(address);
  const key =
    retryOf === undefined
      ? (stored ?? createBrowserIdempotencyKey('start-run'))
      : requirePendingKey(address, stored, retryOf);
  if (stored === null) storage.setItem(address, key);
  return {
    key,
    attemptId: retryOf ?? attemptIdentity(address, key),
    release: () => {
      if (storage.getItem(address) === key) storage.removeItem(address);
    },
  };
}
