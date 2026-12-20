const apiRoot = import.meta.env.BASE_URL === '/' ? '/api' : import.meta.env.BASE_URL + 'api';

export async function api(path, options = {}) {
  const response = await fetch(apiRoot + path, { headers: { 'Content-Type': 'application/json' }, ...options });
  const isJson = response.headers.get('content-type')?.includes('json');
  const body = isJson ? await response.json() : await response.text();
  if (!response.ok) throw new Error(isJson ? body?.error?.message || 'Request failed: ' + response.status : 'Workspace API unavailable');
  if (!isJson && !path.endsWith('/export?format=markdown')) throw new Error('Workspace API unavailable');
  return body;
}
