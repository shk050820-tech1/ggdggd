import { css } from './css.js';
import { setContext, api, token, setToken } from './api.js';
import { getLocale, setLocale } from './i18n.js';
import { renderStore, mountChatWidget } from './store.js';
import { renderAdmin } from './admin.js';

const state = {
  root: null,
  ctx: null,
  isOwner: false,
  user: null,
  store: null,
  products: [],
  orders: [],
  chatMounted: false,
};

export async function mount(root, context) {
  state.root = root;
  state.ctx = context;
  setContext(context);

  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  setLocale(getLocale());

  try {
    const resp = await fetch('./_tiana/session', { credentials: 'same-origin', cache: 'no-store' });
    if (resp.ok) {
      const s = await resp.json();
      state.isOwner = s.is_app_owner === true;
    }
  } catch (e) {}

  await loadStore();
  if (token()) {
    try { const d = await api('/api/auth/me', { auth: true }); state.user = d.user; }
    catch (e) { setToken(''); state.user = null; }
  }

  window.addEventListener('hashchange', route);
  route();
  return () => { window.removeEventListener('hashchange', route); };
}

async function loadStore() {
  const fallback = { settings: {}, categories: [], featured: [], activities: [], cs: [], payments: [], stats: { products: 0, categories: 0 } };
  try {
    const data = await api('/api/store');
    state.store = data;
    try { state.products = await api('/api/products'); } catch (e) { state.products = data.featured || []; }
  } catch (e) {
    state.store = fallback;
    state.products = [];
  }
}

function parseHash() {
  let h = location.hash || '#/';
  if (h[0] === '#') h = h.slice(1);
  if (h[0] === '/') h = h.slice(1);
  const qi = h.indexOf('?');
  let pathPart = h, queryPart = '';
  if (qi > -1) { pathPart = h.slice(0, qi); queryPart = h.slice(qi + 1); }
  const path = '/' + pathPart;
  const query = {};
  if (queryPart) queryPart.split('&').forEach(p => {
    const eq = p.indexOf('='); if (p) { const k = eq > -1 ? p.slice(0, eq) : p; query[decodeURIComponent(k)] = eq > -1 ? decodeURIComponent(p.slice(eq + 1)) : ''; }
  });
  const seg = path.split('/').filter(Boolean);
  return { path, seg, query };
}

function route() {
  const r = parseHash();
  if (r.seg[0] === 'admin') {
    removeChatWidget();
    renderAdmin(state, { path: r.path, seg: r.seg.slice(1), query: r.query });
  } else {
    renderStore(state, { path: r.path, seg: r.seg, query: r.query });
    ensureChatWidget();
  }
}

function ensureChatWidget() {
  if (state.chatMounted || !state.store) return;
  mountChatWidget(state);
  state.chatMounted = true;
}
function removeChatWidget() {
  const f = document.getElementById('chatFab');
  if (f && f.parentElement) f.parentElement.remove();
  state.chatMounted = false;
}
