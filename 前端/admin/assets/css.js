// 样式（随入口模块内嵌，避免额外请求）
export const css = `
:root{
  --bg:#ffffff; --bg-soft:#f7f6fb; --bg-tint:#f3f1fe;
  --text:#1f2033; --muted:#667085; --line:#e7e5f0;
  --brand:#6d28d9; --brand-2:#8b5cf6; --brand-soft:#ede9fe;
  --ok:#16a34a; --warn:#d97706; --danger:#dc2626;
  --radius:14px; --shadow:0 10px 30px rgba(40,30,90,.08);
  --font:system-ui,-apple-system,"Segoe UI",Roboto,"PingFang SC","Microsoft YaHei",sans-serif;
}
*{box-sizing:border-box;margin:0;padding:0}
html,body{height:100%}
body{font-family:var(--font);color:var(--text);background:var(--bg);line-height:1.6;font-size:15px}
[dir=rtl] body{direction:rtl}
a{color:inherit;text-decoration:none}
img{max-width:100%;display:block}
button{font-family:inherit;cursor:pointer;border:none;background:none;color:inherit}
input,select,textarea{font-family:inherit;font-size:14px;color:var(--text)}
.container{max-width:1180px;margin:0 auto;padding:0 20px}
.muted{color:var(--muted)}
.hidden{display:none!important}
.spin{animation:sp 1s linear infinite}
@keyframes sp{to{transform:rotate(360deg)}}

/* buttons */
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:11px 18px;border-radius:11px;font-weight:600;font-size:14px;transition:.15s;border:1px solid transparent}
.btn-primary{background:var(--brand);color:#fff}
.btn-primary:hover{background:#5b21b6}
.btn-ghost{background:var(--brand-soft);color:var(--brand)}
.btn-ghost:hover{background:#ddd6fe}
.btn-outline{border-color:var(--line);color:var(--text)}
.btn-outline:hover{border-color:var(--brand);color:var(--brand)}
.btn-danger{background:#fee2e2;color:var(--danger)}
.btn-sm{padding:7px 12px;font-size:13px;border-radius:9px}
.btn:disabled{opacity:.55;cursor:not-allowed}

/* header */
.topbar{position:sticky;top:0;z-index:50;background:rgba(255,255,255,.9);backdrop-filter:blur(10px);border-bottom:1px solid var(--line)}
.topbar-inner{display:flex;align-items:center;gap:18px;height:64px}
.brand{display:flex;align-items:center;gap:10px;font-weight:800;font-size:19px;color:var(--text)}
.brand .logo{width:34px;height:34px;border-radius:9px;background:linear-gradient(135deg,var(--brand),var(--brand-2));color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800}
.nav{display:flex;align-items:center;gap:4px;margin-left:8px}
.nav a{padding:8px 12px;border-radius:9px;color:var(--muted);font-weight:500;font-size:14px}
.nav a:hover,.nav a.active{color:var(--brand);background:var(--brand-soft)}
.top-actions{margin-left:auto;display:flex;align-items:center;gap:8px}
.lang-select,.currency-select{appearance:none;border:1px solid var(--line);border-radius:9px;padding:7px 10px;font-size:13px;background:var(--bg)}
.icon-btn{width:40px;height:40px;border-radius:10px;display:flex;align-items:center;justify-content:center;position:relative;border:1px solid var(--line)}
.icon-btn:hover{border-color:var(--brand);color:var(--brand)}
.badge{position:absolute;top:-5px;right:-5px;background:var(--brand);color:#fff;font-size:11px;min-width:18px;height:18px;border-radius:9px;display:flex;align-items:center;justify-content:center;padding:0 4px}

/* hero */
.hero{position:relative;background:linear-gradient(180deg,var(--bg-tint),var(--bg));overflow:hidden}
.hero-inner{display:grid;grid-template-columns:1.1fr .9fr;gap:40px;align-items:center;padding:64px 0}
.hero h1{font-size:42px;line-height:1.15;letter-spacing:-.5px;margin-bottom:16px}
.hero p{font-size:18px;color:var(--muted);max-width:520px;margin-bottom:26px}
.hero-actions{display:flex;gap:12px;flex-wrap:wrap}
.hero-visual{display:flex;justify-content:center}
.hero-visual img,.hero-visual .ph{width:100%;max-width:480px;border-radius:20px;box-shadow:var(--shadow);aspect-ratio:16/10;object-fit:cover}
.hero-visual .ph{background:linear-gradient(135deg,#ede9fe,#f5f3ff);display:flex;align-items:center;justify-content:center;color:#a78bfa;font-size:15px}
.stats{display:flex;gap:14px;flex-wrap:wrap;margin-top:30px}
.stat{background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:12px 18px}
.stat b{display:block;font-size:24px}
.stat span{color:var(--muted);font-size:13px}

/* sections */
.section{padding:54px 0}
.section-title{font-size:28px;letter-spacing:-.4px;margin-bottom:6px}
.section-sub{color:var(--muted);margin-bottom:26px}
.sec-row{display:grid;grid-template-columns:1fr 1fr;gap:40px;align-items:center}
.sec-text h2{margin-bottom:8px}
.sec-content{color:var(--muted);max-width:620px;margin:14px 0;line-height:1.7}
.sec-media{display:flex;justify-content:center}
.sec-media img,.sec-media .ph{width:100%;max-width:480px;border-radius:18px;box-shadow:var(--shadow);aspect-ratio:16/10;object-fit:cover}
.sec-media .ph{background:linear-gradient(135deg,#ede9fe,#f5f3ff);display:flex;align-items:center;justify-content:center;color:#a78bfa;font-size:15px}
@media(max-width:860px){.sec-row{grid-template-columns:1fr;gap:22px}}
.grid{display:grid;gap:18px}
.grid-2{grid-template-columns:repeat(2,1fr)}
.grid-3{grid-template-columns:repeat(3,1fr)}
.grid-4{grid-template-columns:repeat(4,1fr)}
@media(max-width:900px){.grid-3,.grid-4{grid-template-columns:repeat(2,1fr)}.grid-2{grid-template-columns:1fr}}
@media(max-width:560px){.grid-3,.grid-4{grid-template-columns:1fr}}

/* category cards */
.cat-card{display:block;background:var(--bg);border:1px solid var(--line);border-radius:var(--radius);padding:22px;transition:.15s}
.cat-card:hover{border-color:var(--brand);box-shadow:var(--shadow);transform:translateY(-2px)}
.cat-card .ico{width:42px;height:42px;border-radius:11px;background:var(--brand-soft);color:var(--brand);display:flex;align-items:center;justify-content:center;margin-bottom:12px;font-weight:700}
.cat-card h3{font-size:17px;margin-bottom:4px}
.cat-card span{color:var(--muted);font-size:13px}

/* product cards */
.prod-card{background:var(--bg);border:1px solid var(--line);border-radius:var(--radius);overflow:hidden;display:flex;flex-direction:column;transition:.15s}
.prod-card:hover{border-color:var(--brand);box-shadow:var(--shadow)}
.prod-card .img{aspect-ratio:1/1;background:var(--bg-soft);display:flex;align-items:center;justify-content:center;overflow:hidden}
.prod-card .img img{width:100%;height:100%;object-fit:cover}
.prod-card .img .ph{color:#c4b5fd;font-size:13px}
.prod-card .body{padding:16px}
.prod-card h3{font-size:15px;font-weight:600;margin-bottom:6px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.prod-card .cat{font-size:12px;color:var(--muted)}
.prod-card .foot{display:flex;align-items:center;justify-content:space-between;margin-top:12px}
.price{font-weight:800;color:var(--brand)}

/* product detail */
.detail{display:grid;grid-template-columns:1fr 1fr;gap:40px;align-items:start}
@media(max-width:860px){.detail{grid-template-columns:1fr}}
.gallery .main{aspect-ratio:1/1;background:var(--bg-soft);border-radius:var(--radius);overflow:hidden;display:flex;align-items:center;justify-content:center;border:1px solid var(--line)}
.gallery .main img{width:100%;height:100%;object-fit:cover}
.gallery .main .ph{color:#c4b5fd}
.gallery .thumbs{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
.gallery .thumbs img{width:64px;height:64px;border-radius:9px;object-fit:cover;border:2px solid transparent;cursor:pointer}
.gallery .thumbs img.on{border-color:var(--brand)}
.detail h1{font-size:28px;margin-bottom:8px}
.detail .price{font-size:24px}
.spec-table{width:100%;border-collapse:collapse;margin:16px 0}
.spec-table td{padding:10px 0;border-bottom:1px solid var(--line);font-size:14px}
.spec-table td:first-child{color:var(--muted);width:40%}
.qty{display:inline-flex;align-items:center;border:1px solid var(--line);border-radius:10px;overflow:hidden}
.qty button{width:36px;height:36px;font-size:17px}
.qty input{width:52px;text-align:center;border:none;border-left:1px solid var(--line);border-right:1px solid var(--line);height:36px}

/* forms */
.card{background:var(--bg);border:1px solid var(--line);border-radius:var(--radius);padding:24px}
.form-group{margin-bottom:16px}
.form-group label{display:block;font-size:13px;font-weight:600;margin-bottom:6px;color:var(--muted)}
.input{width:100%;padding:11px 13px;border:1px solid var(--line);border-radius:10px;background:var(--bg)}
.input:focus{outline:none;border-color:var(--brand);box-shadow:0 0 0 3px var(--brand-soft)}
textarea.input{min-height:90px;resize:vertical}
.form-row{display:grid;grid-template-columns:1fr 1fr;gap:14px}
@media(max-width:560px){.form-row{grid-template-columns:1fr}}

/* tables */
.table-wrap{overflow-x:auto}
table.tbl{width:100%;border-collapse:collapse;font-size:14px}
table.tbl th,table.tbl td{text-align:left;padding:11px 12px;border-bottom:1px solid var(--line);vertical-align:middle}
table.tbl th{color:var(--muted);font-size:12px;font-weight:600;background:var(--bg-soft)}
table.tbl tr:hover td{background:var(--bg-soft)}
.thumb-sm{width:40px;height:40px;border-radius:8px;object-fit:cover;background:var(--bg-soft)}
.pill{display:inline-block;padding:3px 10px;border-radius:99px;font-size:12px;font-weight:600}
.pill.on{background:#dcfce7;color:var(--ok)}
.pill.off{background:#fee2e2;color:var(--danger)}

/* toasts */
#toasts{position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:200;display:flex;flex-direction:column;gap:8px;align-items:center}
.toast{background:#1f2033;color:#fff;padding:11px 18px;border-radius:11px;font-size:14px;box-shadow:var(--shadow);animation:pop .2s}
@keyframes pop{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}

/* footer */
footer{background:#17152b;color:#cfcbe8;padding:50px 0 26px;margin-top:40px}
footer .cols{display:grid;grid-template-columns:2fr 1fr 1fr;gap:30px}
@media(max-width:760px){footer .cols{grid-template-columns:1fr}}
footer h4{color:#fff;margin-bottom:12px;font-size:15px}
footer a{display:block;padding:3px 0;color:#cfcbe8;font-size:14px}
footer a:hover{color:#fff}
footer .copy{margin-top:30px;padding-top:18px;border-top:1px solid rgba(255,255,255,.12);color:#8d89a8;font-size:13px}

/* chat widget */
.chat-fab{position:fixed;bottom:22px;right:22px;z-index:120;width:56px;height:56px;border-radius:50%;background:var(--brand);color:#fff;display:flex;align-items:center;justify-content:center;font-size:24px;box-shadow:0 8px 24px rgba(109,40,217,.4)}
[dir=rtl] .chat-fab{right:auto;left:22px}
.chat-panel{position:fixed;bottom:88px;right:22px;z-index:130;width:340px;max-width:calc(100vw - 32px);height:460px;background:#fff;border-radius:16px;box-shadow:0 20px 50px rgba(0,0,0,.25);display:flex;flex-direction:column;overflow:hidden;border:1px solid var(--line)}
[dir=rtl] .chat-panel{right:auto;left:22px}
.chat-head{background:var(--brand);color:#fff;padding:13px 16px;display:flex;align-items:center;justify-content:space-between}
.chat-body{flex:1;overflow-y:auto;padding:14px;background:var(--bg-soft)}
.msg{max-width:78%;padding:9px 12px;border-radius:12px;font-size:14px;margin-bottom:8px;white-space:pre-wrap;word-break:break-word}
.msg.user{background:var(--brand);color:#fff;margin-left:auto;border-bottom-right-radius:3px}
.msg.admin{background:#fff;border:1px solid var(--line);border-bottom-left-radius:3px}
.chat-input{display:flex;gap:8px;padding:10px;border-top:1px solid var(--line)}
.chat-input input{flex:1;padding:10px 12px;border:1px solid var(--line);border-radius:10px}
.cs-links{display:flex;gap:8px;padding:8px 12px;border-top:1px solid var(--line);flex-wrap:wrap}
.cs-links a{font-size:12px;padding:5px 10px;background:var(--bg-soft);border-radius:8px;color:var(--muted)}
.cs-links a:hover{color:var(--brand)}

/* admin */
.admin{display:grid;grid-template-columns:230px 1fr;min-height:100vh}
@media(max-width:860px){.admin{grid-template-columns:1fr}}
.admin-side{background:#17152b;color:#cfcbe8;padding:18px 12px}
.admin-side .brand{color:#fff;margin-bottom:18px;padding:0 8px}
.admin-side a{display:block;padding:10px 12px;border-radius:9px;color:#cfcbe8;font-size:14px;margin-bottom:2px}
.admin-side a:hover,.admin-side a.active{background:rgba(255,255,255,.08);color:#fff}
.admin-main{padding:26px;background:var(--bg-soft);min-width:0}
.admin-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:20px;flex-wrap:wrap;gap:12px}
.admin-head h1{font-size:22px}
.admin-login{min-height:100vh;display:flex;align-items:center;justify-content:center;background:linear-gradient(160deg,#17152b,#2a2550);padding:20px}
.login-card{width:100%;max-width:380px;background:#fff;border-radius:18px;padding:30px 26px;box-shadow:0 20px 60px rgba(0,0,0,.35)}
.login-brand{font-size:20px;font-weight:700;color:#17152b}
.login-card input{width:100%;margin-bottom:12px;padding:12px 14px;border:1px solid #e3e0f0;border-radius:10px;font-size:14px;box-sizing:border-box}
.login-card input:focus{outline:none;border-color:var(--brand);box-shadow:0 0 0 3px var(--brand-soft)}
.panel{background:#fff;border:1px solid var(--line);border-radius:var(--radius);padding:20px;margin-bottom:18px}
.panel h2{font-size:16px;margin-bottom:14px}
.toolbar{display:flex;gap:10px;margin-bottom:16px;flex-wrap:wrap;align-items:center}
.toolbar .input{width:auto;min-width:220px}
.stat-cards{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:18px}
@media(max-width:860px){.stat-cards{grid-template-columns:repeat(2,1fr)}}
.stat-card{background:#fff;border:1px solid var(--line);border-radius:var(--radius);padding:18px}
.stat-card b{font-size:26px;display:block}
.stat-card span{color:var(--muted);font-size:13px}
.img-upload{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.img-upload .preview{width:88px;height:88px;border-radius:10px;border:1px dashed var(--line);display:flex;align-items:center;justify-content:center;overflow:hidden;background:var(--bg-soft);color:var(--muted);font-size:12px}
.img-upload .preview img{width:100%;height:100%;object-fit:cover}
.mini-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
@media(max-width:760px){.mini-grid{grid-template-columns:repeat(2,1fr)}}

/* 电商商家后台看板 */
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:16px}
@media(max-width:900px){.kpis{grid-template-columns:repeat(2,1fr)}}
@media(max-width:520px){.kpis{grid-template-columns:1fr}}
.kpi{background:#fff;border:1px solid var(--line);border-radius:var(--radius);padding:16px 18px;position:relative;overflow:hidden}
.kpi .lab{color:var(--muted);font-size:13px;margin-bottom:6px}
.kpi .val{font-size:26px;font-weight:800;letter-spacing:-.5px;line-height:1.1}
.kpi .sub{font-size:12px;color:var(--muted);margin-top:5px}
.kpi .ico{position:absolute;right:14px;top:14px;width:38px;height:38px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:18px}
.kpi.a .ico{background:#ede9fe;color:#7c3aed}
.kpi.b .ico{background:#e0f2fe;color:#0369a1}
.kpi.c .ico{background:#fef3c7;color:#b45309}
.kpi.d .ico{background:#dcfce7;color:#15803d}
.kpi.e .ico{background:#fee2e2;color:#b91c1c}
.kpi.f .ico{background:#fae8ff;color:#a21caf}
.kpi.a{border-top:3px solid #7c3aed;background:linear-gradient(180deg,#faf5ff,#fff)}
.kpi.b{border-top:3px solid #0ea5e9;background:linear-gradient(180deg,#f0f9ff,#fff)}
.kpi.c{border-top:3px solid #f59e0b;background:linear-gradient(180deg,#fffbeb,#fff)}
.kpi.d{border-top:3px solid #22c55e;background:linear-gradient(180deg,#f0fdf4,#fff)}
.kpi.e{border-top:3px solid #ef4444;background:linear-gradient(180deg,#fef2f2,#fff)}
.kpi.f{border-top:3px solid #d946ef;background:linear-gradient(180deg,#fdf4ff,#fff)}
.side-group{margin:16px 8px 4px;font-size:11px;font-weight:700;letter-spacing:.6px;color:#8d89a8}
.chart{display:flex;align-items:flex-end;gap:14px;height:190px;padding:12px 6px 0}
.chart .bar{flex:1;display:flex;flex-direction:column;align-items:center;gap:8px;height:100%;justify-content:flex-end}
.chart .bar .v{width:100%;max-width:52px;background:linear-gradient(180deg,var(--brand-2),var(--brand));border-radius:8px 8px 4px 4px;min-height:3px;position:relative}
.chart .bar .v span{position:absolute;top:-20px;left:50%;transform:translateX(-50%);font-size:11px;color:var(--muted);white-space:nowrap}
.chart .bar .d{font-size:11px;color:var(--muted);white-space:nowrap}
.quick-actions{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
@media(max-width:860px){.quick-actions{grid-template-columns:repeat(2,1fr)}}
.qa{display:flex;align-items:center;gap:12px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:14px;cursor:pointer;transition:.15s}
.qa:hover{border-color:var(--brand);box-shadow:var(--shadow)}
.qa .ic{width:40px;height:40px;border-radius:10px;background:var(--brand-soft);color:var(--brand);display:flex;align-items:center;justify-content:center;font-size:19px;flex:none}
.qa b{font-size:14px;display:block}
.tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px}
.tab{padding:7px 14px;border-radius:9px;font-size:13px;color:var(--muted);background:#fff;border:1px solid var(--line);cursor:pointer}
.tab.on{background:var(--brand);color:#fff;border-color:var(--brand)}
.badge-status{display:inline-block;padding:3px 9px;border-radius:6px;font-size:12px;font-weight:600;white-space:nowrap}
.badge-status.pending{background:#fef3c7;color:#b45309}
.badge-status.paid{background:#e0f2fe;color:#0369a1}
.badge-status.shipped{background:#ede9fe;color:#7c3aed}
.badge-status.completed{background:#dcfce7;color:#15803d}
.badge-status.cancelled{background:#f1f5f9;color:#64748b}
.ring-wrap{display:flex;gap:12px;align-items:stretch;flex-wrap:wrap}
.status-chip{flex:1;min-width:100px;background:var(--bg-soft);border:1px solid var(--line);border-radius:12px;padding:14px;text-align:center}
.status-chip b{font-size:24px;display:block;font-weight:800}
.status-chip span{font-size:12px;color:var(--muted)}
.hint{background:#f0f9ff;border:1px solid #bae6fd;color:#075985;border-radius:10px;padding:11px 13px;font-size:13px;margin-bottom:14px;line-height:1.5}
.domain-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:13px 0;border-bottom:1px solid var(--line);flex-wrap:wrap}
.domain-row:last-child{border-bottom:none}
.modal-mask{position:fixed;inset:0;background:rgba(15,15,30,.45);z-index:300;display:flex;align-items:center;justify-content:center;padding:18px}
.modal{background:#fff;border-radius:16px;width:100%;max-width:460px;max-height:86vh;overflow:auto;padding:20px;box-shadow:0 24px 60px rgba(0,0,0,.28)}
.modal h3{font-size:17px;margin-bottom:14px}
.modal-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:16px}
.color-input{width:56px;height:38px;border:1px solid var(--line);border-radius:9px;padding:2px;background:#fff;cursor:pointer}
`;
