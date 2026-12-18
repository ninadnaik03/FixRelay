export async function verifyCommit({ owner, repo, sha }) {
  try {
    const response = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${sha}`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'FixRelay' }, signal: AbortSignal.timeout(5000) });
    if (response.status === 404) return { status: 'not_found' };
    if (response.status === 429 || (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0')) return { status: 'rate_limited' };
    if (!response.ok) return { status: 'upstream_error', httpStatus: response.status };
    const body = await response.json();
    return { status: body.sha?.toLowerCase() === sha.toLowerCase() ? 'verified' : 'unverified', url: body.html_url };
  } catch { return { status: 'network_error' }; }
}
