/** Exercise the GitHub transport boundary with a local signing key and isolated responses. */
import { generateKeyPairSync, verify } from 'node:crypto';

import { expect, it, vi } from 'vitest';

import { GitHubAppCatalog } from '../../../src/infrastructure/projectGitHub/GitHubAppCatalog.js';
import { readGitHubAppCredentials } from '../../../src/infrastructure/projectGitHub/githubAppCredentials.js';
import { loadEnv } from '../../../src/plugins/env.js';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const credentials = {
  key: privateKey,
  clientId: 'unit-client',
  tenants: new Map([['company', ['11']]]),
};
const selected = {
  installationId: '11',
  repositoryId: '24',
  branch: 'release/current',
  expectedRevision: 0,
};
const repo = { id: 24, full_name: 'company/data', default_branch: 'main' };

it('refuses to expose the same installation to two tenants', () => {
  const env = loadEnv({
    DVT_GITHUB_APP_CLIENT_ID: 'client',
    DVT_GITHUB_APP_PRIVATE_KEY_FILE: process.execPath,
    DVT_GITHUB_APP_TENANT_INSTALLATIONS: JSON.stringify({ one: ['11'], two: ['11'] }),
  });
  expect(() => readGitHubAppCredentials(env)).toThrow('single tenant');
});

it('signs an App JWT, verifies the repository with an ID-restricted token, and reads the exact branch', async () => {
  const http = vi.fn<typeof globalThis.fetch>();
  http.mockResolvedValueOnce(globalThis.Response.json({ token: 'fixture-token' }));
  http.mockResolvedValueOnce(globalThis.Response.json({ repositories: [repo], total_count: 1 }));
  http.mockResolvedValueOnce(globalThis.Response.json({ name: selected.branch }));
  const catalog = new GitHubAppCatalog(credentials, http);
  await expect(catalog.verify('company', selected)).resolves.toEqual({
    installationId: '11',
    repositoryId: '24',
    branch: selected.branch,
    fullName: 'company/data',
  });
  const [url, request] = http.mock.calls[0]!;
  expect(url).toBe('https://api.github.com/app/installations/11/access_tokens');
  expect(JSON.parse(String(request?.body))).toEqual({
    permissions: { contents: 'read' },
    repository_ids: [24],
  });
  const [header, payload, signature] = new globalThis.Headers(request?.headers)
    .get('Authorization')!
    .replace('Bearer ', '')
    .split('.');
  expect(
    verify(
      'RSA-SHA256',
      Buffer.from(header + '.' + payload),
      publicKey,
      Buffer.from(signature!, 'base64url')
    )
  ).toBe(true);
  expect(JSON.parse(Buffer.from(payload!, 'base64url').toString())).toMatchObject({
    iss: 'unit-client',
  });
  expect(http.mock.calls[2]![0]).toBe(
    'https://api.github.com/repos/company/data/branches/release%2Fcurrent'
  );
});

it('rejects unconfigured tenants and foreign installation identifiers before transport', async () => {
  const http = vi.fn<typeof globalThis.fetch>();
  const catalog = new GitHubAppCatalog(credentials, http);
  await expect(catalog.list('other', '11', 1)).rejects.toMatchObject({
    reason: 'github_not_configured',
  });
  await expect(catalog.list('company', '22', 1)).rejects.toMatchObject({
    reason: 'project_forbidden',
  });
  expect(http).not.toHaveBeenCalled();
});

it('rejects a GitHub response outside the requested repository and never reads its branch', async () => {
  const http = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(globalThis.Response.json({ token: 'fixture' }))
    .mockResolvedValueOnce(
      globalThis.Response.json({ total_count: 1, repositories: [{ ...repo, id: 98 }] })
    );
  await expect(
    new GitHubAppCatalog(credentials, http).verify('company', selected)
  ).rejects.toMatchObject({ reason: 'github_target_unavailable' });
  expect(http).toHaveBeenCalledTimes(2);
});

it('paginates the authorized installation and omits the installation token from results', async () => {
  const http = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(globalThis.Response.json({ token: 'fixture' }))
    .mockResolvedValueOnce(globalThis.Response.json({ total_count: 101, repositories: [repo] }));
  await expect(new GitHubAppCatalog(credentials, http).list('company', '11', 2)).resolves.toEqual({
    repositories: [{ id: '24', fullName: 'company/data', defaultBranch: 'main' }],
    nextPage: 3,
  });
  expect(http.mock.calls[1]![0]).toBe(
    'https://api.github.com/installation/repositories?per_page=50&page=2'
  );
});

it('returns a sanitized error when GitHub revokes access', async () => {
  const http = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValue(new globalThis.Response('sensitive provider payload', { status: 404 }));
  await expect(new GitHubAppCatalog(credentials, http).verify('company', selected)).rejects.toThrow(
    'github_target_unavailable'
  );
});
