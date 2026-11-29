/** Read deployment-owned tenant installations and issue short-lived GitHub App JWTs. */
import { createPrivateKey, createSign, type KeyObject } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isAbsolute } from 'node:path';

import { isGitHubId } from '@dvt/contracts';
import { z } from 'zod';

import type { Env } from '../../plugins/env.js';

export type GitHubAppCredentials = Readonly<{
  clientId: string;
  key: KeyObject;
  tenants: ReadonlyMap<string, readonly string[]>;
}>;

export function readGitHubAppCredentials(env: Env): GitHubAppCredentials | undefined {
  const {
    DVT_GITHUB_APP_CLIENT_ID: clientId,
    DVT_GITHUB_APP_PRIVATE_KEY_FILE: file,
    DVT_GITHUB_APP_TENANT_INSTALLATIONS: bindings,
  } = env;
  if (!clientId) return undefined;
  if (!file) return undefined;
  if (!bindings) return undefined;
  if (!isAbsolute(file))
    throw new Error('The GitHub App private key must be an absolute file path.');
  const tenants = readTenantInstallations(bindings);
  const key = createPrivateKey(readFileSync(file));
  if (key.asymmetricKeyType !== 'rsa')
    throw new Error('The GitHub App requires an RSA private key.');
  return { clientId, key, tenants };
}

function readTenantInstallations(bindings: string): Map<string, readonly string[]> {
  let tenants: Map<string, readonly string[]>;
  try {
    const parsed = z
      .record(z.string().min(1), z.array(z.string().refine(isGitHubId)).nonempty())
      .parse(JSON.parse(bindings));
    tenants = new Map(Object.entries(parsed));
  } catch {
    throw new Error('Invalid GitHub App tenant installation bindings.');
  }
  const all = [...tenants.values()].flat();
  if (new Set(all).size !== all.length)
    throw new Error('Each GitHub App installation must belong to a single tenant.');
  return tenants;
}

export function appJwt(credentials: GitHubAppCredentials): string {
  const now = Math.floor(Date.now() / 1000);
  const encode = (object: object): string =>
    Buffer.from(JSON.stringify(object)).toString('base64url');
  const body = [
    encode({ alg: 'RS256', typ: 'JWT' }),
    encode({ iss: credentials.clientId, iat: now - 60, exp: now + 540 }),
  ].join('.');
  const signature = createSign('RSA-SHA256').update(body).sign(credentials.key, 'base64url');
  return body + '.' + signature;
}
