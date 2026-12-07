import { api, uploadImage, role, setRole, setAdminToken } from './api.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function money(cents, cur) { return (cents / 100).toFixed(2) + ' ' + (cur || 'USD'); }
function fmtDT(s) { return s ? s.slice(0, 16) : '—'; }
function fmtD(s) { return s ? s.slice(5, 10) : ''; }
function qs(id) { return document.getElementById(id); }
function toast(msg) {
  let box = qs('toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
  const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg;
  box.appendChild(d); setTimeout(() => d.remove(), 2600);
}
function modal(title, bodyHtml, onOk) {
  const mask = document.createElement('div');
  mask.className = 'modal-mask';
  mask.innerHTML = `<div class="modal"><h3>${title}</h3>${bodyHtml}<div class="modal-actions">
    <button class="btn btn-outline" data-cancel>取消</button>
    <button class="btn btn-primary" data-ok>确定</button></div></div>`;
  document.body.appendChild(mask);
  mask.querySelector('[data-cancel]').onclick = () => mask.remove();
  mask.querySelector('[data-ok]').onclick = () => { if (onOk(mask) !== false) mask.remove(); };
  return mask;
}

const STATUS = { pending: '待支付', paid: '待发货', shipped: '已发货', completed: '已完成', cancelled: '已取消' };
const STATUS_CLS = { pending: 'pending', paid: 'paid', shipped: 'shipped', completed: 'completed', cancelled: 'cancelled' };
function statusBadge(s) { return `<span class="badge-status ${STATUS_CLS[s] || ''}">${STATUS[s] || s}</span>`; }

function today() {
  const d = new Date();
  const w = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()];
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 星期${w}`;
}
function shortMoney(cents) {
  const n = (cents || 0) / 100;
  if (n >= 1000) return (n / 1000).toFixed(1) + 'k';
  return String(Math.round(n));
}
function kpi(cls, ico, val, lab, sub) {
  return `<div class="kpi ${cls}"><div class="ico">${ico}</div><div class="lab">${lab}</div><div class="val">${val}</div><div class="sub">${sub}</div></div>`;
}
function statusChip(lab, val) {
  return `<div class="status-chip"><b>${val}</b><span>${lab}</span></div>`;
}
function qa(href, ic, title, sub) {
  return `<a class="qa" href="${href}"><div class="ic">${ic}</div><div><b>${title}</b><div class="muted" style="font-size:12px">${sub}</div></div></a>`;
}

const NAV_GROUPS = [
  { name: '概览', items: [['dashboard', '仪表盘']] },
  { name: '商品', items: [['products', '商品管理'], ['categories', '分类管理']] },
  { name: '营销', items: [['activities', '主页活动'], ['sections', '栏目管理']] },
  { name: '交易', items: [['orders', '订单管理'], ['shipping', '发货统计'], ['quotes', '询价管理'], ['payment', '支付通道']] },
  { name: '客服', items: [['cs', '客服设置'], ['chat', '聊天客服']] },
  { name: '用户', items: [['users', '用户管理']] },
  { name: '设置', items: [['design', '站点设计'], ['domains', '域名管理']] },
];

export function renderAdmin(state, route) {
  if (!state.isOwner && role() !== 'admin') {
    renderAdminLogin(state);
    return;
  }
  const section = route.path === '/admin' || route.path === '' ? 'dashboard' : (route.seg[0] || 'dashboard');
  const logoutHtml = role() === 'admin' ? `<a href="#/" id="adminLogout" style="margin-bottom:10px">退出登录</a>` : '';
  const navHtml = NAV_GROUPS.map(g => `<div class="side-group">${g.name}</div>` + g.items.map(n => `<a href="#/admin/${n[0] === 'dashboard' ? '' : n[0]}" data-sec="${n[0]}" class="${n[0] === section ? 'active' : ''}">${n[1]}</a>`).join('')).join('');
  state.root.innerHTML = `<div class="admin">
    <aside class="admin-side">
      <div class="brand">🧪 商家后台</div>
      <a href="#/" style="margin-bottom:10px">← 返回商城</a>
      ${logoutHtml}
      ${navHtml}
    </aside>
    <div class="admin-main" id="adminContent"><div class="muted" style="text-align:center;padding:60px">加载中…</div></div>
  </div>`;
  const lo = qs('adminLogout');
  if (lo) lo.onclick = () => { setAdminToken(''); setRole(''); state.user = null; location.reload(); };
  renderSection(state, section, qs('adminContent'));
}

function renderAdminLogin(state) {
  state.root.innerHTML = `<div class="admin-login">
    <div class="login-card">
      <div class="login-brand">🧪 PeptaShop 商家后台</div>
      <div class="muted" style="margin:6px 0 18px">请用管理员账号登录后管理商城</div>
      <input id="admAccount" placeholder="邮箱或手机号" autocomplete="username">
      <input id="admPassword" type="password" placeholder="密码" autocomplete="current-password">
      <div id="admErr" style="color:#e5484d;min-height:18px;margin:6px 0;font-size:13px"></div>
      <button class="btn btn-primary" id="admLoginBtn" style="width:100%">登录后台</button>
      <a href="#/" style="display:block;text-align:center;margin-top:14px">← 返回商城</a>
    </div>
  </div>`;
  const acc = qs('admAccount'), pw = qs('admPassword'), err = qs('admErr'), btn = qs('admLoginBtn');
  const doLogin = async () => {
    err.textContent = '';
    if (!acc.value.trim() || !pw.value) { err.textContent = '请输入账号和密码'; return; }
    btn.disabled = true; btn.textContent = '登录中…';
    try {
      const d = await api('/api/auth/login', { method: 'POST', body: { account: acc.value.trim(), password: pw.value } });
      if (!d.user || d.user.role !== 'admin') { err.textContent = '该账号不是管理员'; setAdminToken(''); setRole(''); return; }
      setAdminToken(d.token); setRole(d.user.role); state.user = d.user;
      location.reload();
    } catch (e) {
      err.textContent = (e.message === 'invalid credentials') ? '账号或密码错误' : (e.message || '登录失败');
    } finally {
      btn.disabled = false; btn.textContent = '登录后台';
    }
  };
  btn.onclick = doLogin;
  pw.addEventListener('keydown', ev => { if (ev.key === 'Enter') doLogin(); });
}

async function renderSection(state, section, c) {
  if (section === 'dashboard') return dashboard(state, c);
  if (section === 'products') return adminProducts(state, c);
  if (section === 'categories') return adminCategories(state, c);
  if (section === 'activities') return adminActivities(state, c);
  if (section === 'sections') return adminSections(state, c);
  if (section === 'orders') return adminOrders(state, c);
  if (section === 'shipping') return adminShipping(state, c);
  if (section === 'quotes') return adminQuotes(state, c);
  if (section === 'payment') return adminPayment(state, c);
  if (section === 'cs') return adminCS(state, c);
  if (section === 'chat') return adminChat(state, c);
  if (section === 'users') return adminUsers(state, c);
  if (section === 'design') return adminDesign(state, c);
  if (section === 'domains') return adminDomains(state, c);
  c.innerHTML = '<div class="muted">未知页面</div>';
}

// ---------- dashboard ----------
async function dashboard(state, c) {
  let d;
  try { d = await api('/api/admin/dashboard'); } catch (e) { c.innerHTML = `<div class="muted">${esc(e.message)}</div>`; return; }
  const trend = d.trend || [];
  const maxV = Math.max(1, ...trend.map(t => t.revenue || 0));
  const bars = trend.map(t => {
    const h = Math.max(3, Math.round((t.revenue || 0) / maxV * 100));
    return `<div class="bar"><div class="v" style="height:${h}%">${t.revenue ? `<span>${shortMoney(t.revenue)}</span>` : ''}</div><div class="d">${fmtD(t.date)}</div></div>`;
  }).join('');
  const os = d.order_status || {};
  c.innerHTML = `
    <div class="admin-head">
      <div><h1>仪表盘</h1><div class="muted" style="font-size:13px">${today()}</div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <a class="btn btn-primary btn-sm" href="#/admin/products">＋ 发布商品</a>
        <a class="btn btn-outline btn-sm" href="#/admin/orders">处理订单</a>
        <a class="btn btn-outline btn-sm" href="#/admin/domains">绑定域名</a>
      </div>
    </div>
    <div class="kpis">
      ${kpi('a', '💰', money(d.today_revenue || 0), '今日营业额', `今日订单 ${d.today_orders || 0} 笔`)}
      ${kpi('b', '🧾', d.today_orders || 0, '今日订单', `本月订单 ${d.month_orders || 0} 笔`)}
      ${kpi('c', '⏳', d.today_pending_ship || 0, '今日待发货', `待发货订单 ${d.pending_ship || 0} 笔`)}
      ${kpi('d', '💬', d.new_quotes || 0, '待处理询价', `累计询价 ${(d.recent_quotes || []).length} 条`)}
    </div>
    <div class="kpis">
      ${kpi('e', '📈', money(d.month_revenue || 0), '本月营业额', `累计订单 ${d.total_orders || 0} 笔`)}
      ${kpi('f', '📦', d.today_shipped || 0, '今日发货', `本月发货 ${d.month_shipped || 0} 单`)}
      ${kpi('a', '✅', d.shipped_total || 0, '累计发货', `今年待发货 ${d.year_pending_ship || 0} 笔`)}
      ${kpi('b', '👥', d.users || 0, '注册用户', `待支付订单 ${d.pending_pay || 0} 笔`)}
    </div>
    <div class="panel"><h2>近 7 日销售趋势</h2>
      ${trend.length ? `<div class="chart">${bars}</div>` : '<p class="muted">暂无数据</p>'}
    </div>
    <div class="panel"><h2>订单状态</h2>
      <div class="ring-wrap">
        ${statusChip('待支付', os.pending || 0)}
        ${statusChip('待发货', os.paid || 0)}
        ${statusChip('已发货', os.shipped || 0)}
        ${statusChip('已完成', os.completed || 0)}
        ${statusChip('已取消', os.cancelled || 0)}
      </div>
    </div>
    <div class="panel"><h2>快捷操作</h2>
      <div class="quick-actions">
        ${qa('#/admin/products', '📦', '添加商品', '发布新产品到商城')}
        ${qa('#/admin/activities', '🎨', '主页活动', '上传/更换活动照片')}
        ${qa('#/admin/shipping', '🚚', '发货处理', '处理待发货订单')}
        ${qa('#/admin/domains', '🌐', '域名设置', '绑定独立域名')}
      </div>
    </div>
    <div class="panel"><h2>最近订单</h2>${recentOrders(d.recent_orders || [])}</div>
  `;
}

function recentOrders(list) {
  if (!list.length) return '<p class="muted">暂无订单</p>';
  return `<div class="table-wrap"><table class="tbl"><thead><tr><th>订单</th><th>客户</th><th>金额</th><th>状态</th><th>时间</th></tr></thead><tbody>
    ${list.map(o => `<tr><td>#${esc(o.id.slice(0, 8))}</td><td>${esc(o.customer_name || '—')}</td><td>${money(o.total_cents, o.currency)}</td><td>${statusBadge(o.status)}</td><td>${fmtDT(o.created_at)}</td></tr>`).join('')}
  </tbody></table></div>`;
}

// ---------- products ----------
async function adminProducts(state, c) {
  let products = [], cats = [], editing = null, q = '';
  try { [products, cats] = await Promise.all([api('/api/admin/products'), api('/api/admin/categories')]); }
  catch (e) { c.innerHTML = `<div class="muted">${esc(e.message)}</div>`; return; }
  const catOpts = cats.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('');

  function formHtml(p) {
    p = p || {};
    const imgs = p.images || [];
    const thumbs = imgs.map(im => `<div class="preview"><img src="${esc(im)}" alt=""></div>`).join('');
    return `<div class="panel" id="productForm"><h2>${p.id ? '编辑商品' : '新增商品'}</h2>
      <div class="form-row">
        <div class="form-group"><label>标题（英文）*</label><input class="input" id="f_title" value="${esc(p.title || '')}"></div>
        <div class="form-group"><label>中文标题</label><input class="input" id="f_titleZh" value="${esc((p.title_i18n && p.title_i18n.zh) || '')}"></div>
      </div>
      <div class="form-group"><label>简介（英文）</label><input class="input" id="f_summary" value="${esc(p.summary || '')}"></div>
      <div class="form-group"><label>中文简介</label><input class="input" id="f_summaryZh" value="${esc((p.summary_i18n && p.summary_i18n.zh) || '')}"></div>
      <div class="form-group"><label>描述（英文）</label><textarea class="input" id="f_desc">${esc(p.description || '')}</textarea></div>
      <div class="form-group"><label>中文描述</label><textarea class="input" id="f_descZh">${esc((p.description_i18n && p.description_i18n.zh) || '')}</textarea></div>
      <div class="form-row">
        <div class="form-group"><label>分类</label><select class="input" id="f_cat"><option value="">—</option>${catOpts}</select></div>
        <div class="form-group"><label>价格（美元）</label><input class="input" id="f_price" type="number" step="0.01" value="${esc(((p.price_cents || 0) / 100))}"></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>规格单位</label><input class="input" id="f_unit" value="${esc(p.unit || 'vial')}" placeholder="vial / box / mg"></div>
        <div class="form-group"><label>库存</label><input class="input" id="f_stock" type="number" value="${esc(p.stock || 0)}"></div>
        <div class="form-group"><label>纯度</label><input class="input" id="f_purity" value="${esc(p.purity || '')}"></div>
        <div class="form-group"><label>CAS</label><input class="input" id="f_cas" value="${esc(p.cas || '')}"></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>排序</label><input class="input" id="f_sort" type="number" value="${esc(p.sort || 0)}"></div>
        <div class="form-group"><label>上架/发布</label><select class="input" id="f_active"><option value="1" ${p.active !== 0 ? 'selected' : ''}>上架</option><option value="0" ${p.active === 0 ? 'selected' : ''}>下架</option></select></div>
        <div class="form-group"><label>首页精选</label><select class="input" id="f_featured"><option value="0" ${p.featured !== 1 ? 'selected' : ''}>否</option><option value="1" ${p.featured === 1 ? 'selected' : ''}>是</option></select></div>
      </div>
      <div class="form-group"><label>商品图片（可多张，点击上传）</label>
        <div class="img-upload"><div id="imgPreviews">${thumbs || '<div class="preview">+</div>'}</div><input type="file" id="f_imgs" multiple accept="image/*" style="font-size:13px"></div>
      </div>
      <div style="display:flex;gap:10px;margin-top:8px">
        <button class="btn btn-primary" id="saveProduct">保存并发布</button>
        <button class="btn btn-outline" id="cancelEdit">取消</button>
      </div>
    </div>`;
  }

  function rowHtml(p) {
    const im = (p.images && p.images[0]) || '';
    return `<tr>
      <td>${im ? `<img class="thumb-sm" src="${esc(im)}">` : '—'}</td>
      <td><b>${esc(p.title)}</b><div class="muted" style="font-size:12px">${esc((p.title_i18n && p.title_i18n.zh) || '')}</div></td>
      <td>${esc(p.category_name || '—')}</td>
      <td>${money(p.price_cents, p.currency)}</td>
      <td>${p.stock}</td>
      <td><span class="pill ${p.active ? 'on' : 'off'}">${p.active ? '已发布' : '未发布'}</span></td>
      <td style="white-space:nowrap">
        <button class="btn btn-ghost btn-sm" data-edit="${esc(p.id)}">编辑</button>
        <button class="btn ${p.active ? 'btn-outline' : 'btn-primary'} btn-sm" data-toggle="${esc(p.id)}">${p.active ? '下架' : '发布'}</button>
        <button class="btn btn-danger btn-sm" data-del="${esc(p.id)}">删除</button>
      </td>
    </tr>`;
  }

  function renderList() {
    const filtered = q ? products.filter(p => (p.title + ' ' + ((p.title_i18n && p.title_i18n.zh) || '')).toLowerCase().includes(q.toLowerCase())) : products;
    c.innerHTML = `<div class="admin-head"><h1>商品管理</h1><button class="btn btn-primary" id="addProduct">＋ 新增商品</button></div>
      <div class="toolbar"><input class="input" id="prodSearch" placeholder="搜索商品标题…" value="${esc(q)}"></div>
      ${editing != null ? formHtml(products.find(x => x.id === editing)) : ''}
      <div class="panel"><h2>全部商品（${filtered.length}）</h2>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>图</th><th>标题</th><th>分类</th><th>价格</th><th>库存</th><th>状态</th><th>操作</th></tr></thead><tbody>
      ${filtered.map(rowHtml).join('') || '<tr><td colspan="7" class="muted">暂无商品</td></tr>'}</tbody></table></div></div>`;
    wire();
  }

  function wire() {
    const add = qs('addProduct');
    if (add) add.onclick = () => { editing = ''; renderList(); };
    const search = qs('prodSearch');
    if (search) search.oninput = () => { q = search.value; renderList(); };
    const cancel = qs('cancelEdit');
    if (cancel) cancel.onclick = () => { editing = null; renderList(); };
    const form = qs('productForm');
    if (form) {
      const sel = form.querySelector('#f_cat');
      if (sel) sel.value = editing ? (products.find(x => x.id === editing) || {}).category_id || '' : '';
      let images = editing ? [...(products.find(x => x.id === editing) || {}).images || []] : [];
      const fi = qs('f_imgs');
      if (fi) fi.onchange = async () => {
        for (const f of fi.files) { try { images.push(await uploadImage(f)); } catch (e) { toast(e.message); } }
        refreshPreviews(images); fi.value = '';
      };
      qs('saveProduct').onclick = async () => {
        const body = {
          title: qs('f_title').value.trim(),
          title_i18n: { en: qs('f_title').value.trim(), zh: qs('f_titleZh').value.trim() },
          summary: qs('f_summary').value.trim(),
          summary_i18n: { en: qs('f_summary').value.trim(), zh: qs('f_summaryZh').value.trim() },
          description: qs('f_desc').value.trim(),
          description_i18n: { en: qs('f_desc').value.trim(), zh: qs('f_descZh').value.trim() },
          category_id: qs('f_cat').value,
          price_cents: Math.round(parseFloat(qs('f_price').value || '0') * 100),
          currency: 'USD', unit: qs('f_unit').value.trim() || 'vial',
          stock: parseInt(qs('f_stock').value || '0', 10),
          purity: qs('f_purity').value.trim(), cas: qs('f_cas').value.trim(),
          sort: parseInt(qs('f_sort').value || '0', 10),
          active: parseInt(qs('f_active').value, 10),
          featured: parseInt(qs('f_featured').value, 10),
          images,
        };
        if (!body.title) { toast('请填写标题'); return; }
        try {
          if (editing) await api('/api/admin/products/' + editing, { method: 'PUT', body });
          else await api('/api/admin/products', { method: 'POST', body });
          toast('已保存'); editing = null; products = await api('/api/admin/products'); renderList();
        } catch (e) { toast(e.message); }
      };
    }
    c.querySelectorAll('button[data-edit]').forEach(b => b.onclick = () => { editing = b.dataset.edit; renderList(); });
    c.querySelectorAll('button[data-toggle]').forEach(b => b.onclick = async () => {
      const p = products.find(x => x.id === b.dataset.toggle);
      try {
        await api('/api/admin/products/' + p.id, { method: 'PUT', body: { ...p, active: p.active ? 0 : 1 } });
        toast(p.active ? '已下架' : '已发布'); products = await api('/api/admin/products'); renderList();
      } catch (e) { toast(e.message); }
    });
    c.querySelectorAll('button[data-del]').forEach(b => b.onclick = async () => {
      if (!confirm('确认删除该商品？')) return;
      try { await api('/api/admin/products/' + b.dataset.del, { method: 'DELETE' }); toast('已删除'); products = await api('/api/admin/products'); renderList(); } catch (e) { toast(e.message); }
    });
  }

  function refreshPreviews(images) {
    const box = qs('imgPreviews');
    if (!box) return;
    box.innerHTML = images.map(im => `<div class="preview"><img src="${esc(im)}" alt=""></div>`).join('') || '<div class="preview">+</div>';
  }

  renderList();
}

// ---------- categories ----------
async function adminCategories(state, c) {
  let cats = [];
  try { cats = await api('/api/admin/categories'); } catch (e) { c.innerHTML = `<div class="muted">${esc(e.message)}</div>`; return; }
  function render() {
    c.innerHTML = `<div class="admin-head"><h1>分类管理</h1><button class="btn btn-primary" id="addCat">＋ 新增分类</button></div>
      <div class="panel" id="catForm" style="display:none"><h2>新增分类</h2>
        <div class="form-row">
          <div class="form-group"><label>名称（英文）</label><input class="input" id="c_name"></div>
          <div class="form-group"><label>中文名称</label><input class="input" id="c_nameZh"></div>
          <div class="form-group"><label>Slug</label><input class="input" id="c_slug"></div>
          <div class="form-group"><label>排序</label><input class="input" id="c_sort" type="number" value="0"></div>
        </div>
        <button class="btn btn-primary" id="saveCat">保存</button></div>
      <div class="panel"><div class="table-wrap"><table class="tbl"><thead><tr><th>名称</th><th>Slug</th><th>商品数</th><th>状态</th><th>操作</th></tr></thead><tbody>
      ${cats.map(x => `<tr><td>${esc(x.name)} / ${esc((x.name_i18n && x.name_i18n.zh) || '')}</td><td>${esc(x.slug)}</td><td>${x.product_count}</td><td><span class="pill ${x.active ? 'on' : 'off'}">${x.active ? '启用' : '停用'}</span></td><td><button class="btn btn-danger btn-sm" data-del="${esc(x.id)}">删除</button></td></tr>`).join('')}
      </tbody></table></div></div>`;
    qs('addCat').onclick = () => { qs('catForm').style.display = 'block'; };
    qs('saveCat').onclick = async () => {
      const body = { name: qs('c_name').value.trim(), name_i18n: { en: qs('c_name').value.trim(), zh: qs('c_nameZh').value.trim() }, slug: qs('c_slug').value.trim(), sort: parseInt(qs('c_sort').value || '0', 10), active: 1 };
      if (!body.name) { toast('请填写名称'); return; }
      try { await api('/api/admin/categories', { method: 'POST', body }); toast('已保存'); cats = await api('/api/admin/categories'); render(); } catch (e) { toast(e.message); }
    };
    c.querySelectorAll('button[data-del]').forEach(b => b.onclick = async () => {
      if (!confirm('确认删除？')) return;
      try { await api('/api/admin/categories/' + b.dataset.del, { method: 'DELETE' }); toast('已删除'); cats = await api('/api/admin/categories'); render(); } catch (e) { toast(e.message); }
    });
  }
  render();
}

// ---------- activities ----------
async function adminActivities(state, c) {
  let acts = [];
  try { acts = await api('/api/admin/activities'); } catch (e) { c.innerHTML = `<div class="muted">${esc(e.message)}</div>`; return; }
  function formHtml(a) {
    a = a || {};
    return `<div class="panel" id="actForm"><h2>${a.id ? '编辑活动' : '新增活动'}</h2>
      <div class="form-row">
        <div class="form-group"><label>标题（英文）</label><input class="input" id="a_title" value="${esc(a.title || '')}"></div>
        <div class="form-group"><label>中文标题</label><input class="input" id="a_titleZh" value="${esc((a.title_i18n && a.title_i18n.zh) || '')}"></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>副标题（英文）</label><input class="input" id="a_sub" value="${esc(a.subtitle || '')}"></div>
        <div class="form-group"><label>中文副标题</label><input class="input" id="a_subZh" value="${esc((a.subtitle_i18n && a.subtitle_i18n.zh) || '')}"></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>跳转链接</label><input class="input" id="a_link" value="${esc(a.link || '')}" placeholder="#/products"></div>
        <div class="form-group"><label>排序</label><input class="input" id="a_sort" type="number" value="${esc(a.sort || 0)}"></div>
        <div class="form-group"><label>启用</label><select class="input" id="a_active"><option value="1" ${a.active !== 0 ? 'selected' : ''}>是</option><option value="0" ${a.active === 0 ? 'selected' : ''}>否</option></select></div>
      </div>
      <div class="form-group"><label>活动照片（点击上传，用于主页 Banner）</label>
        <div class="img-upload"><div class="preview" id="aImgPrev">${a.image ? `<img src="${esc(a.image)}" alt="">` : '+'}</div><input type="file" id="a_img" accept="image/*" style="font-size:13px"></div>
      </div>
      <div style="display:flex;gap:10px;margin-top:8px"><button class="btn btn-primary" id="saveAct">保存</button><button class="btn btn-outline" id="cancelAct">取消</button></div>
    </div>`;
  }
  function render() {
    c.innerHTML = `<div class="admin-head"><h1>主页活动</h1><button class="btn btn-primary" id="addAct">＋ 新增活动</button></div>
      <p class="muted" style="margin-bottom:14px">在这里给主页添加/更换活动照片和文案，保存后商城首页立即更新。</p>
      ${editing !== null ? formHtml(acts.find(x => x.id === editing)) : ''}
      <div class="grid grid-3">${acts.map(a => `
        <div class="prod-card"><div class="img">${a.image ? `<img src="${esc(a.image)}" alt="">` : '<span class="ph">🖼</span>'}</div>
        <div class="body"><h3>${esc(a.title)}</h3><span class="cat">${esc(a.subtitle)}</span>
        <div style="margin-top:10px;display:flex;gap:8px"><span class="pill ${a.active ? 'on' : 'off'}">${a.active ? '启用' : '停用'}</span>
        <button class="btn btn-ghost btn-sm" data-edit="${esc(a.id)}">编辑</button><button class="btn btn-danger btn-sm" data-del="${esc(a.id)}">删除</button></div></div></div>`).join('')}
      </div>`;
    const add = qs('addAct');
    if (add) add.onclick = () => { editing = ''; render(); };
    const cancel = qs('cancelAct');
    if (cancel) cancel.onclick = () => { editing = null; render(); };
    const form = qs('actForm');
    if (form) {
      let image = editing ? (acts.find(x => x.id === editing) || {}).image || '' : '';
      const fi = qs('a_img');
      if (fi) fi.onchange = async () => {
        const f = fi.files[0]; if (!f) return;
        try { image = await uploadImage(f); qs('aImgPrev').innerHTML = `<img src="${esc(image)}" alt="">`; } catch (e) { toast(e.message); }
      };
      qs('saveAct').onclick = async () => {
        const body = {
          title: qs('a_title').value.trim(),
          title_i18n: { en: qs('a_title').value.trim(), zh: qs('a_titleZh').value.trim() },
          subtitle: qs('a_sub').value.trim(),
          subtitle_i18n: { en: qs('a_sub').value.trim(), zh: qs('a_subZh').value.trim() },
          link: qs('a_link').value.trim(), sort: parseInt(qs('a_sort').value || '0', 10),
          active: parseInt(qs('a_active').value, 10), image,
        };
        if (!body.title) { toast('请填写标题'); return; }
        try {
          if (editing) await api('/api/admin/activities/' + editing, { method: 'PUT', body });
          else await api('/api/admin/activities', { method: 'POST', body });
          toast('已保存'); acts = await api('/api/admin/activities'); editing = null; render();
        } catch (e) { toast(e.message); }
      };
    }
    c.querySelectorAll('button[data-edit]').forEach(b => b.onclick = () => { editing = b.dataset.edit; render(); });
    c.querySelectorAll('button[data-del]').forEach(b => b.onclick = async () => {
      if (!confirm('确认删除？')) return;
      try { await api('/api/admin/activities/' + b.dataset.del, { method: 'DELETE' }); toast('已删除'); acts = await api('/api/admin/activities'); render(); } catch (e) { toast(e.message); }
    });
  }
  let editing = null;
  render();
}

// ---------- home sections ----------
async function adminSections(state, c) {
  let list = [];
  let editing = null;
  try { list = await api('/api/admin/sections'); } catch (e) { c.innerHTML = `<div class="muted">${esc(e.message)}</div>`; return; }
  function formHtml(s) {
    s = s || {};
    return `<div class="panel" id="secForm"><h2>${s.id ? '编辑栏目' : '新增栏目'}</h2>
      <div class="form-row">
        <div class="form-group"><label>栏目标题</label><input class="input" id="s_title" value="${esc(s.title || '')}" placeholder="如：为什么选择我们"></div>
        <div class="form-group"><label>标识 key（hero=首页大图，其余为图文栏目）</label><input class="input" id="s_key" value="${esc(s.key || '')}" placeholder="about"></div>
      </div>
      <div class="form-group"><label>副标题</label><input class="input" id="s_sub" value="${esc(s.subtitle || '')}"></div>
      <div class="form-group"><label>正文文字</label><textarea class="input" id="s_content" rows="3">${esc(s.content || '')}</textarea></div>
      <div class="form-row">
        <div class="form-group"><label>按钮链接（可空）</label><input class="input" id="s_link" value="${esc(s.link || '')}" placeholder="#/quote"></div>
        <div class="form-group"><label>排序</label><input class="input" id="s_sort" type="number" value="${esc(s.sort || 0)}"></div>
        <div class="form-group"><label>显示</label><select class="input" id="s_enabled"><option value="1" ${s.enabled !== 0 ? 'selected' : ''}>是</option><option value="0" ${s.enabled === 0 ? 'selected' : ''}>否</option></select></div>
      </div>
      <div class="form-group"><label>栏目照片（点击上传）</label>
        <div class="img-upload"><div class="preview" id="sImgPrev">${s.image ? `<img src="${esc(s.image)}" alt="">` : '+'}</div><input type="file" id="s_img" accept="image/*" style="font-size:13px"></div>
      </div>
      <div style="display:flex;gap:10px;margin-top:8px"><button class="btn btn-primary" id="saveSec">保存</button><button class="btn btn-outline" id="cancelSec">取消</button></div>
    </div>`;
  }
  function render() {
    c.innerHTML = `<div class="admin-head"><h1>栏目管理</h1><button class="btn btn-primary" id="addSec">＋ 新增栏目</button></div>
      <p class="muted" style="margin-bottom:14px">在这里修改主页文字并上传照片；hero 为首页顶部大图区，其余栏目按排序依次展示为图文块，保存后商城首页立即更新。</p>
      ${editing !== null ? formHtml(list.find(x => x.id === editing)) : ''}
      <div class="grid grid-3">${list.map(s => `
        <div class="prod-card"><div class="img">${s.image ? `<img src="${esc(s.image)}" alt="">` : '<span class="ph">🖼</span>'}</div>
        <div class="body"><h3>${esc(s.title || '未命名栏目')}</h3><span class="cat">${esc(s.key)} · 排序 ${esc(s.sort)}</span>
        <div style="margin-top:10px;display:flex;gap:8px"><span class="pill ${s.enabled ? 'on' : 'off'}">${s.enabled ? '显示' : '隐藏'}</span>
        <button class="btn btn-ghost btn-sm" data-edit="${esc(s.id)}">编辑</button><button class="btn btn-danger btn-sm" data-del="${esc(s.id)}">删除</button></div></div></div>`).join('')}
      </div>`;
    const add = qs('addSec');
    if (add) add.onclick = () => { editing = ''; render(); };
    const cancel = qs('cancelSec');
    if (cancel) cancel.onclick = () => { editing = null; render(); };
    const form = qs('secForm');
    if (form) {
      let image = editing ? (list.find(x => x.id === editing) || {}).image || '' : '';
      const fi = qs('s_img');
      if (fi) fi.onchange = async () => {
        const f = fi.files[0]; if (!f) return;
        try { image = await uploadImage(f); qs('sImgPrev').innerHTML = `<img src="${esc(image)}" alt="">`; } catch (e) { toast(e.message); }
      };
      qs('saveSec').onclick = async () => {
        const body = {
          key: qs('s_key').value.trim(),
          title: qs('s_title').value.trim(),
          subtitle: qs('s_sub').value.trim(),
          content: qs('s_content').value.trim(),
          link: qs('s_link').value.trim(),
          sort: parseInt(qs('s_sort').value || '0', 10),
          enabled: parseInt(qs('s_enabled').value, 10),
          image,
        };
        if (!body.title) { toast('请填写栏目标题'); return; }
        try {
          if (editing) await api('/api/admin/sections/' + editing, { method: 'PUT', body });
          else await api('/api/admin/sections', { method: 'POST', body });
          toast('已保存'); list = await api('/api/admin/sections'); editing = null; render();
        } catch (e) { toast(e.message); }
      };
    }
    c.querySelectorAll('button[data-edit]').forEach(b => b.onclick = () => { editing = b.dataset.edit; render(); });
    c.querySelectorAll('button[data-del]').forEach(b => b.onclick = async () => {
      if (!confirm('确认删除？')) return;
      try { await api('/api/admin/sections/' + b.dataset.del, { method: 'DELETE' }); toast('已删除'); list = await api('/api/admin/sections'); render(); } catch (e) { toast(e.message); }
    });
  }
  render();
}

// ---------- payment ----------
const PAY_FIELDS = {
  stripe: [['publishable_key', 'Publishable Key'], ['secret_key', 'Secret Key'], ['webhook_secret', 'Webhook Secret']],
  paypal: [['email', 'PayPal 邮箱'], ['client_id', 'Client ID']],
  bank: [['account_name', '账户名'], ['account_number', '账号'], ['bank_name', '银行名称'], ['swift', 'SWIFT'], ['note', '备注']],
  usdt: [['network', '网络 (TRC20/ERC20)'], ['address', '收款地址']],
};
async function adminPayment(state, c) {
  let list = [];
  try { list = await api('/api/admin/payment'); } catch (e) { c.innerHTML = `<div class="muted">${esc(e.message)}</div>`; return; }
  c.innerHTML = `<div class="admin-head"><h1>支付通道</h1></div>
    <p class="muted" style="margin-bottom:14px">配置各支付方式后开启开关；Stripe/PayPal 需填入真实密钥才能收款，密钥只保存在后端。</p>
    ${list.map(p => {
      const fields = PAY_FIELDS[p.provider] || [];
      const cfg = p.config || {};
      return `<div class="panel"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <h2>${esc(p.name)} <span class="muted" style="font-weight:400;font-size:12px">(${esc(p.provider)})</span></h2>
        <label><input type="checkbox" data-enable="${esc(p.id)}" ${p.enabled ? 'checked' : ''} style="margin-right:6px">启用</label>
      </div>
      <div class="grid grid-2">${fields.map(f => `<div class="form-group"><label>${esc(f[1])}</label><input class="input" data-k="${esc(p.id)}:${esc(f[0])}" value="${esc(cfg[f[0]] || '')}" type="${f[0].indexOf('key') > -1 || f[0] === 'secret' || f[0] === 'webhook' ? 'password' : 'text'}"></div>`).join('')}</div>
      <button class="btn btn-primary btn-sm" data-save="${esc(p.id)}">保存配置</button></div>`;
    }).join('')}`;
  c.querySelectorAll('input[data-enable]').forEach(cb => cb.onchange = async () => {
    const id = cb.dataset.enable;
    const item = list.find(x => x.id === id);
    try { await api('/api/admin/payment/' + id, { method: 'PUT', body: { enabled: cb.checked ? 1 : 0, config: item.config } }); toast('已更新'); } catch (e) { toast(e.message); }
  });
  c.querySelectorAll('button[data-save]').forEach(b => b.onclick = async () => {
    const id = b.dataset.save;
    const item = list.find(x => x.id === id);
    const cfg = { ...(item.config || {}) };
    c.querySelectorAll(`input[data-k^="${id}:"]`).forEach(inp => { cfg[inp.dataset.k.split(':')[1]] = inp.value; });
    try { await api('/api/admin/payment/' + id, { method: 'PUT', body: { enabled: item.enabled, config: cfg } }); toast('已保存'); } catch (e) { toast(e.message); }
  });
}

// ---------- cs ----------
async function adminCS(state, c) {
  let list = [];
  try { list = await api('/api/admin/cs'); } catch (e) { c.innerHTML = `<div class="muted">${esc(e.message)}</div>`; return; }
  const kinds = { whatsapp: 'WhatsApp', telegram: 'Telegram', email: 'Email', builtin: '内置在线客服' };
  function render() {
    c.innerHTML = `<div class="admin-head"><h1>客服设置</h1><button class="btn btn-primary" id="addCs">＋ 新增客服通道</button></div>
      <div class="panel" id="csForm" style="display:none"><h2>新增客服</h2>
        <div class="form-row">
          <div class="form-group"><label>类型</label><select class="input" id="cs_kind">${Object.keys(kinds).map(k => `<option value="${k}">${kinds[k]}</option>`).join('')}</select></div>
          <div class="form-group"><label>名称</label><input class="input" id="cs_name"></div>
          <div class="form-group"><label>号码/链接/邮箱</label><input class="input" id="cs_value" placeholder="如 +8613800000000 或 t.me/xxx"></div>
          <div class="form-group"><label>排序</label><input class="input" id="cs_sort" type="number" value="0"></div>
        </div>
        <button class="btn btn-primary" id="saveCs">保存</button></div>
      <div class="panel"><div class="table-wrap"><table class="tbl"><thead><tr><th>类型</th><th>名称</th><th>值</th><th>状态</th><th>操作</th></tr></thead><tbody>
      ${list.map(x => `<tr><td>${esc(kinds[x.kind] || x.kind)}</td><td>${esc(x.name)}</td><td>${esc(x.value)}</td>
        <td><span class="pill ${x.enabled ? 'on' : 'off'}">${x.enabled ? '启用' : '停用'}</span></td>
        <td style="white-space:nowrap"><button class="btn btn-ghost btn-sm" data-toggle="${esc(x.id)}">${x.enabled ? '停用' : '启用'}</button> <button class="btn btn-danger btn-sm" data-del="${esc(x.id)}">删除</button></td></tr>`).join('')}
      </tbody></table></div></div>`;
    qs('addCs').onclick = () => { qs('csForm').style.display = 'block'; };
    qs('saveCs').onclick = async () => {
      const body = { kind: qs('cs_kind').value, name: qs('cs_name').value.trim() || kinds[qs('cs_kind').value], value: qs('cs_value').value.trim(), sort: parseInt(qs('cs_sort').value || '0', 10), enabled: 1 };
      try { await api('/api/admin/cs', { method: 'POST', body }); toast('已保存'); list = await api('/api/admin/cs'); render(); } catch (e) { toast(e.message); }
    };
    c.querySelectorAll('button[data-toggle]').forEach(b => b.onclick = async () => {
      const x = list.find(i => i.id === b.dataset.toggle);
      try { await api('/api/admin/cs/' + x.id, { method: 'PUT', body: { kind: x.kind, name: x.name, value: x.value, sort: x.sort, enabled: x.enabled ? 0 : 1 } }); toast('已更新'); list = await api('/api/admin/cs'); render(); } catch (e) { toast(e.message); }
    });
    c.querySelectorAll('button[data-del]').forEach(b => b.onclick = async () => {
      if (!confirm('确认删除？')) return;
      try { await api('/api/admin/cs/' + b.dataset.del, { method: 'DELETE' }); toast('已删除'); list = await api('/api/admin/cs'); render(); } catch (e) { toast(e.message); }
    });
  }
  render();
}

// ---------- orders ----------
async function adminOrders(state, c) {
  let list = [], filter = 'all';
  try { list = await api('/api/admin/orders'); } catch (e) { c.innerHTML = `<div class="muted">${esc(e.message)}</div>`; return; }
  const TABS = [['all', '全部'], ['pending', '待支付'], ['paid', '待发货'], ['shipped', '已发货'], ['completed', '已完成'], ['cancelled', '已取消']];
  function render() {
    const filtered = filter === 'all' ? list : list.filter(o => o.status === filter);
    c.innerHTML = `<div class="admin-head"><h1>订单管理</h1></div>
      <div class="tabs">${TABS.map(t => `<button class="tab ${filter === t[0] ? 'on' : ''}" data-f="${t[0]}">${t[1]} (${t[0] === 'all' ? list.length : list.filter(o => o.status === t[0]).length})</button>`).join('')}</div>
      <div class="panel"><div class="table-wrap"><table class="tbl"><thead><tr><th>订单</th><th>客户</th><th>金额</th><th>支付</th><th>状态</th><th>时间</th><th>操作</th></tr></thead><tbody>
      ${filtered.map(o => `<tr><td>#${esc(o.id.slice(0, 8))}</td><td>${esc(o.customer_name || '—')}<div class="muted" style="font-size:12px">${esc(o.customer_email || '')} ${esc(o.customer_phone || '')}</div></td><td>${money(o.total_cents, o.currency)}</td><td>${esc(o.payment_provider || '—')}</td>
        <td>${statusBadge(o.status)}</td><td>${fmtDT(o.created_at)}</td>
        <td style="white-space:nowrap"><button class="btn btn-ghost btn-sm" data-view="${esc(o.id)}">详情</button> ${o.status === 'paid' ? `<button class="btn btn-primary btn-sm" data-ship="${esc(o.id)}">发货</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">暂无订单</td></tr>'}
      </tbody></table></div></div>`;
    c.querySelectorAll('.tab').forEach(b => b.onclick = () => { filter = b.dataset.f; render(); });
    c.querySelectorAll('button[data-view]').forEach(b => b.onclick = () => { orderDetail(list.find(x => x.id === b.dataset.view)); });
    c.querySelectorAll('button[data-ship]').forEach(b => b.onclick = () => { shipOrder(b.dataset.ship, async () => { list = await api('/api/admin/orders'); render(); }); });
  }
  render();
}

function orderDetail(o) {
  if (!o) return;
  let items = [];
  try { const a = JSON.parse(o.items || '[]'); items = Array.isArray(a) ? a : []; } catch (e) { items = []; }
  modal('订单详情 #' + o.id.slice(0, 8), `
    <div class="form-group"><label>客户</label><div>${esc(o.customer_name || '—')} · ${esc(o.customer_email || '')} · ${esc(o.customer_phone || '')}</div></div>
    <div class="form-group"><label>收货地址</label><div>${esc(o.shipping_address || '—')}</div></div>
    <div class="form-group"><label>商品</label><div>${items.length ? items.map(it => `<div>${esc(it.title || it.name || '商品')} × ${esc(it.qty || it.quantity || 1)}</div>`).join('') : '—'}</div></div>
    <div class="form-group"><label>金额</label><div>${money(o.total_cents, o.currency)}</div></div>
    <div class="form-group"><label>物流单号</label><div>${esc(o.tracking_no || '—')}</div></div>
    <div class="form-group"><label>备注</label><div>${esc(o.note || '—')}</div></div>
  `, () => {});
}

function shipOrder(id, done) {
  modal('订单发货', `<div class="form-group"><label>物流单号（可留空）</label><input class="input" id="shipTrack" placeholder="填入运单号"></div>`, (m) => {
    const t = m.querySelector('#shipTrack').value.trim();
    api('/api/admin/orders/' + id + '/ship', { method: 'PUT', body: { tracking_no: t } })
      .then(() => { toast('已发货'); done(); })
      .catch(e => toast(e.message));
  });
}

// ---------- shipping ----------
async function adminShipping(state, c) {
  let d, orders;
  try {
    [d, orders] = await Promise.all([api('/api/admin/dashboard'), api('/api/admin/orders')]);
  } catch (e) { c.innerHTML = `<div class="muted">${esc(e.message)}</div>`; return; }
  const pending = orders.filter(o => o.status === 'paid');
  const shipped = orders.filter(o => o.status === 'shipped' || o.status === 'completed');
  c.innerHTML = `<div class="admin-head"><h1>发货统计</h1></div>
    <div class="kpis">
      ${kpi('f', '📦', d.today_shipped || 0, '今日发货', '今天发出的订单')}
      ${kpi('b', '🗓', d.month_shipped || 0, '本月发货', '本月累计发出')}
      ${kpi('a', '✅', d.shipped_total || 0, '累计发货', '历史累计发出')}
      ${kpi('c', '⏳', d.pending_ship || 0, '待发货', '已付款未发货')}
    </div>
    <div class="panel"><h2>待发货订单（${pending.length}）</h2>
      ${pending.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>订单</th><th>客户</th><th>收货地址</th><th>金额</th><th>操作</th></tr></thead><tbody>
        ${pending.map(o => `<tr><td>#${esc(o.id.slice(0, 8))}</td><td>${esc(o.customer_name || '—')}<div class="muted" style="font-size:12px">${esc(o.customer_phone || '')}</div></td><td>${esc((o.shipping_address || '—').slice(0, 40))}</td><td>${money(o.total_cents, o.currency)}</td><td><button class="btn btn-primary btn-sm" data-ship="${esc(o.id)}">发货</button></td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted">暂无待发货订单</p>'}
    </div>
    <div class="panel"><h2>最近已发货</h2>
      ${shipped.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>订单</th><th>物流单号</th><th>发货时间</th><th>金额</th></tr></thead><tbody>
        ${shipped.slice(0, 20).map(o => `<tr><td>#${esc(o.id.slice(0, 8))}</td><td>${esc(o.tracking_no || '—')}</td><td>${fmtDT(o.shipped_at)}</td><td>${money(o.total_cents, o.currency)}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted">暂无已发货订单</p>'}
    </div>`;
  c.querySelectorAll('button[data-ship]').forEach(b => b.onclick = () => { shipOrder(b.dataset.ship, () => adminShipping(state, c)); });
}

// ---------- quotes ----------
async function adminQuotes(state, c) {
  let list = [];
  try { list = await api('/api/admin/quotes'); } catch (e) { c.innerHTML = `<div class="muted">${esc(e.message)}</div>`; return; }
  const st = { new: '新询价', replied: '已回复', closed: '已关闭' };
  c.innerHTML = `<div class="admin-head"><h1>询价管理</h1></div>
    <div class="panel"><div class="table-wrap"><table class="tbl"><thead><tr><th>产品</th><th>数量</th><th>客户</th><th>联系方式</th><th>需求</th><th>状态</th></tr></thead><tbody>
    ${list.map(q => `<tr><td>${esc(q.product_title || '—')}</td><td>${esc(q.quantity || '—')}</td><td>${esc(q.name || '—')}</td><td>${esc(q.email || '')} ${esc(q.phone || '')}</td><td>${esc(q.message || '—')}</td>
      <td><select class="input" data-q="${esc(q.id)}" style="width:auto">${Object.keys(st).map(s => `<option value="${s}" ${q.status === s ? 'selected' : ''}>${st[s]}</option>`).join('')}</select></td></tr>`).join('') || '<tr><td colspan="6" class="muted">暂无询价</td></tr>'}
    </tbody></table></div></div>`;
  c.querySelectorAll('select[data-q]').forEach(s => s.onchange = async () => {
    try { await api('/api/admin/quotes/' + s.dataset.q, { method: 'PUT', body: { status: s.value } }); toast('已更新'); } catch (e) { toast(e.message); }
  });
}

// ---------- users ----------
async function adminUsers(state, c) {
  let list = [];
  try { list = await api('/api/admin/users'); } catch (e) { c.innerHTML = `<div class="muted">${esc(e.message)}</div>`; return; }
  c.innerHTML = `<div class="admin-head"><h1>用户管理</h1></div>
    <div class="panel"><div class="table-wrap"><table class="tbl"><thead><tr><th>昵称</th><th>邮箱</th><th>手机</th><th>角色</th><th>注册时间</th></tr></thead><tbody>
    ${list.map(u => `<tr><td>${esc(u.display_name || '—')}</td><td>${esc(u.email || '—')}</td><td>${esc(u.phone || '—')}</td><td>${esc(u.role || 'customer')}</td><td>${fmtDT(u.created_at)}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">暂无用户</td></tr>'}
    </tbody></table></div></div>`;
}

// ---------- chat ----------
async function adminChat(state, c) {
  let convs = [];
  try { convs = await api('/api/admin/chat/conversations'); } catch (e) { c.innerHTML = `<div class="muted">${esc(e.message)}</div>`; return; }
  c.innerHTML = `<div class="admin-head"><h1>聊天客服</h1></div>
    <div class="admin" style="min-height:520px;grid-template-columns:280px 1fr">
      <div class="panel" id="convList" style="margin:0">${convs.map(x => `<div class="conv" data-u="${esc(x.user_id)}" style="padding:10px;border-radius:9px;cursor:pointer;border-bottom:1px solid var(--line)">
        <b>${esc(x.display_name || x.email || x.phone || x.user_id.slice(0, 8))}</b> ${x.unread ? `<span class="pill off">${x.unread}</span>` : ''}
        <div class="muted" style="font-size:12px">${esc((x.last_message || '').slice(0, 24))}</div></div>`).join('') || '<p class="muted">暂无会话</p>'}</div>
      <div class="panel" id="chatPane" style="margin:0;display:flex;flex-direction:column"><div id="chatMsgs" class="chat-body" style="flex:1;min-height:380px;overflow-y:auto"></div>
        <div class="chat-input"><input id="replyInput" placeholder="输入回复…"><button class="btn btn-primary btn-sm" id="replyBtn">发送</button></div></div>
    </div>`;
  let current = null;
  async function open(u) {
    current = u;
    try {
      const msgs = await api('/api/admin/chat/messages?user_id=' + encodeURIComponent(u) + '&t=' + Date.now());
      qs('chatMsgs').innerHTML = msgs.map(m => `<div class="msg ${m.sender === 'admin' ? 'user' : 'admin'}">${esc(m.content)}<div class="muted" style="font-size:10px;margin-top:2px">${esc(m.created_at)}</div></div>`).join('');
    } catch (e) { qs('chatMsgs').innerHTML = `<div class="muted">${esc(e.message)}</div>`; }
  }
  c.querySelectorAll('.conv').forEach(el => el.onclick = () => open(el.dataset.u));
  qs('replyBtn').onclick = async () => {
    if (!current) { toast('请先选择会话'); return; }
    const v = qs('replyInput').value.trim(); if (!v) return;
    try { await api('/api/admin/chat/reply', { method: 'POST', body: { user_id: current, content: v } }); qs('replyInput').value = ''; open(current); } catch (e) { toast(e.message); }
  };
}

// ---------- design (站点设计) ----------
async function adminDesign(state, c) {
  let s = {};
  try { s = await api('/api/admin/settings'); } catch (e) { c.innerHTML = `<div class="muted">${esc(e.message)}</div>`; return; }
  let logo = s.logo_url || '';
  const F = (k, label, type = 'text', ph = '') => `<div class="form-group"><label>${label}</label><input class="input" data-k="${k}" type="${type}" value="${esc(s[k] || '')}" placeholder="${ph}"></div>`;
  c.innerHTML = `<div class="admin-head"><h1>站点设计</h1></div>
    <div class="panel"><h2>品牌与外观</h2>
      <div class="form-row">${F('store_name', '商城名称（英文）')}${F('store_name_zh', '商城名称（中文）')}</div>
      <div class="form-group"><label>商城 Logo（点击上传，建议正方形）</label>
        <div class="img-upload"><div class="preview" id="logoPrev">${logo ? `<img src="${esc(logo)}" alt="">` : '+'}</div><input type="file" id="logoFile" accept="image/*" style="font-size:13px"></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>主题色（品牌色）</label><input class="color-input" data-k="theme_color" type="color" value="${esc(s.theme_color || '#6d28d9')}"></div>
        <div class="form-group"><label>默认货币</label><input class="input" data-k="default_currency" value="${esc(s.default_currency || 'USD')}"></div>
      </div>
    </div>
    <div class="panel"><h2>文案</h2>
      <div class="form-row">${F('store_tagline_en', '标语（英文）')}${F('store_tagline_zh', '标语（中文）')}</div>
      <div class="form-group"><label>页脚简介（英文）</label><textarea class="input" data-k="footer_about_en">${esc(s.footer_about_en || '')}</textarea></div>
      <div class="form-group"><label>页脚简介（中文）</label><textarea class="input" data-k="footer_about_zh">${esc(s.footer_about_zh || '')}</textarea></div>
    </div>
    <div class="panel"><h2>联系与登录</h2>
      <div class="form-row">${F('support_email', '客服邮箱')}${F('contact_whatsapp', 'WhatsApp 号码', 'text', '+86…')}</div>
      <div class="form-row">${F('contact_telegram', 'Telegram 链接', 'text', 't.me/…')}${F('google_client_id', 'Google OAuth Client ID')}</div>
    </div>
    <button class="btn btn-primary" id="saveDesign">保存全部设置</button>`;
  const lf = qs('logoFile');
  if (lf) lf.onchange = async () => {
    const f = lf.files[0]; if (!f) return;
    try { logo = await uploadImage(f); qs('logoPrev').innerHTML = `<img src="${esc(logo)}" alt="">`; } catch (e) { toast(e.message); }
  };
  qs('saveDesign').onclick = async () => {
    const body = {};
    c.querySelectorAll('[data-k]').forEach(el => { body[el.dataset.k] = el.value; });
    if (logo) body.logo_url = logo;
    try { await api('/api/admin/settings', { method: 'PUT', body }); toast('已保存'); } catch (e) { toast(e.message); }
  };
}

// ---------- domains ----------
async function adminDomains(state, c) {
  let list = [];
  try { list = await api('/api/admin/domains'); } catch (e) { c.innerHTML = `<div class="muted">${esc(e.message)}</div>`; return; }
  function render() {
    c.innerHTML = `<div class="admin-head"><h1>域名管理</h1></div>
      <div class="hint">添加你的独立域名（如 shop.yourbrand.com）。添加后请到域名服务商将域名 <b>CNAME</b> 解析到本应用地址 <b>q8t9dxfy0avt.tianacloud.site</b>，并在 Tiana 控制台完成域名绑定后即可生效。</div>
      <div class="panel"><h2>添加域名</h2>
        <div class="toolbar"><input class="input" id="newDomain" placeholder="例如 shop.example.com" style="min-width:280px"><button class="btn btn-primary" id="addDomain">＋ 添加域名</button></div>
      </div>
      <div class="panel"><h2>已添加域名（${list.length}）</h2>
        ${list.length ? list.map(x => `<div class="domain-row">
          <div><b>${esc(x.domain)}</b> ${x.is_primary ? '<span class="badge-status completed">主域名</span>' : ''} <span class="muted" style="font-size:12px">${esc(x.status)}</span></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${!x.is_primary ? `<button class="btn btn-ghost btn-sm" data-primary="${esc(x.id)}">设为主域名</button>` : ''}
            <button class="btn btn-danger btn-sm" data-del="${esc(x.id)}">删除</button>
          </div></div>`).join('') : '<p class="muted">暂无域名，请在上方添加。</p>'}
      </div>`;
    qs('addDomain').onclick = async () => {
      const v = qs('newDomain').value.trim();
      if (!v) { toast('请输入域名'); return; }
      try { await api('/api/admin/domains', { method: 'POST', body: { domain: v } }); toast('已添加'); list = await api('/api/admin/domains'); render(); } catch (e) { toast(e.message); }
    };
    c.querySelectorAll('button[data-primary]').forEach(b => b.onclick = async () => {
      try { await api('/api/admin/domains/' + b.dataset.primary + '/primary', { method: 'PUT' }); toast('已设为主域名'); list = await api('/api/admin/domains'); render(); } catch (e) { toast(e.message); }
    });
    c.querySelectorAll('button[data-del]').forEach(b => b.onclick = async () => {
      if (!confirm('确认删除该域名？')) return;
      try { await api('/api/admin/domains/' + b.dataset.del, { method: 'DELETE' }); toast('已删除'); list = await api('/api/admin/domains'); render(); } catch (e) { toast(e.message); }
    });
  }
  render();
}
