/* Keeps this site's own copy of each assessment submission in the "submissions" blob store,
   so the Hub can look a pursuit up without a Netlify API token (see lookup.js).
   Both pages POST here the same urlencoded body they send to Netlify Forms. This does not go
   through Netlify's spam filter on purpose: genuine submissions get caught there, and the Hub
   treats a token match as real because tokens are minted by the team.
   Key: <form>/<token>/<ISO time>, value: { created_at, fields }. */
const { connectLambda, getStore } = require('@netlify/blobs');

/* a Netlify deploy preview (host has "--") keeps its own store, so review traffic never touches production data */
const storeFor = (event, name) => getStore(String((event.headers || {}).host || '').includes('--') ? name + '-preview' : name);

const FORMS = ['aip-assessment', 'data-assessment'];

exports.handler = async (event) => {
  const reply = (statusCode) => ({ statusCode, headers: { 'Cache-Control': 'no-store' }, body: '' });
  if (event.httpMethod !== 'POST') return reply(405);
  const raw = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : (event.body || '');
  if (raw.length > 32768) return reply(413);
  const p = new URLSearchParams(raw);
  const form = p.get('form-name');
  const token = String(p.get('token') || '').toLowerCase();
  if (!FORMS.includes(form) || p.get('bot-field') || !/^[a-z0-9.\-]{3,60}$/.test(token)) return reply(400);
  const fields = {};
  for (const [k, v] of p) if (k !== 'form-name' && k !== 'bot-field') fields[k] = v;
  const created_at = new Date().toISOString();
  try {
    connectLambda(event);
    await storeFor(event, 'submissions').setJSON(form + '/' + token + '/' + created_at, { created_at, fields });
    return reply(204);
  } catch (e) {
    return reply(500);
  }
};
