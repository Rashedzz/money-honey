/**
 * Money-Honey Private Cloudflare Worker Proxy
 * Deploy free on Cloudflare Workers (workers.dev) in 2 minutes:
 *   1. Create Worker -> paste this file
 *   2. Add Environment Secret: GEMINI_API_KEY (from Google AI Studio)
 *   3. Paste your Worker URL (https://your-worker.workers.dev) in Money-Honey -> AI Brain / Settings
 *
 * Endpoints:
 *   GET  /dse -> Fetches official Dhaka Stock Exchange live prices directly from dsebd.org
 *   POST /ai  -> Calls Gemini 2.5 Flash securely with your server-side API key (never exposed in browser!)
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    // 1. Official Dhaka Stock Exchange Live Quote Proxy
    if (url.pathname === '/dse' && request.method === 'GET') {
      try {
        const upstream = await fetch('https://www.dsebd.org/latest_share_price_scroll_l.php', {
          headers: { 'User-Agent': 'MoneyHoneyWealthSuite/4.0' },
        });
        const html = await upstream.text();
        return new Response(html, {
          status: upstream.status,
          headers: {
            ...CORS_HEADERS,
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'public, max-age=30',
          },
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: String(err) }), {
          status: 502,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }
    }

    // 2. Secure Server-Side AI Financial Assistant Proxy (Gemini)
    if (url.pathname === '/ai' && request.method === 'POST') {
      if (!env.GEMINI_API_KEY) {
        return new Response(JSON.stringify({ error: 'GEMINI_API_KEY secret not configured on Worker.' }), {
          status: 500,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }

      try {
        const body = await request.json();
        const systemPrompt = body.systemPrompt || 'You are Money-Honey, a concise Bangladesh personal finance advisor.';
        const userMessage = body.userMessage || '';
        const model = body.model || 'gemini-2.5-flash';

        const geminiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env.GEMINI_API_KEY}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents: [{ role: 'user', parts: [{ text: userMessage }] }],
              generationConfig: { temperature: 0.3, maxOutputTokens: 900 },
            }),
          }
        );

        const geminiJson = await geminiRes.json();
        const reply =
          geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text ||
          geminiJson?.error?.message ||
          'No response returned by AI model.';

        return new Response(JSON.stringify({ reply, provider: 'cloudflare_gemini' }), {
          status: geminiRes.ok ? 200 : 502,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: String(err) }), {
          status: 500,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        });
      }
    }

    return new Response(JSON.stringify({ status: 'Money-Honey Private Proxy Online', endpoints: ['/dse', '/ai'] }), {
      status: 200,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  },
};
