/* Pursuit logos, in this site's "logos" blob store keyed by pursuit token.
   GET  /.netlify/functions/logo?t=<token> -> PNG, or 404. Public by design: a logo is not
        secret, and the token is needed to find it.
   POST /.netlify/functions/logo  header X-Team-Key, body {"token": "...", "png": "data:image/png;base64,..."}
        saves it (max 512 KB, PNG signature checked); an empty "png" deletes it. The IFS Copperleaf
        Hub's logo function forwards uploads here. */
const { connectLambda, getStore } = require('@netlify/blobs');

/* a Netlify deploy preview (host has "--") keeps its own store, so review traffic never touches production data */
const storeFor = (event, name) => getStore(String((event.headers || {}).host || '').includes('--') ? name + '-preview' : name);

const MAX_BYTES = 512 * 1024;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

async function save(event) {
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  const reply = (statusCode, body) => ({ statusCode, headers, body: JSON.stringify(body) });
  const sentKey = (event.headers && (event.headers['x-team-key'] || event.headers['X-Team-Key'])) || '';
  if (!process.env.TEAM_KEY || sentKey !== process.env.TEAM_KEY) return reply(401, { error: 'unauthorised' });
  let body;
  try {
    body = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : (event.body || ''));
  } catch (e) { return reply(400, { error: 'bad json' }); }
  const token = String(body.token || '').toLowerCase();
  if (!/^[a-z0-9.\-]{3,60}$/.test(token)) return reply(400, { error: 'bad token' });
  try {
    connectLambda(event);
    const store = storeFor(event, 'logos');
    if (!body.png) {
      await store.delete(token);
      return reply(200, { deleted: true });
    }
    const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(body.png));
    if (!m) return reply(400, { error: 'not a png data url' });
    const buf = Buffer.from(m[1], 'base64');
    if (buf.length > MAX_BYTES) return reply(413, { error: 'logo too large' });
    if (!buf.subarray(0, 8).equals(PNG_SIGNATURE)) return reply(400, { error: 'not a png' });
    await store.set(token, buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
    return reply(200, { saved: true, bytes: buf.length });
  } catch (e) {
    return reply(500, { error: 'logo save failed' });
  }
}

exports.handler = async (event) => {
  if (event.httpMethod === 'POST') return save(event);
  const t = String((event.queryStringParameters || {}).t || '').toLowerCase();
  if (!/^[a-z0-9.\-]{3,60}$/.test(t)) return { statusCode: 404, headers: { 'Cache-Control': 'no-store' }, body: '' };
  try {
    connectLambda(event);
    const data = await storeFor(event, 'logos').get(t, { type: 'arrayBuffer' });
    if (!data) return { statusCode: 404, headers: { 'Cache-Control': 'public, max-age=60' }, body: '' };
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff' },
      body: Buffer.from(data).toString('base64'),
      isBase64Encoded: true
    };
  } catch (e) {
    return { statusCode: 500, headers: { 'Cache-Control': 'no-store' }, body: '' };
  }
};
