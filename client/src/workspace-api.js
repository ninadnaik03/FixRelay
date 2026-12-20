const apiRoot = import.meta.env.BASE_URL === '/' ? '/api' : import.meta.env.BASE_URL + 'api';
const publicWorkspace = import.meta.env.BASE_URL === '/fixrelay/';
let session;

async function request(path, options = {}) {
  const response = await fetch(apiRoot + path, { headers: { 'Content-Type': 'application/json' }, ...options });
  const isJson = response.headers.get('content-type')?.includes('json');
  const body = isJson ? await response.json() : await response.text();
  if (!response.ok) throw Object.assign(new Error(isJson ? body?.error?.message || 'Request failed: ' + response.status : 'Workspace API unavailable'), { status: response.status });
  if (!isJson && !path.endsWith('/export?format=markdown')) throw new Error('Workspace API unavailable');
  return body;
}

export async function api(path, options = {}) {
  // Share the first session request across parallel detail requests and Strict Mode mounts.
  if (publicWorkspace) {
    session ||= request('/session').catch((error) => { session = undefined; throw error; });
    await session;
  }
  try { return await request(path, options); }
  catch (error) { if (error.status === 401) session = undefined; throw error; }
}
