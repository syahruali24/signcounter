// Optional Cloudflare Worker proxy: keeps the Sign-Speak key server-side.
// Deploy: wrangler deploy worker.js, then `wrangler secret put SIGN_SPEAK_API_KEY`
// (use a PUBLIC/inference key). Paste the worker URL into SignCounter settings.
export default {
  async fetch(req, env) {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (req.method !== 'POST') return new Response('POST only', { status: 405, headers: cors });
    const body = await req.text();
    if (body.length > 40 * 1024 * 1024) return new Response('Clip too large', { status: 413, headers: cors });
    const upstream = await fetch('https://api.sign-speak.com/recognize-sign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-api-key': env.SIGN_SPEAK_API_KEY },
      body,
    });
    return new Response(await upstream.text(), {
      status: upstream.status,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  },
};
