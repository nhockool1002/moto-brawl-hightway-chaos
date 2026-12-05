// Vercel serverless function: the game's browser code calls this, and this signs the request and passes it on to the backend.
// The app's signing key stays here on the server (Vercel environment variables) and never reaches the browser.
//   MOTO_API_BASE   e.g. https://dev100-api-center.nhutnm.id.vn/api/v1/motobrawl
//   MOTO_APP_ID     the X-App-ID
//   MOTO_APP_SECRET the signing secret
const crypto = require('crypto');

module.exports = async (req, res) => {
  const base = process.env.MOTO_API_BASE, appId = process.env.MOTO_APP_ID, secret = process.env.MOTO_APP_SECRET;
  res.setHeader('Cache-Control', 'no-store');
  if (!base || !appId || !secret) { res.status(503).json({ success: false, code: 'PROXY_NOT_CONFIGURED', message: 'Máy chủ game chưa được cấu hình.' }); return; }
  const p = String((req.query && req.query.p) || ''), q = String((req.query && req.query.q) || ''), method = String(req.method || 'GET').toUpperCase();
  // only plain API paths and the methods the game uses
  if (!/^\/[a-z0-9/_-]{1,80}$/.test(p) || p.includes('//') || !['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method) || !/^[A-Za-z0-9%._~&=-]{0,500}$/.test(q)) { res.status(400).json({ success: false, code: 'PROXY_BAD_REQUEST', message: 'Yêu cầu không hợp lệ.' }); return; }
  let body = '';
  if (method !== 'GET' && method !== 'DELETE') body = typeof req.body === 'string' ? req.body : req.body == null ? '' : JSON.stringify(req.body);
  if (body.length > 100000) { res.status(413).json({ success: false, code: 'PROXY_TOO_LARGE', message: 'Dữ liệu quá lớn.' }); return; }
  const url = new URL(base + p), ts = String(Math.floor(Date.now() / 1000)), nonce = crypto.randomUUID();
  const canonical = [method, url.pathname, q, ts, nonce, crypto.createHash('sha256').update(body).digest('hex')].join('\n');
  const headers = { 'Content-Type': 'application/json', 'X-App-ID': appId, 'X-Timestamp': ts, 'X-Nonce': nonce, 'X-Signature': crypto.createHmac('sha256', secret).update(canonical).digest('hex'), 'X-Platform': 'web', 'X-App-Version': process.env.MOTO_APP_VERSION || '1.0.0' };
  if (req.headers.authorization) headers.Authorization = req.headers.authorization;
  if (req.headers['idempotency-key']) headers['Idempotency-Key'] = String(req.headers['idempotency-key']).slice(0, 64);
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim(); if (ip) headers['X-Forwarded-For'] = ip;
  try {
    const r = await fetch(url.toString() + (q ? '?' + q : ''), { method, headers, body: body ? body : undefined });
    const text = await r.text(); res.status(r.status); res.setHeader('Content-Type', r.headers.get('content-type') || 'application/json'); res.send(text);
  } catch (e) { res.status(502).json({ success: false, code: 'PROXY_UPSTREAM', message: 'Không kết nối được máy chủ.' }); }
};
