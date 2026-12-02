/* Pursuit status lookup for the IFS Copperleaf Hub (the Hub's status function forwards here).
   GET /.netlify/functions/lookup?token=<token>  with header X-Team-Key (TEAM_KEY env var).
   Reads this site's own "submissions" blob store (written by record.js), so it needs no
   Netlify API token. Returns, per form: { found, spam, created_at, count, fields } for the
   newest submission with that token. */
const { connectLambda, getStore } = require('@netlify/blobs');

/* a Netlify deploy preview (host has "--") keeps its own store, so review traffic never touches production data */
const storeFor = (event, name) => getStore(String((event.headers || {}).host || '').includes('--') ? name + '-preview' : name);

exports.handler = async (event) => {
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  const reply = (statusCode, body) => ({ statusCode, headers, body: JSON.stringify(body) });
  const sentKey = (event.headers && (event.headers['x-team-key'] || event.headers['X-Team-Key'])) || '';
  if (!process.env.TEAM_KEY || sentKey !== process.env.TEAM_KEY) return reply(401, { error: 'unauthorised' });
  const token = String((event.queryStringParameters || {}).token || '').toLowerCase();
  if (!/^[a-z0-9.\-]{3,60}$/.test(token)) return reply(400, { error: 'bad token' });
  try {
    connectLambda(event);
    // shortcut: default (eventual) consistency, a new submission can take ~60s to show; strong reads need uncachedEdgeURL, which connectLambda does not set
    const store = storeFor(event, 'submissions');
    const out = {};
    for (const form of ['aip-assessment', 'data-assessment']) {
      const { blobs } = await store.list({ prefix: form + '/' + token + '/' });
      if (!blobs.length) { out[form] = { found: false }; continue; }
      const s = await store.get(blobs.map(b => b.key).sort().pop(), { type: 'json' }); // ISO times sort as text
      out[form] = { found: true, spam: !!s.spam, created_at: s.created_at, count: blobs.length, fields: s.fields };
    }
    return reply(200, out);
  } catch (e) {
    return reply(500, { error: 'lookup failed' });
  }
};
