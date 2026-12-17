// Optional Cloudflare Worker proxy: keeps the Sign-Speak key server-side.
// Deploy: wrangler deploy worker.js, then `wrangler secret put SIGN_SPEAK_API_KEY`
// (use a secret key). Paste the worker URL into SignCounter settings.
// Forwards POST (create translation) and GET /{id} (poll) to the v1 API.
export default {
  async fetch(req, env) {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const path = new URL(req.url).pathname.replace(/\/$/, '');
    const id = path.split('/').filter(Boolean).pop();
    let upstream;
    if (req.method === 'POST') {
      const body = await req.text();
      if (body.length > 40 * 1024 * 1024) return new Response('Clip too large', { status: 413, headers: cors });
      upstream = await fetch('https://api.sign-speak.com/v1/sign/translations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-API-Key': env.SIGN_SPEAK_API_KEY },
        body,
      });
    } else if (req.method === 'GET' && id) {
      upstream = await fetch('https://api.sign-speak.com/v1/sign/translations/' + encodeURIComponent(id), {
        headers: { 'X-API-Key': env.SIGN_SPEAK_API_KEY },
      });
    } else {
      return new Response('POST or GET /{id} only', { status: 405, headers: cors });
    }
    return new Response(await upstream.text(), {
      status: upstream.status,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  },
};
