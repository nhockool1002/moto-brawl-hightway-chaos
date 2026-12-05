// Client for the game's backend (dev100-api-center). Every request is signed with the app's key (HMAC-SHA256 over a six-line canonical string);
// calls made for a signed-in player also carry the player's token. With no configuration, or in a browser without WebCrypto, API.on is false and the game stays offline.
const C = (typeof self !== 'undefined' && self.MOTO_API) || null;
const subtle = typeof crypto !== 'undefined' && crypto.subtle ? crypto.subtle : null;
const TOK_KEY = 'motobrawl.api';
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('');
const sha256 = async (s) => hex(await subtle.digest('SHA-256', enc.encode(s)));
let keyP = null;
const hmac = async (s) => { if (!keyP) keyP = subtle.importKey('raw', enc.encode(C.appSecret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return hex(await subtle.sign('HMAC', await keyP, enc.encode(s))); };
const nonce = () => (crypto.randomUUID ? crypto.randomUUID() : hex(crypto.getRandomValues(new Uint8Array(16))));

let tok = null;
try { tok = JSON.parse(localStorage.getItem(TOK_KEY) || 'null'); } catch (e) { tok = null; }
const keep = () => { try { if (tok) localStorage.setItem(TOK_KEY, JSON.stringify(tok)); else localStorage.removeItem(TOK_KEY); } catch (e) { /* storage unavailable */ } };

export const API = {
  on: !!(C && (C.proxy || (C.base && C.appId && C.appSecret && subtle))),
  get user() { return tok ? tok.user : null; },
  get signedIn() { return !!(tok && tok.a); },
  features: {}, config: null, onSignOut: null,
};

class ApiError extends Error { constructor(status, code, message, data) { super(message || code); this.status = status; this.code = code; this.data = data; } }

// Through the site's own signing function: nothing secret in the browser.
async function sendViaProxy(method, path, o, q, body) {
  const headers = { 'Content-Type': 'application/json' }; if (o.idem) headers['Idempotency-Key'] = o.idem; if (o.auth && tok && tok.a) headers.Authorization = 'Bearer ' + tok.a;
  return fetch(C.proxy + '?p=' + encodeURIComponent(path) + (q ? '&q=' + encodeURIComponent(q) : ''), { method, headers, body: o.body == null ? undefined : body });
}
async function send(method, path, opt) {
  const o = opt || {};
  if (C.proxy) { const q0 = Object.keys(o.query || {}).filter((k) => o.query[k] != null).sort().map((k) => encodeURIComponent(k) + '=' + encodeURIComponent(o.query[k])).join('&'), b0 = o.body == null ? '' : JSON.stringify(o.body);
    let res0, json0; try { res0 = await sendViaProxy(method, path, o, q0, b0); } catch (e) { throw new ApiError(0, 'NET', 'Không kết nối được máy chủ.'); }
    try { json0 = await res0.json(); } catch (e) { throw new ApiError(res0.status, res0.status === 404 ? 'NET' : 'BAD_RESPONSE', 'Không kết nối được máy chủ.'); }
    if (!res0.ok || !json0 || json0.success === false) throw new ApiError(res0.status, (json0 && json0.code) || 'HTTP_' + res0.status, (json0 && json0.message) || 'Lỗi máy chủ.', json0 && json0.data);
    return json0.data; }
  const url = new URL(C.base + path);
  const q = Object.keys(o.query || {}).filter((k) => o.query[k] != null).sort().map((k) => encodeURIComponent(k) + '=' + encodeURIComponent(o.query[k])).join('&');
  const body = o.body == null ? '' : JSON.stringify(o.body), ts = String(Math.floor(Date.now() / 1000)), n = nonce();
  const sig = await hmac([method, url.pathname, q, ts, n, await sha256(body)].join('\n'));
  const headers = { 'Content-Type': 'application/json', 'X-App-ID': C.appId, 'X-Timestamp': ts, 'X-Nonce': n, 'X-Signature': sig, 'X-Platform': C.platform || 'web', 'X-App-Version': C.version || '1.0.0' };
  if (o.idem) headers['Idempotency-Key'] = o.idem;
  if (o.auth && tok && tok.a) headers.Authorization = 'Bearer ' + tok.a;
  let res, json;
  try { res = await fetch(url.toString() + (q ? '?' + q : ''), { method, headers, body: o.body == null ? undefined : body }); } catch (e) { throw new ApiError(0, 'NET', 'Không kết nối được máy chủ.'); }
  try { json = await res.json(); } catch (e) { throw new ApiError(res.status, 'BAD_RESPONSE', 'Máy chủ trả về dữ liệu không đọc được.'); }
  if (!res.ok || !json || json.success === false) throw new ApiError(res.status, (json && json.code) || 'HTTP_' + res.status, (json && json.message) || 'Lỗi máy chủ.', json && json.data);
  return json.data;
}

let refreshing = null;
async function refresh() {
  if (!tok || !tok.r) throw new ApiError(401, 'NO_SESSION', 'Chưa đăng nhập.');
  if (!refreshing) refreshing = send('POST', '/auth/refresh', { body: { refresh_token: tok.r } }).then((d) => { tok = Object.assign({}, tok, { a: d.access_token, r: d.refresh_token, exp: Date.now() + (d.expires_in | 0) * 1000 }); keep(); }).finally(() => { refreshing = null; });
  return refreshing;
}
const signOutLocal = () => { const had = !!tok; tok = null; keep(); if (had && API.onSignOut) API.onSignOut(); };

// One call. A player call whose token has run out is retried once after a refresh; if the refresh is refused the session is over.
export async function call(method, path, opt) {
  if (!API.on) throw new ApiError(0, 'OFF', 'Chưa cấu hình máy chủ.');
  const o = opt || {};
  if (o.auth && tok && tok.exp && Date.now() > tok.exp - 20000) { try { await refresh(); } catch (e) { if (e.code !== 'NET') { signOutLocal(); throw e; } } }
  try { return await send(method, path, o); } catch (e) {
    if (!(o.auth && e.code === 'AUTH_USER_TOKEN_INVALID')) throw e;
    try { await refresh(); } catch (e2) { if (e2.code !== 'NET') signOutLocal(); throw e2; }
    return send(method, path, o);
  }
}
const session = (d) => { tok = { a: d.access_token, r: d.refresh_token, exp: Date.now() + (d.expires_in | 0) * 1000, user: d.user }; keep(); return d.user; };
const uid = () => nonce();

export const api = {
  register: (username, email, password, display_name) => call('POST', '/auth/register', { body: { username, email, password, display_name: display_name || undefined } }).then(session),
  login: (login, password) => call('POST', '/auth/login', { body: { login, password } }).then(session),
  logout: () => call('POST', '/auth/logout', { auth: true, body: {} }).catch(() => null).then(() => { tok = null; keep(); }),
  profile: () => call('GET', '/profile', { auth: true }).then((u) => { if (tok) { tok.user = u; keep(); } return u; }),
  changePassword: (old_password, new_password) => call('PUT', '/auth/password', { auth: true, body: { old_password, new_password } }),
  forgotPassword: (email) => call('POST', '/auth/forgot-password', { body: { email } }),
  resetPassword: (email, code, new_password) => call('POST', '/auth/reset-password', { body: { email, code, new_password } }),
  catalog: (type) => call('GET', '/shop/items', { query: { type } }),
  inventory: () => call('GET', '/inventory', { auth: true }),
  buy: (item_code, qty) => call('POST', '/shop/buy', { auth: true, idem: uid(), body: { item_code, qty: qty || 1 } }),
  sell: (item_code, qty) => call('POST', '/shop/sell', { auth: true, idem: uid(), body: { item_code, qty: qty || 1 } }),
  upgrade: (upgrade_code) => call('POST', '/shop/upgrade', { auth: true, idem: uid(), body: { upgrade_code } }),
  equip: (slot, item_code) => call('PUT', '/inventory/equip', { auth: true, body: { slot, item_code } }),
  useItems: (uses) => call('POST', '/inventory/use', { auth: true, idem: uid(), body: { uses } }),
  submitResult: (r) => call('POST', '/races', { auth: true, idem: uid(), body: r }),
  leaderboard: (map_id, laps, limit) => call('GET', '/leaderboard', { query: { map_id, laps, limit } }),
  getProgress: () => call('GET', '/progress', { auth: true }),
  putProgress: (data, base_version) => call('PUT', '/progress', { auth: true, body: { data, base_version } }),
  mailbox: (status) => call('GET', '/mailbox', { auth: true, query: { status: status || 'unclaimed' } }),
  claimMail: (mail_id) => call('POST', '/mailbox/claim', { auth: true, body: { mail_id } }),
  ping: () => call('GET', '/ping'),
  getConfig: () => call('GET', '/config', { auth: !!tok }).then((c) => { API.config = c; API.features = (c && c.features) || {}; return c; }),
};
