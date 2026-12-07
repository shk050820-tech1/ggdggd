import { t, pick, getLocale, setLocale, LANGS } from './i18n.js';
import { api, token, setToken, bindImg } from './api.js';

// ---------- helpers ----------
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function money(cents, currency) {
  const c = currency || 'USD';
  try { return (cents / 100).toLocaleString(getLocale(), { style: 'currency', currency: c }); }
  catch (e) { return (cents / 100).toFixed(2) + ' ' + c; }
}
function toast(msg) {
  let box = document.getElementById('toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
  const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg;
  box.appendChild(d); setTimeout(() => d.remove(), 2600);
}
function bindImgs(rootEl) {
  if (!rootEl) return;
  rootEl.querySelectorAll('img[data-src]').forEach(img => {
    const src = img.getAttribute('data-src');
    img.removeAttribute('data-src');
    bindImg(img, src);
  });
}
function loadScript(src, cb) {
  const s = document.createElement('script'); s.src = src; s.async = true;
  s.onload = cb; s.onerror = () => {};
  document.head.appendChild(s);
}

function readCart() {
  try { return JSON.parse(localStorage.getItem('ps_cart') || '[]'); } catch (e) { return []; }
}
function writeCart(c) { localStorage.setItem('ps_cart', JSON.stringify(c)); }
function cartCount() { return readCart().reduce((n, i) => n + (i.qty || 1), 0); }

// ---------- routes ----------
export function renderStore(state, route) {
  const app = state.root;
  const store = state.store;
  const isOwner = state.isOwner;
  const path = route.path;
  const seg = route.seg;

  if (!store) {
    app.innerHTML = `<div class="container" style="padding-top:80px;text-align:center"><span class="muted">${t('brand_tagline')}</span></div>`;
    return;
  }

  let body = '';
  if (path === '' || path === '/') body = homePage(state);
  else if (path === '/products') body = productsPage(state, route.query);
  else if (path === '/product' && seg[1]) body = productPage(state, seg[1]);
  else if (path === '/quote') body = quotePage(state, route.query);
  else if (path === '/cart') body = cartPage(state);
  else if (path === '/checkout') body = checkoutPage(state);
  else if (path === '/login') body = loginPage(state);
  else if (path === '/account') body = accountPage(state);
  else if (path === '/chat') body = chatPage(state);
  else body = homePage(state);

  app.innerHTML = topbar(state) + `<main>${body}</main>` + footer(state);
  afterStoreRender(state);
}

function topbar(state) {
  const s = state.store.settings;
  const brand = s.store_name || 'PeptaShop';
  const isOwner = state.isOwner;
  const cartN = cartCount();
  const adminLink = isOwner ? `<a href="#/admin">${t('nav_admin')}</a>` : '';
  const langOpts = LANGS.map(l => `<option value="${l.code}" ${l.code === getLocale() ? 'selected' : ''}>${l.label}</option>`).join('');
  return `<header class="topbar"><div class="container topbar-inner">
    <a class="brand" href="#/"><span class="logo">${esc(brand[0] || 'P')}</span>${esc(brand)}</a>
    <nav class="nav">
      <a href="#/" data-nav="/">${t('nav_home')}</a>
      <a href="#/products" data-nav="/products">${t('nav_products')}</a>
      <a href="#/quote" data-nav="/quote">${t('nav_contact')}</a>
      ${adminLink}
    </nav>
    <div class="top-actions">
      <select class="lang-select" id="langSelect">${langOpts}</select>
      <a class="icon-btn" href="#/account" title="${t('nav_account')}">👤</a>
      <a class="icon-btn" href="#/cart" title="${t('cart')}">🛒${cartN ? `<span class="badge">${cartN}</span>` : ''}</a>
    </div>
  </div></header>`;
}

function footer(state) {
  const s = state.store.settings;
  const cs = state.store.cs || [];
  const about = pick({ en: s.footer_about_en, zh: s.footer_about_zh }, s.footer_about_en);
  const csLinks = cs.map(c => {
    let href = '#';
    if (c.kind === 'whatsapp') href = 'https://wa.me/' + (c.value || '').replace(/[^0-9]/g, '');
    else if (c.kind === 'telegram') href = (c.value && c.value.startsWith('http')) ? c.value : 'https://t.me/' + (c.value || '').replace('@', '');
    else if (c.kind === 'email') href = 'mailto:' + c.value;
    return `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(c.name || c.kind)}</a>`;
  }).join('');
  return `<footer><div class="container">
    <div class="cols">
      <div><h4>${esc(s.store_name || 'PeptaShop')}</h4><p style="font-size:14px;max-width:420px">${esc(about || '')}</p></div>
      <div><h4>${t('footer_links')}</h4><a href="#/">${t('nav_home')}</a><a href="#/products">${t('nav_products')}</a><a href="#/quote">${t('nav_contact')}</a></div>
      <div><h4>${t('footer_contact')}</h4>${csLinks || `<a href="mailto:${esc(s.support_email || '')}">${esc(s.support_email || '')}</a>`}</div>
    </div>
    <div class="copy">© ${new Date().getFullYear()} ${esc(s.store_name || 'PeptaShop')}. ${t('footer_rights')}</div>
  </div></footer>`;
}

function homePage(state) {
  const store = state.store;
  const s = store.settings;
  const acts = store.activities || [];
  const cats = store.categories || [];
  const featured = store.featured || [];
  const sections = store.sections || [];
  const heroAct = acts[0];
  const heroSec = sections.find(x => x.key === 'hero') || null;

  const heroImg = (heroSec && heroSec.image) || (heroAct && heroAct.image);
  const heroVisual = heroImg
    ? `<img data-src="${esc(heroImg)}" alt="">`
    : `<div class="ph">🧪</div>`;

  const stats = `<div class="stats">
    <div class="stat"><b>${store.stats.products}</b><span>${t('stat_products')}</span></div>
    <div class="stat"><b>${store.stats.categories}</b><span>${t('stat_categories')}</span></div>
    <div class="stat"><b>—</b><span>${t('stat_docs')}</span></div>
    <div class="stat"><b>✓</b><span>${t('stat_quote')}</span></div>
  </div>`;

  const actCards = acts.map((a, i) => `
    <div class="prod-card" style="grid-column:span 1">
      <div class="img">${a.image ? `<img data-src="${esc(a.image)}" alt="">` : `<span class="ph">🖼</span>`}</div>
      <div class="body"><h3>${esc(pick(a.title_i18n, a.title))}</h3><span class="cat">${esc(pick(a.subtitle_i18n, a.subtitle))}</span></div>
    </div>`).join('');

  const catCards = cats.map(c => `<a class="cat-card" href="#/products?category=${esc(c.slug)}"><div class="ico">${esc((c.name || '?')[0])}</div><h3>${esc(pick(c.name_i18n, c.name))}</h3><span>${c.product_count || 0} ${t('stat_products').toLowerCase()}</span></a>`).join('');

  const prodCards = featured.map(p => productCard(p)).join('');

  const sectionBlocks = sections.filter(x => x.key !== 'hero' && x.enabled !== 0).map((sec, i) => {
    const media = `<div class="sec-media">${sec.image ? `<img data-src="${esc(sec.image)}" alt="">` : '<span class="ph">🖼</span>'}</div>`;
    const text = `<div class="sec-text"><h2 class="section-title">${esc(sec.title)}</h2>${sec.subtitle ? `<p class="section-sub">${esc(sec.subtitle)}</p>` : ''}${sec.content ? `<p class="sec-content">${esc(sec.content)}</p>` : ''}${sec.link ? `<a class="btn btn-outline" href="${esc(sec.link)}">${t('view_all')}</a>` : ''}</div>`;
    const rev = i % 2 === 1;
    return `<section class="section" style="${rev ? 'background:var(--bg-soft)' : ''}"><div class="container sec-row${rev ? ' rev' : ''}">${rev ? media + text : text + media}</div></section>`;
  }).join('');

  return `
  <section class="hero"><div class="container hero-inner">
    <div>
      <h1>${esc((heroSec && heroSec.title) ? heroSec.title : pick(heroAct ? heroAct.title_i18n : null, s.store_tagline_en || ''))}</h1>
      <p>${esc((heroSec && heroSec.subtitle) ? heroSec.subtitle : pick(heroAct ? heroAct.subtitle_i18n : null, s.store_tagline_en || ''))}</p>
      <div class="hero-actions">
        <a class="btn btn-primary" href="#/quote">${t('hero_cta1')}</a>
        <a class="btn btn-ghost" href="#/products">${t('hero_cta2')}</a>
      </div>
      ${stats}
    </div>
    <div class="hero-visual">${heroVisual}</div>
  </div></section>

  ${actCards ? `<section class="section" style="padding-top:0"><div class="container"><div class="grid grid-${Math.min(acts.length, 4) || 1}">${actCards}</div></div></section>` : ''}

  <section class="section" id="categories"><div class="container">
    <h2 class="section-title">${t('categories_title')}</h2>
    <p class="section-sub">${t('brand_tagline')}</p>
    <div class="grid grid-3">${catCards}</div>
  </div></section>

  ${prodCards ? `<section class="section" id="featured"><div class="container">
    <h2 class="section-title">${t('featured')}</h2>
    <div class="grid grid-4">${prodCards}</div>
    <div style="margin-top:22px"><a class="btn btn-outline" href="#/products">${t('view_all')}</a></div>
  </div></section>` : ''}

  ${sectionBlocks}

  <section class="section" style="background:var(--bg-soft)"><div class="container">
    <h2 class="section-title">${t('why_title')}</h2>
    <p class="section-sub">${t('about_title')}</p>
    <p style="max-width:760px;color:var(--muted)">${esc(s.footer_about_en || t('about_text'))}</p>
    <div class="grid grid-4" style="margin-top:28px">
      <div><b>${t('q1')}</b><p class="muted" style="font-size:14px">${t('q1d')}</p></div>
      <div><b>${t('q2')}</b><p class="muted" style="font-size:14px">${t('q2d')}</p></div>
      <div><b>${t('q3')}</b><p class="muted" style="font-size:14px">${t('q3d')}</p></div>
      <div><b>${t('q4')}</b><p class="muted" style="font-size:14px">${t('q4d')}</p></div>
    </div>
  </div></section>

  <section class="section"><div class="container" style="text-align:center">
    <h2 class="section-title">${t('cta_title')}</h2>
    <p class="section-sub">${t('cta_text')}</p>
    <a class="btn btn-primary" href="#/quote">${t('request_quote')}</a>
  </div></section>`;
}

function productCard(p) {
  const img = (p.images && p.images[0]) || '';
  return `<a class="prod-card" href="#/product/${esc(p.id)}">
    <div class="img">${img ? `<img data-src="${esc(img)}" alt="">` : `<span class="ph">🧪</span>`}</div>
    <div class="body">
      <span class="cat">${esc(pick(p.title_i18n, p.title) !== p.title ? p.category_name : p.category_name || '')}</span>
      <h3>${esc(pick(p.title_i18n, p.title))}</h3>
      <div class="foot"><span class="price">${money(p.price_cents, p.currency)}</span><span class="muted" style="font-size:12px">${p.stock > 0 ? t('in_stock') : t('out_stock')}</span></div>
    </div>
  </a>`;
}

function productsPage(state, query) {
  const store = state.store;
  const cats = store.categories || [];
  const q = query.q || '';
  const cat = query.category || '';
  let list = store.products || [];
  if (cat) list = list.filter(p => { const c = cats.find(x => x.slug === cat); return c && p.category_id === c.id; });
  if (q) { const s = q.toLowerCase(); list = list.filter(p => (p.title + (p.summary || '')).toLowerCase().indexOf(s) > -1); }

  const catTabs = `<a class="btn ${cat ? 'btn-outline' : 'btn-primary'} btn-sm" href="#/products">${t('all')}</a>` +
    cats.map(c => `<a class="btn ${cat === c.slug ? 'btn-primary' : 'btn-outline'} btn-sm" href="#/products?category=${esc(c.slug)}">${esc(pick(c.name_i18n, c.name))}</a>`).join('');

  return `<section class="section"><div class="container">
    <div class="toolbar">
      <input class="input" id="prodSearch" placeholder="${t('search_placeholder')}" value="${esc(q)}" style="min-width:260px">
      <a class="btn btn-primary btn-sm" id="searchBtn" href="#">${t('search')}</a>
    </div>
    <div class="toolbar">${catTabs}</div>
    ${list.length ? `<div class="grid grid-4">${list.map(productCard).join('')}</div>` : `<p class="muted">${t('empty_products')}</p>`}
  </div></section>`;
}

function productPage(state, id) {
  const store = state.store;
  const p = (store.products || []).find(x => x.id === id);
  if (!p) return `<div class="container section"><p class="muted">${t('empty_products')}</p></div>`;
  const imgs = p.images || [];
  const mainImg = imgs[0] || '';
  const thumbs = imgs.map((im, i) => `<img src="${esc(im)}" data-full="${esc(im)}" class="${i === 0 ? 'on' : ''}" alt="">`).join('');
  return `<section class="section"><div class="container">
    <div class="detail">
      <div class="gallery">
        <div class="main" id="galleryMain">${mainImg ? `<img src="${esc(mainImg)}" alt="">` : `<span class="ph">🧪</span>`}</div>
        ${imgs.length > 1 ? `<div class="thumbs" id="thumbs">${thumbs}</div>` : ''}
      </div>
      <div>
        <h1>${esc(pick(p.title_i18n, p.title))}</h1>
        <div class="price" style="margin:6px 0">${money(p.price_cents, p.currency)} <span class="muted" style="font-size:13px">/ ${esc(p.unit || 'vial')}</span></div>
        <p class="muted">${esc(pick(p.summary_i18n, p.summary))}</p>
        <table class="spec-table">
          ${p.purity ? `<tr><td>${t('purity')}</td><td>${esc(p.purity)}</td></tr>` : ''}
          ${p.cas ? `<tr><td>${t('cas')}</td><td>${esc(p.cas)}</td></tr>` : ''}
          <tr><td>${t('unit')}</td><td>${esc(p.unit || 'vial')}</td></tr>
          <tr><td>${t('status')}</td><td>${p.stock > 0 ? t('in_stock') : t('out_stock')}</td></tr>
        </table>
        <div class="form-group"><label>${t('quantity')}</label>
          <div class="qty"><button data-d="-1">−</button><input id="qty" value="1"><button data-d="1">+</button></div>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px">
          <button class="btn btn-ghost" id="quoteBtn">${t('request_quote')}</button>
          <button class="btn btn-outline" id="addCartBtn">${t('add_cart')}</button>
          <button class="btn btn-primary" id="buyBtn">${t('buy_now')}</button>
        </div>
        <div style="margin-top:22px"><h3 style="font-size:15px;margin-bottom:6px">${t('description')}</h3>
          <p class="muted" style="font-size:14px">${esc(pick(p.description_i18n, p.description))}</p></div>
      </div>
    </div>
  </div></section>`;
}

function quotePage(state, query) {
  const store = state.store;
  const pid = query.product || '';
  const p = pid ? (store.products || []).find(x => x.id === pid) : null;
  return `<section class="section"><div class="container" style="max-width:640px">
    <div class="card">
      <h1 class="section-title">${t('quote_title')}</h1>
      <p class="section-sub">${p ? esc(pick(p.title_i18n, p.title)) : ''}</p>
      <form id="quoteForm">
        <input type="hidden" name="product_id" value="${esc(pid)}">
        <div class="form-row">
          <div class="form-group"><label>${t('quote_name')}</label><input class="input" name="name" required></div>
          <div class="form-group"><label>${t('quote_email')}</label><input class="input" name="email" type="email"></div>
        </div>
        <div class="form-group"><label>${t('quote_phone')}</label><input class="input" name="phone"></div>
        <div class="form-group"><label>${t('quantity')}</label><input class="input" name="quantity" placeholder="e.g. 10 vials"></div>
        <div class="form-group"><label>${t('quote_msg')}</label><textarea class="input" name="message"></textarea></div>
        <button class="btn btn-primary" type="submit">${t('quote_submit')}</button>
      </form>
    </div>
  </div></section>`;
}

function cartPage(state) {
  const cart = readCart();
  if (!cart.length) return `<section class="section"><div class="container" style="text-align:center"><h2 class="section-title">${t('cart_title')}</h2><p class="muted">${t('cart_empty')}</p><a class="btn btn-primary" href="#/products">${t('nav_products')}</a></div></section>`;
  const rows = cart.map((i, idx) => `<tr>
    <td><img class="thumb-sm" data-src="${esc(i.image || '')}" ${!i.image ? 'style="display:none"' : ''} alt=""><span>${esc(i.title)}</span></td>
    <td>${money(i.price_cents, i.currency)}</td>
    <td><input type="number" class="input" style="width:70px" value="${i.qty || 1}" min="1" data-idx="${idx}" data-qty></td>
    <td>${money((i.price_cents || 0) * (i.qty || 1), i.currency)}</td>
    <td><button class="btn btn-danger btn-sm" data-rm="${idx}">✕</button></td>
  </tr>`).join('');
  const total = cart.reduce((n, i) => n + (i.price_cents || 0) * (i.qty || 1), 0);
  return `<section class="section"><div class="container" style="max-width:900px">
    <h1 class="section-title">${t('cart_title')}</h1>
    <div class="card"><div class="table-wrap"><table class="tbl"><thead><tr><th></th><th>${t('price')}</th><th>${t('quantity')}</th><th>${t('total')}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:18px;flex-wrap:wrap;gap:12px">
      <span class="price" style="font-size:20px">${t('subtotal')}: ${money(total, cart[0].currency)}</span>
      <a class="btn btn-primary" href="#/checkout">${t('checkout')}</a>
    </div></div>
  </div></section>`;
}

function checkoutPage(state) {
  const cart = readCart();
  if (!cart.length) { location.hash = '#/cart'; return ''; }
  const total = cart.reduce((n, i) => n + (i.price_cents || 0) * (i.qty || 1), 0);
  const payments = state.store.payments || [];
  const payRadios = payments.map(p => `<label style="display:block;padding:10px;border:1px solid var(--line);border-radius:10px;margin-bottom:8px"><input type="radio" name="provider" value="${esc(p.provider)}" style="margin-right:8px">${esc(p.name)}</label>`).join('');
  return `<section class="section"><div class="container" style="max-width:720px">
    <h1 class="section-title">${t('checkout')}</h1>
    <form id="checkoutForm" class="card">
      <div class="form-row">
        <div class="form-group"><label>${t('customer_name')}</label><input class="input" name="customer_name" required></div>
        <div class="form-group"><label>${t('customer_phone')}</label><input class="input" name="customer_phone"></div>
      </div>
      <div class="form-group"><label>${t('customer_email')}</label><input class="input" name="customer_email" type="email"></div>
      <div class="form-group"><label>${t('shipping_address')}</label><textarea class="input" name="shipping_address"></textarea></div>
      <div class="form-group"><label>${t('note')}</label><textarea class="input" name="note"></textarea></div>
      <h3 style="font-size:15px;margin:8px 0">${t('pay_title')}</h3>
      ${payRadios || `<p class="muted">${t('pay_note')}</p>`}
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;flex-wrap:wrap;gap:12px">
        <span class="price" style="font-size:20px">${t('total')}: ${money(total, cart[0].currency)}</span>
        <button class="btn btn-primary" type="submit">${t('place_order')}</button>
      </div>
      <div id="payResult" class="card hidden" style="margin-top:16px;background:var(--bg-soft)"></div>
    </form>
  </div></section>`;
}

function loginPage(state) {
  const gc = (state.store && state.store.settings && state.store.settings.google_client_id) || '';
  return `<section class="section"><div class="container" style="max-width:420px">
    <div class="card">
      <h1 class="section-title" id="authTitle">${t('login_title')}</h1>
      <form id="authForm">
        <div class="form-group" id="nameGroup" style="display:none"><label>${t('name')}</label><input class="input" name="name"></div>
        <div class="form-group"><label>${t('account_label')}</label><input class="input" name="account" placeholder="${t('email_placeholder')} / ${t('phone_placeholder')}" required></div>
        <div class="form-group"><label>${t('password')}</label><input class="input" name="password" type="password" minlength="6" required></div>
        <button class="btn btn-primary" type="submit" style="width:100%">${t('login_title')}</button>
      </form>
      ${gc ? `<button class="btn btn-outline" id="googleBtn" style="width:100%;margin-top:12px">${t('or_login_google')}</button>` : ''}
      <p style="text-align:center;margin-top:14px;font-size:13px"><a href="#" id="toggleAuth" style="color:var(--brand)">${t('no_account')}</a></p>
    </div>
  </div></section>`;
}

function accountPage(state) {
  const u = state.user;
  if (!u) { location.hash = '#/login'; return ''; }
  const orders = state.orders || [];
  const statusMap = t('order_status');
  const orderRows = orders.map(o => `<tr><td>${esc(o.id.slice(0, 8))}</td><td>${money(o.total_cents, o.currency)}</td><td><span class="pill ${o.status === 'pending' ? 'off' : 'on'}">${esc(statusMap[o.status] || o.status)}</span></td><td>${esc(o.created_at)}</td></tr>`).join('');
  return `<section class="section"><div class="container" style="max-width:900px">
    <div class="panel" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
      <div><b>${esc(u.display_name || u.email || u.phone || '')}</b><div class="muted" style="font-size:13px">${esc(u.email || '')} ${esc(u.phone || '')}</div></div>
      <div style="display:flex;gap:8px"><a class="btn btn-ghost btn-sm" href="#/chat">${t('my_chat')}</a><button class="btn btn-outline btn-sm" id="logoutBtn">${t('logout')}</button></div>
    </div>
    <div class="panel"><h2>${t('my_orders')}</h2>
      ${orderRows ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>#</th><th>${t('total')}</th><th>${t('status')}</th><th></th></tr></thead><tbody>${orderRows}</tbody></table></div>` : `<p class="muted">${t('empty_products')}</p>`}
    </div>
  </div></section>`;
}

function chatPage(state) {
  if (!state.user) { location.hash = '#/login'; return ''; }
  return `<section class="section"><div class="container" style="max-width:720px">
    <div class="chat-panel" style="position:static;width:100%;height:520px;max-width:none;margin:0 auto">
      <div class="chat-head"><b>${t('chat_title')}</b></div>
      <div class="chat-body" id="chatBody"></div>
      <div class="chat-input"><input id="chatInput" placeholder="${t('chat_input')}"><button class="btn btn-primary btn-sm" id="chatSend">${t('chat_send')}</button></div>
    </div>
  </div></section>`;
}

// ---------- events ----------
function afterStoreRender(state) {
  bindImgs(state.root);
  // language switcher
  const ls = document.getElementById('langSelect');
  if (ls) ls.onchange = e => { setLocale(e.target.value); location.reload(); };
  // search
  const sb = document.getElementById('searchBtn');
  const si = document.getElementById('prodSearch');
  if (sb && si) {
    sb.onclick = e => { e.preventDefault(); location.hash = '#/products?q=' + encodeURIComponent(si.value); };
    si.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); location.hash = '#/products?q=' + encodeURIComponent(si.value); } };
  }
  // product page
  const qty = document.getElementById('qty');
  if (qty) {
    qty.parentElement.querySelectorAll('button[data-d]').forEach(b => b.onclick = () => {
      let v = parseInt(qty.value || '1', 10) + parseInt(b.dataset.d, 10); if (v < 1) v = 1; qty.value = v;
    });
    const p = currentProduct(state);
    document.getElementById('addCartBtn').onclick = () => addToCart(p, parseInt(qty.value || '1', 10));
    document.getElementById('buyBtn').onclick = () => { addToCart(p, parseInt(qty.value || '1', 10)); location.hash = '#/checkout'; };
    document.getElementById('quoteBtn').onclick = () => { location.hash = '#/quote?product=' + p.id; };
    const thumbs = document.getElementById('thumbs');
    if (thumbs) thumbs.querySelectorAll('img').forEach(im => im.onclick = () => {
      thumbs.querySelectorAll('img').forEach(x => x.classList.remove('on')); im.classList.add('on');
      const m = document.getElementById('galleryMain'); m.innerHTML = `<img src="${im.dataset.full}" alt="">`;
    });
  }
  // quote
  const qf = document.getElementById('quoteForm');
  if (qf) qf.onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(qf); const body = Object.fromEntries(fd.entries());
    body.product_title = currentProductTitle(state, body.product_id);
    try { await api('/api/quotes', { method: 'POST', body }); toast(t('quote_ok')); qf.reset(); }
    catch (err) { toast(err.message); }
  };
  // cart
  const cartTable = state.root.querySelector('table.tbl');
  if (cartTable) {
    cartTable.querySelectorAll('input[data-qty]').forEach(inp => inp.onchange = () => {
      const c = readCart(); const i = parseInt(inp.dataset.idx, 10);
      if (c[i]) { c[i].qty = Math.max(1, parseInt(inp.value || '1', 10)); writeCart(c); location.reload(); }
    });
    cartTable.querySelectorAll('button[data-rm]').forEach(b => b.onclick = () => {
      const c = readCart(); c.splice(parseInt(b.dataset.rm, 10), 1); writeCart(c); location.reload();
    });
  }
  // checkout
  const cf = document.getElementById('checkoutForm');
  if (cf) cf.onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(cf);
    const provider = fd.get('provider') || '';
    const cart = readCart();
    const body = {
      items: cart, total_cents: cart.reduce((n, i) => n + (i.price_cents || 0) * (i.qty || 1), 0),
      currency: cart[0] ? cart[0].currency : 'USD',
      customer_name: fd.get('customer_name'), customer_email: fd.get('customer_email'),
      customer_phone: fd.get('customer_phone'), shipping_address: fd.get('shipping_address'), note: fd.get('note'),
    };
    try {
      const o = await api('/api/orders', { method: 'POST', body, auth: true });
      let html = `<b>${t('order_ok')}</b> <span class="muted">#${esc(o.id.slice(0, 8))}</span>`;
      if (provider) {
        const pay = await api('/api/payment/checkout', { method: 'POST', body: { order_id: o.id, provider } });
        html += `<div style="margin-top:12px"><b>${t('pay_title')}</b><pre style="white-space:pre-wrap;font-size:13px;background:#fff;padding:12px;border-radius:10px;margin-top:8px">${esc(JSON.stringify(pay.instructions, null, 2))}</pre></div>`;
      }
      const pr = document.getElementById('payResult'); pr.classList.remove('hidden'); pr.innerHTML = html;
      writeCart([]);
      toast(t('order_ok'));
    } catch (err) { toast(err.message); }
  };
  // auth
  const af = document.getElementById('authForm');
  const tg = document.getElementById('toggleAuth');
  if (af && tg) {
    let mode = 'login';
    const title = document.getElementById('authTitle');
    const nameGroup = document.getElementById('nameGroup');
    const submit = af.querySelector('button[type=submit]');
    const sync = () => {
      title.textContent = mode === 'login' ? t('login_title') : t('register_title');
      submit.textContent = mode === 'login' ? t('login_title') : t('register_title');
      nameGroup.style.display = mode === 'login' ? 'none' : 'block';
      tg.textContent = mode === 'login' ? t('no_account') : t('have_account');
    };
    tg.onclick = e => { e.preventDefault(); mode = mode === 'login' ? 'register' : 'login'; sync(); };
    sync();
    af.onsubmit = async e => {
      e.preventDefault();
      const fd = new FormData(af);
      const account = fd.get('account') || '';
      const isEmail = account.indexOf('@') > -1;
      try {
        let data;
        if (mode === 'login') data = await api('/api/auth/login', { method: 'POST', body: { account, password: fd.get('password') } });
        else data = await api('/api/auth/register', { method: 'POST', body: { [isEmail ? 'email' : 'phone']: account, password: fd.get('password'), name: fd.get('name') } });
        setToken(data.token); state.user = data.user; toast(mode === 'login' ? t('login_title') : t('register_title'));
        location.hash = '#/account';
      } catch (err) { toast(err.message); }
    };
  }
  const gb = document.getElementById('googleBtn');
  if (gb) gb.onclick = () => googleLogin(state);
  // account
  const lo = document.getElementById('logoutBtn');
  if (lo) lo.onclick = () => { setToken(''); state.user = null; location.hash = '#/'; };
  // chat page
  if (document.getElementById('chatBody')) setupChat(state, document.getElementById('chatBody'), document.getElementById('chatInput'), document.getElementById('chatSend'));
}

function currentProduct(state) {
  const m = location.hash.match(/^#\/product\/([^?]+)/);
  if (!m) return null;
  return (state.store.products || []).find(x => x.id === m[1]) || null;
}
function currentProductTitle(state, id) {
  if (!id) return '';
  const p = (state.store.products || []).find(x => x.id === id);
  return p ? (pick(p.title_i18n, p.title)) : '';
}
function addToCart(p, qty) {
  const c = readCart();
  const ex = c.find(i => i.id === p.id);
  if (ex) ex.qty += qty; else c.push({ id: p.id, title: pick(p.title_i18n, p.title), price_cents: p.price_cents, currency: p.currency, image: (p.images && p.images[0]) || '', qty });
  writeCart(c); toast(t('add_cart'));
  const b = document.querySelector('.top-actions .icon-btn[title="' + t('cart') + '"]');
  if (b) { const x = b.querySelector('.badge'); if (x) x.textContent = cartCount(); }
}

function googleLogin(state) {
  const cid = state.store && state.store.settings && state.store.settings.google_client_id;
  if (!cid) { toast('Google sign-in is not configured'); return; }
  loadScript('https://accounts.google.com/gsi/client', () => {
    try {
      google.accounts.id.initialize({
        client_id: cid,
        callback: async resp => {
          try {
            const data = await api('/api/auth/google', { method: 'POST', body: { credential: resp.credential } });
            setToken(data.token); state.user = data.user; toast(t('login_title')); location.hash = '#/account';
          } catch (e) { toast(e.message); }
        },
      });
      google.accounts.id.prompt();
    } catch (e) { toast('Google sign-in unavailable'); }
  });
}

// ---------- chat (storefront) ----------
async function setupChat(state, bodyEl, inputEl, sendBtn) {
  const render = async () => {
    try {
      const msgs = await api('/api/chat/messages?nocache=' + Date.now(), { auth: true });
      bodyEl.innerHTML = msgs.map(m => `<div class="msg ${m.sender === 'admin' ? 'admin' : 'user'}">${esc(m.content)}</div>`).join('');
      bodyEl.scrollTop = bodyEl.scrollHeight;
    } catch (e) { bodyEl.innerHTML = `<div class="muted" style="font-size:13px">${esc(e.message)}</div>`; }
  };
  const send = async () => {
    const v = inputEl.value.trim(); if (!v) return;
    inputEl.value = '';
    try { await api('/api/chat/messages', { method: 'POST', body: { content: v }, auth: true }); await render(); } catch (e) { toast(e.message); }
  };
  sendBtn.onclick = send;
  inputEl.onkeydown = e => { if (e.key === 'Enter') send(); };
  await render();
}

// ---------- floating chat widget ----------
export function mountChatWidget(state) {
  const wrap = document.createElement('div');
  wrap.innerHTML = `
    <button class="chat-fab" id="chatFab" title="${t('cs_online')}">💬</button>
    <div class="chat-panel hidden" id="chatPanel">
      <div class="chat-head"><b>${t('chat_title')}</b><button id="chatClose" style="color:#fff;font-size:18px">✕</button></div>
      <div class="cs-links" id="csLinks"></div>
      <div class="chat-body" id="chatBodyW"></div>
      <div class="chat-input"><input id="chatInputW" placeholder="${t('chat_input')}"><button class="btn btn-primary btn-sm" id="chatSendW">${t('chat_send')}</button></div>
    </div>`;
  document.body.appendChild(wrap);
  const fab = document.getElementById('chatFab');
  const panel = document.getElementById('chatPanel');
  fab.onclick = () => { panel.classList.toggle('hidden'); if (!panel.classList.contains('hidden')) loadWidgetChat(state); };
  document.getElementById('chatClose').onclick = () => panel.classList.add('hidden');
  // cs links
  const cs = state.store.cs || [];
  const links = cs.map(c => {
    if (c.kind === 'builtin') return '';
    let href = '#';
    if (c.kind === 'whatsapp') href = 'https://wa.me/' + (c.value || '').replace(/[^0-9]/g, '');
    else if (c.kind === 'telegram') href = (c.value && c.value.startsWith('http')) ? c.value : 'https://t.me/' + (c.value || '').replace('@', '');
    else if (c.kind === 'email') href = 'mailto:' + c.value;
    return `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(c.name || c.kind)}</a>`;
  }).join('');
  document.getElementById('csLinks').innerHTML = links;
}

function loadWidgetChat(state) {
  if (!state.user) { const b = document.getElementById('chatBodyW'); b.innerHTML = `<div class="muted" style="font-size:13px;text-align:center;padding:20px"><a href="#/login" style="color:var(--brand)">${t('login')}</a></div>`; return; }
  setupChat(state, document.getElementById('chatBodyW'), document.getElementById('chatInputW'), document.getElementById('chatSendW'));
}
