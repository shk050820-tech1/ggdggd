# PeptaShop 商家后台源码（含后端）

中文电商卖家中心样式后台 + Go 后端服务 + 数据库。

## 前端（assets/）

| 文件 | 说明 |
| --- | --- |
| admin.js | 商家后台 14 个模块：仪表盘 / 商品管理 / 分类管理 / 主页活动 / 栏目管理 / 订单管理 / 发货统计 / 询价管理 / 支付通道 / 客服设置 / 聊天客服 / 用户管理 / 站点设计 / 域名管理 |
| api.js | 后端调用封装（管理员 token 自动附加） |
| i18n.js | 六语言字典 |
| css.js | 后台电商风格样式（KPI 卡、趋势柱状图、状态徽章、弹窗、登录页、栏目图文块） |

## 后端（backend/）

| 文件 | 说明 |
| --- | --- |
| main.go | Go 后端服务（约 2100 行）：PBKDF2 密码、会话鉴权、AppOwner + 管理员双鉴权、商品/分类/活动/栏目/订单/发货/询价/支付/客服/聊天/用户/设置/域名 全部接口 |
| go.mod / go.sum | Go 依赖 |

## 数据库（database/）

| 文件 | 说明 |
| --- | --- |
| schema.sql | 13 张表（含 home_sections 栏目表） |
| seed.sql | 初始数据（设置/分类/商品/活动/支付/客服） |
| migrate_admin.sql | 域名表迁移 |
| migrate_sections.sql | 栏目表迁移 + 初始栏目数据 |

## 后台账号

- 地址：`#/admin`
- 默认账号：`admin@peptashop.com`
- 默认密码：`Pepta2026`

## 说明

- 后端依赖 Tiana Cloud 平台：SQLite 端点与密钥、文件存储、`function.CallerFromRequest` 鉴权。
- 鉴权逻辑：应用创建者（AppOwner）或 `role=admin` 的应用内账号均可操作后台。
