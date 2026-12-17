// Local shim for @appdeploy/client so the Vite app can run outside AppDeploy hosting.
// Capture the real browser fetch before MileApp.jsx wraps window.fetch.
const nativeFetch = window.fetch.bind(window);

const request = async (method, path, body) => {
  const normalized = path.startsWith('/') ? path : '/' + path;
  const init = {
    method,
    headers: {},
  };
  if (body !== undefined && method !== 'GET' && method !== 'HEAD') {
    if (typeof body === 'string') {
      init.body = body;
      init.headers['content-type'] = 'application/json';
    } else {
      init.body = JSON.stringify(body);
      init.headers['content-type'] = 'application/json';
    }
  }
  const response = await nativeFetch(normalized, init);
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!response.ok) {
    const message =
      (data && typeof data === 'object' && (data.error || data.message)) ||
      `Request failed with status ${response.status}`;
    const err = new Error(message);
    err.response = { status: response.status, data };
    throw err;
  }
  return { status: response.status, data };
};

export const api = {
  get: path => request('GET', path),
  post: (path, body) => request('POST', path, body),
  put: (path, body) => request('PUT', path, body),
  patch: (path, body) => request('PATCH', path, body),
  delete: path => request('DELETE', path),
};

export const auth = {
  isSignedIn: () => true,
  signIn: async () => ({ userId: 'local-owner' }),
};

export const notifications = {
  subscribe: async () => ({ subscribed: true }),
};
