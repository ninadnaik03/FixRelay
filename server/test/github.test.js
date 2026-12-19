import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseCommit, verifyCommit } from '../src/services/github.js';

const sha = 'a'.repeat(40);
afterEach(() => vi.unstubAllGlobals());

describe('bounded GitHub verification', () => {
  it('stores bounded files and patches only for a matching SHA', () => {
    const body = { sha, html_url: 'https://github.com/example/repo/commit/a', commit: { message: 'x'.repeat(400) }, files: Array.from({ length: 31 }, (_, index) => ({ filename: `src/${index}.js`, status: 'modified', additions: 1, deletions: 2, patch: index ? undefined : 'x'.repeat(2500) })) };
    const result = parseCommit(body, sha);
    expect(result.files).toHaveLength(30);
    expect(result.filesTruncated).toBe(true);
    expect(result.files[0].patch).toHaveLength(2000);
    expect(result.files[0].patchTruncated).toBe(true);
    expect(result.files[1].patchAvailable).toBe(false);
    expect(parseCommit(body, 'b'.repeat(40)).status).toBe('unverified');
  });

  it('exposes missing commits, rate limits and network errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({ status: 404 }).mockResolvedValueOnce({ status: 429 }).mockRejectedValueOnce(new Error('offline')));
    const input = { owner: 'example', repo: 'repo', sha };
    expect((await verifyCommit(input)).status).toBe('not_found');
    expect((await verifyCommit(input)).status).toBe('rate_limited');
    expect((await verifyCommit(input)).status).toBe('network_error');
  });

  it('caps an oversized GitHub response before parsing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('x'.repeat(2 * 1024 * 1024 + 1))));
    expect((await verifyCommit({ owner: 'example', repo: 'repo', sha })).status).toBe('response_too_large');
  });
});
