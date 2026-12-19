export function parseCommit(body, sha) {
  if (typeof body?.sha !== 'string' || body.sha.toLowerCase() !== sha.toLowerCase()) return { status: 'unverified' };
  const files = (Array.isArray(body.files) ? body.files : []).slice(0, 30).map((file) => ({
    filename: String(file.filename || '').slice(0, 300), status: String(file.status || '').slice(0, 30), additions: Number.isFinite(file.additions) ? file.additions : 0, deletions: Number.isFinite(file.deletions) ? file.deletions : 0,
    patch: typeof file.patch === 'string' ? file.patch.slice(0, 2000) : null, patchAvailable: typeof file.patch === 'string', patchTruncated: typeof file.patch === 'string' && file.patch.length > 2000
  }));
  return { status: 'verified', url: body.html_url, message: String(body.commit?.message || '').slice(0, 300), committedAt: body.commit?.committer?.date || null, files, filesTruncated: (body.files?.length || 0) > files.length };
}

async function boundedJson(response) {
  const maxBytes = 2 * 1024 * 1024;
  if (Number(response.headers?.get('content-length')) > maxBytes) {
    await response.body?.cancel();
    return null;
  }
  if (!response.body) return response.json();
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) { await reader.cancel(); return null; }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(Buffer.concat(chunks, size).toString('utf8'));
}

export async function verifyCommit({ owner, repo, sha }) {
  try {
    const response = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${sha}`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'FixRelay' }, signal: AbortSignal.timeout(5000) });
    if (response.status === 404) return { status: 'not_found' };
    if (response.status === 429 || (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0')) return { status: 'rate_limited' };
    if (!response.ok) return { status: 'upstream_error', httpStatus: response.status };
    const body = await boundedJson(response);
    return body === null ? { status: 'response_too_large' } : parseCommit(body, sha);
  } catch { return { status: 'network_error' }; }
}
