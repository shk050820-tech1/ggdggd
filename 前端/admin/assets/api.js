// 后端服务调用封装。页面只保存服务 ID，调用凭据由平台提供。
export const FUNCTION_ID = 'fn-nLo43FM0sts8YZzc66SHk6TV';

let ctx = null;
export function setContext(c) { ctx = c; }
export function getFiles() { return ctx ? ctx.files : null; }

export function token() { return localStorage.getItem('ps_token') || ''; }
export function setToken(t) {
  if (t) localStorage.setItem('ps_token', t); else localStorage.removeItem('ps_token');
}
export function adminToken() { return localStorage.getItem('ps_admin_token') || ''; }
export function setAdminToken(t) {
  if (t) localStorage.setItem('ps_admin_token', t); else localStorage.removeItem('ps_admin_token');
}
export function role() { return localStorage.getItem('ps_role') || ''; }
export function setRole(r) {
  if (r) localStorage.setItem('ps_role', r); else localStorage.removeItem('ps_role');
}

export async function api(path, { method = 'GET', body, auth = false } = {}) {
  if (!ctx) throw new Error('runtime not ready');
  let url = path;
  const isAdminPath = path.indexOf('/api/admin/') === 0;
  const tk = isAdminPath ? adminToken() : (auth ? token() : '');
  if (tk) {
    url += (url.indexOf('?') > -1 ? '&' : '?') + 'token=' + encodeURIComponent(tk);
  }
  const opts = { method };
  if (body !== undefined) {
    opts.body = JSON.stringify(body);
    try { opts.headers = { 'Content-Type': 'application/json' }; } catch (e) {}
  }
  const resp = await ctx.functions.fetch(FUNCTION_ID, url, opts);
  let data = {};
  try { data = await resp.json(); } catch (e) { data = {}; }
  if (!resp.ok) {
    const err = new Error(data && data.error ? data.error : ('HTTP ' + resp.status));
    err.status = resp.status;
    throw err;
  }
  return data;
}

// 图片显示：外链直接 src，本地文件走平台文件授权
export async function bindImg(img, src) {
  if (!img) return;
  if (!src) { img.removeAttribute('src'); img.style.display = 'none'; return; }
  if (/^https?:\/\//.test(src)) { img.src = src; return; }
  const files = getFiles();
  if (!files) { img.removeAttribute('src'); return; }
  try { await files.bindImage(img, src); } catch (e) { img.removeAttribute('src'); }
}

export async function uploadImage(file) {
  const files = getFiles();
  if (!files) throw new Error('file storage unavailable');
  const ext = ((file.name || '').split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '');
  const safe = (ext && /^(png|jpe?g|gif|webp|svg)$/.test(ext)) ? ext : 'png';
  const path = 'uploads/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.' + safe;
  const up = await files.put(path, file, {});
  return up && up.path ? up.path : path;
}
