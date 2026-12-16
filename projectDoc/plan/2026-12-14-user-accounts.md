# 子项目 3「用户账号 + 云端个人数据」（CF Pages Functions + D1）

> 日期：2026-12-14　下令：总司令（「加个登录页面，记录用户个人数据，数据存 Cloudflare 数据库」）
> 决策拍板：用户名+密码登录 / 数据范围=订阅+收藏夹 / **邀请码注册** / GH 线路暂不变（登录完全隐藏，体验逐字节不变）
> 战略背景：总司令计划逐步以 CF Pages 为主、废弃 GH Pages；营长意见已汇报——赞成 CF 为主（能挂后端/缓存可配/可绑自定义域名），建议 GH 先留作免费镜像，CF 绑域名后再退役。

## 一、架构

```
浏览器（CF 线路）
  ├─ 静态 SPA：Pages 现有构建不变（hash 路由，/login 走 #/login，无需服务端 rewrite）
  └─ /api/*：Pages Functions（仓库 functions/ 目录，CF Git 集成自动部署，同域无 CORS）
        └─ D1 绑定 env.DB（免费 5GB / 日 500 万读 / 10 万写；Functions 免费 10 万请求/日）
GH Pages 线路：纯静态，/api/* 落 SPA 回退返回 HTML → 前端探测失败 → 登录 UI 全隐藏
```

- 令牌纪律：`.env`（已 gitignore）只供本地建库/邀请码脚本走 D1 REST API 用；**运行时走绑定不需要令牌；令牌永不进前端/构建产物/仓库**
- 不引入 wrangler.toml（避免改变 CF 现有构建行为）；D1 绑定在 CF 控制台配置（脚本尝试 API 代配，失败给手动指引）

## 二、D1 库表（库名 matchlab）

```sql
users(id INTEGER PK AUTOINCREMENT, username TEXT UNIQUE, pwd_hash TEXT, salt TEXT, created_at TEXT)
sessions(token TEXT PK, user_id INTEGER, expires_at TEXT)          -- 随机会话令牌，可吊销，30 天
user_data(user_id INTEGER PK, subscriptions TEXT, favorites TEXT, updated_at TEXT)  -- JSON 与 localStorage 载荷同构
invite_codes(code TEXT PK, used_by INTEGER, used_at TEXT, created_at TEXT)  -- 一次性邀请码
throttle(key TEXT PK, hits INTEGER, reset_at TEXT)                 -- 固定窗口限频（login/register/put 按 IP/用户）
```

## 三、API 契约（全部 JSON；错误 {error: 中文消息} + 恰当状态码）

| 端点 | 说明 |
|---|---|
| GET /api/health | {ok:true}，前端后端探测用（GH 返回 HTML → 判不可用） |
| POST /api/auth/register | {username, password, inviteCode} → 校验码未用 → 建号+原子销码+发会话 Cookie；限频 5 次/时/IP |
| POST /api/auth/login | {username, password} → 会话 Cookie；限频 10 次/15 分/IP |
| POST /api/auth/logout | 吊销会话 |
| GET /api/auth/me | 200 {username} 或 401 |
| GET /api/user/data | {subscriptions, favorites, updatedAt}（服务端空数据返回 version=1 空载荷） |
| PUT /api/user/data | {subscriptions, favorites} → 校验上限（订阅 3 / 收藏 50）与形状 → 落库；限频 60 次/5 分/用户 |

- 用户名 `[A-Za-z0-9_-]{3,20}`；密码 ≥8 位；邀请码形如 `ML-XXXX-XXXX`
- 会话 Cookie：`ml_session`，HttpOnly + Secure + SameSite=Lax + Path=/，30 天；CSRF 靠 Lax + JSON 内容型
- 密码：PBKDF2-SHA256（WebCrypto），16 字节随机盐、32 字节导出，**迭代数可配**（env.PBKDF2_ITERATIONS，默认 100000）
- **CPU 风险如实报**：免费版 10ms CPU/请求，高迭代 PBKDF2 可能超限 → 上线实测；超限则降迭代+限频补偿或请总司令拍板 Workers Paid（$5/月）

## 四、前端

- `stores/auth.ts`：后端探测（启动 GET /api/health，sessionStorage 缓存结果）、user 状态、login/register/logout、数据拉取/推送
- `views/LoginView.vue`（#/login）：登录/注册双页签（注册含邀请码框），中英双语，错误/加载态齐全
- AppHeader：后端可用且未登录 → 登录入口；已登录 → 用户名菜单（退出登录）；GH 线路零变化
- userData store 同步层：登录态下本地 persist 后防抖 PUT 云端；登录成功拉云端——云端空且本地有货 → ConfirmDialog 一键迁移；云端有货 → 云端权威覆盖本地；退出登录保留本地数据
- 未登录/后端不可用：行为与今天完全一致（localStorage 单通道）

## 五、邀请码管理（零依赖脚本，走 D1 REST API + .env 令牌）

- `scripts/cf-setup.js`：验令牌 → 取 account → 建库 → 建表 → 生成首批 20 个邀请码打印 → 尝试 API 配 Pages D1 绑定（失败给控制台手动指引）
- `scripts/invite-codes.js`：`--gen N` 生成新码 / `--list` 查看使用情况（总司令随时补码）

## 六、任务分解（TDD，逐 Task 测试先行）

> 进度（2026-12-14 22:30）：T1–T12 完工。T1–T11 commit `dc660d0c6`（508 单测全绿）；T12 建库实跑成功——D1 库 `matchlab`（id `3181b6f6-7325-4707-8f35-d9ba05b83ae1`）、6 条 DDL、首批 20 邀请码、Pages 项目 `matchlab`（子域 matchlab-c2o.pages.dev，已核对对象无误）production+preview 绑定 `DB` 经 API 配妥。施工插曲：账户级 API Token（53 位）在 /user/tokens/verify 恒 401，验证逻辑改用 /accounts 判据（两类令牌通用）。T13–T15 候令。

- [x] T1 计划文档（本文件）
- [x] T2 functions/_lib：env 类型/密码哈希/会话/校验/限频/响应助手 + 单测
- [x] T3 /api/health + /api/auth/register（含销码原子性）+ 单测
- [x] T4 /api/auth/login、logout、me + 单测
- [x] T5 /api/user/data GET/PUT（上限/形状校验）+ 单测
- [x] T6 scripts/cf-setup.js + scripts/invite-codes.js（零依赖）
- [x] T7 auth store + 后端探测 + 单测
- [x] T8 LoginView + 路由 + i18n + 单测
- [x] T9 AppHeader 用户菜单 + 单测
- [x] T10 userData 同步层（防抖 PUT/登录拉取/迁移确认）+ 单测
- [x] T11 全量回归 + typecheck + build
- [x] T12 建库实跑（需总司令令牌入 .env）+ 绑定确认
- [ ] T13 push（候令）+ CF 部署 + 线上注册/登录/同步实测（含 CPU 限额实测）
- [ ] T14 GH 线路回归：登录 UI 零出现、既有功能零变化
- [ ] T15 验收汇报 + 档案更新（候令）

## 七、验收标准

1. 邀请码注册 → 登录 → 订阅/收藏改动秒级上云 → 换浏览器登录数据还在 → 退出登录本地保留
2. 无码/错码/重码注册被拒；错密码限频生效；密码库内无明文
3. GH 线路逐字节级零变化（登录 UI 不出现）；未登录 CF 用户体验与今天一致
4. 全量单测绿（存量 453 + 新增）、typecheck/build 过
5. 令牌零泄漏：仓库/构建产物/前端代码 grep 无令牌痕迹

## 九、追加：管理后台（2026-12-14 总司令追加令）

- 管理员账号：users 表加 `is_admin` 列（ALTER 迁移，脚本幂等）；`scripts/make-admin.js` 直插/重置管理员（PBKDF2 参数与 Functions 完全一致），不占邀请码
- 管理端点（functions/api/admin/，会话 + is_admin 双闸，非管理员 403）：
  - GET users：id/用户名/注册时间/订阅数/收藏数/最后同步（**绝不返回哈希与盐**）
  - GET codes：码 + 使用人 + 使用时间 + 创建时间
  - POST codes {count 1–100}：生成新码；**code 主键覆盖全部存量（含已用），UNIQUE 冲突自动换码重试**，已用码永不删除 → 数学上不可能与已用码重复；限频 10 次/分
  - GET stats：用户/会话/码/数据行计数
- 前端：#/admin 管理界面（概览/用户/邀请码三页签，中英双语），仅管理员可见入口（页头「管理」）；me/login/register 响应带 isAdmin
- 任务：T16 迁移+make-admin 脚本；T17 admin 端点+单测；T18 AdminView+路由+页头+单测；T19 全量回归+build；T20 实跑建管理员+commit（push 仍候令）
- 进度（2026-12-14 22:50）：T16–T20 完工——is_admin 列已迁移，管理员 `admin` 已建（随机密码当场呈交总司令，库内仅存哈希），526 单测全绿（新增 18），build 过；防重复机制：code 主键覆盖全部存量（含已用，永不删除）+ UNIQUE 冲突换码重试

## 十、追加：登录墙（2026-12-14 总司令令「不登录就不让看」，样式稿 login-wall 已拍板）

- 决策：**维持邀请码（私密站）**；**GH 暂留公开当后门（过渡期）** → 墙仅 CF 线路生效（后端可用才立墙），GH 体验零变化
- 门面：LoginView 重做为全屏品牌页（样式稿 tmp/mockup/login-wall.html）；页签措辞**「登录 / 邀请」**（全站无「注册」字样，按钮「接受邀请并登录」）；redirect 提示条（线图标锁，无 emoji）；七联赛徽标带 + 标语；登录页自带极简顶栏/底栏（App.vue 按路由隐藏全站页头页脚）
- 守卫：router.beforeEach await auth.init()（幂等 + 并发闸 + 8s 超时防吊死）；未登录访问内容页 → /login?redirect=原路径；登录成功直达原目标；redirect 只收站内路径（防开放重定向）
- 会话过期：/api 401 → handleUnauthorized 清登录态 → App.vue watch 弹回登录页带 redirect；退出登录同样弹回
- 如实交底：体验墙非数据墙（静态 JSON/ESPN 直连仍可 URL 取）；探测失败暂时放行（可用性优先）
- unslop 精修关：emoji→线图标、问候标题→上下文标题、4px 间距栅格、transition-colors 单一动效
- 任务：T21 LoginView 重做+守卫+401 链路；T22 测试（守卫/redirect/防开放重定向/401/并发闸）；T23 全量回归+build；T24 commit（push 候令）

## 八、不做的事

- 不动既有数据结构与接口（订阅/收藏 localStorage 契约原样，云端载荷同构）
- 不做邮箱验证/第三方 OAuth/管理后台 UI（邀请码走脚本）
- 不动 GH 部署管线（deploy.yml 原样，留作镜像）
- 不做实时多端推送（登录时拉取 + 改动时推送足够）

## 十一、完工与后续修订（2026-12-15）

- **全部完工并双线部署验收**：T1–T24 全绿；管理员 admin 已建；登录墙/管理后台/账号体系上线 CF（GH 维持公开）。
- **后续修订（总司令 12-15 连环反馈，均已落地）**：
  1. 登录完**一律进首页**（反转第十节「直达原目标」），移除 redirect 回原页机制。
  2. 放行前**必验服务端**（checkSession + lastVerifiedAt 5 分钟节流复验），失效账号不误放；退出客户端也清 Cookie。
  3. 退出/登录/路由加载条**转圈反馈**；登录退出云同步统一 **fetchTimeout**（12s/10s，根治跨境卡死转圈无限挂起）。
  4. 退出**直达登录页**（UserMenu 显式 push + App watch）。
  5. **账号数据归属模型**：账号拥有数据——退出/会话失效 clearAll 清空本机订阅收藏，登录拉云端权威覆盖，账号间互不串；**退役「本地迁移上云」**（resolveMigrationIfAny/pendingMigration 移除，与隔离模型冲突）。
- **首页重设计 + icon**（另见 CLAUDE.md 2026-12-15 军衔条目）：MyTeamCard v6 左旗右数、战报横排比分卡、英超焦点宽卡、UserMenu 头像菜单、icon A 字标金点、首页整区转圈等齐再亮。
- **积分榜区带配色**（unslop）：ZONE_COLORS 赛事主题色 + zoneColorFor 联赛感知（中超亚冠绿 + 图例正名）。
- **队名译名后缀容错**：teamName 剥 FC/AFC 等后缀再查。
- **遗留待办**：赛季聚合文件（`2026-12-14-season-aggregate.md`）待 Fetch Data 生成（周四定时或手动触发），期间前端回退逐月不破窗。
- 经验教训详见 CLAUDE.md「近期经验教训（2026-12-15）」八条。

## 十二、登录体验连环整改 + 跨境网络容错（2026-12-16）

总司令 12-16 连环反馈，均已落地（commit `795e8d435`→`da9766391`→`7260a66e1`→`9ee5010c9`→`298429341`）：

1. **启动门面**：首次导航落定前显示品牌加载页（不露首页壳）；探测/验会话曾改并行（后被下条取代）。
2. **取消启动免登录**（总司令拍板）：一律先落登录页；以前登录过则**自动填充用户名/密码**（`matchlab:remembered-credentials` 明文存本机，知情取舍），用户自己点登录。`auth.init` 瘦身为只探测线路，不验会话/不认会话/不拉云端；移除 sessionHint/backgroundVerify/applyMe 等启动免登录机制。
3. **登录墙 fail-closed**（堵 bypass）：未登录时 `backendAvailable || probeFailed` → 一律拦到登录页；仅明确无后端（GH 镜像）才公开。线路判定改 **hostname**（`github.io`=无后端公开；其余线路探测失败=线路未确认 fail-closed）——CF 故障/挑战返回的 5xx/403/200-HTML 不再被误判「无后端」而放行。**否定结果绝不写死缓存**（只信正缓存 '1'），一次跨境超时不再把登录永久判死；登录页「网络不佳」可重试（retryProbe 代际号防并发覆盖）。
4. **跨境网络容错**（`utils/fetchRetry`）：实测 pages.dev 跨境约四成连接卡死（TCP 通但 TLS 握手或正文停滞），裸 fetch 无超时致首页 `Promise.all` 无限挂起。新增 `fetchWithRetry`/`fetchJsonWithRetry`（**全程超时含正文读取** + 网络失败换连接重试，HTTP 错误抛 `HttpStatusError` 带正文不重试）。静态数据 `fetchJsonCached`、ESPN live/summary/injuries、登录 POST、i18n 三映射加载全接入；`app.loadLeagues` 加在途去重。
5. **退出登录修正**（安全复审 M1）：`ml_session` 是 HttpOnly，JS 清不掉（原 `document.cookie` 清空是空操作）→ 移除；退出改 `fetchWithRetry` 重试确保**服务端吊销**成功。
6. **三 agent 并行复审**（正确性/性能/安全）后修复 HIGH-1（fail-closed 被 CF 错误响应击穿）、MEDIUM-2（登录/ESPN 正文超时）、MEDIUM-3（retryProbe 竞态）、M1（退出吊销）等。安全结论：无高危，服务端鉴权/隔离/邀请码原子性/CSRF 扎实。
7. **性能事实纠正**（agent 核对真实代码）：① Fetch Data 定时实为 cron `0 23 * * 0,3,5,6` = 北京周一/四/六/日约 07:00 跑（非旧文档「UTC 06:00」），聚合大约周四上午 08:30–09:00 上线；② `standings.load` 的 `forceFresh` 是死参数（从未透传），首页积分榜暖访问本就走 60min 缓存，聚合主要救冷启动（CF 请求约 88→22）。
- 全量回归 577 测全绿（75 文件），typecheck/build 过。经验教训详见 CLAUDE.md「近期经验教训（2026-12-16）」。
