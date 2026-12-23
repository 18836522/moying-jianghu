// Freebuff Sites worker: serves the static Vite build from env.ASSETS.
// The APK and update manifest must never be served from a stale edge cache.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const fresh =
      url.pathname.endsWith('/moying-jianghu.apk') ||
      url.pathname.endsWith('/version.json');
    const response = await env.ASSETS.fetch(request);
    if (!fresh) return response;

    const headers = new Headers(response.headers);
    headers.set('Cache-Control', 'no-store, max-age=0');
    headers.delete('ETag');
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
};
