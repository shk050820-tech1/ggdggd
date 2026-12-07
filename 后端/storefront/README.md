# PeptaShop 商城前台源码

独立站商城面向买家的前端部分。

## 文件结构

| 文件 | 说明 |
| --- | --- |
| assets/app.js | 入口模块：挂载、哈希路由、会话读取 |
| assets/store.js | 商城页面：首页/分类/商品详情/购物车/下单/登录注册/账户/客服悬浮窗，首页栏目图文渲染 |
| assets/api.js | 后端服务调用封装（含文件上传） |
| assets/i18n.js | 六语言字典：英文/中文/西班牙语/葡萄牙语/俄语/阿拉伯语 |
| assets/css.js | 全部内嵌样式（含栏目图文块样式） |
| icon.png | 应用图标 |

## 说明

- 纯前端 ES Module，无构建步骤，由 Tiana Web 平台托管渲染。
- 依赖后端服务接口（后端源码见「商家后台源码包」的 `backend/`）。
- 商城入口：https://q8t9dxfy0avt.tianacloud.site/web/q8t9dxfy0avt/
