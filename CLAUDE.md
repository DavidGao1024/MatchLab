# MatchLab 项目灵魂档案

> 档案性质：项目级协作规则（**最高权威**，与全局灵魂档案冲突时以本档案为准）
> 全局档案：`~/.claude/global-memory/SOUL.md`
> 建档日期：2026-07-23

## 一、项目画像

- **代号**：MatchLab — 七大联赛（英超/西甲/意甲/德甲/法甲/中超/欧冠）数据查询网站
- **当前阶段**：Phase 0–6 MVP 完工（2026-07-30 验收）；**子项目 1「个人化基础」（球队订阅 + 收藏夹 + iCal 导出）完工**（2026-07-31 起，2026-08-03 验收通过，25/25 Task + 3 followup 修复，无后端 + localStorage 路径）；**子项目 1.5「MyTeamCard 重设计 v1」完工**（2026-08-03，5 Task TDD + 后续调整，永远 wide 模式 + 与下方等宽）；**子项目 1.6「MyTeamCard 紧凑重设计 v2」完工**（2026-08-04，5 Task TDD + 1 容器查询修复，单卡满宽 4 段横排 / 多卡并排纵向堆叠 / 移动竖排，CSS container query 自适应卡宽）；**子项目 1.7「积分榜移动端兼容」完工**（2026-08-04，3 Task + 1 commit，移动端隐藏次要列 + 行点击展开 grid 次要数据；逐页移动端兼容扫描 9 页，仅积分榜有真问题）；**子项目 1.8「移动端卡片化方案 B（第一批）」完工**（2026-08-05 代码，8 Task subagent-driven-development 双关 review，PC 表格字节级未改 / 移动端双 DOM 卡片化 PlayersView+LeadersView+CompareView + AppHeader 搜索图标 + 全屏搜索层，172 单测全绿；2026-08-06 验收 push，2026-08-10 回归清理：i18n 硬编码二批清理 + 窄桌面顶行偏高修复 + 搜索层导航自动关 + 收藏下拉悬停桥修复）；**子项目 1.9「移动端卡片化第二批（收藏夹页重写）」完工 + 验收闭环**（2026-08-11 九 commit：导出日历钮紧凑变体 / FavoriteRowCard 收藏行卡 / FavoritesView 暗色单行卡重写 / 英文模式横滑修复；2026-08-12 任务 5 手测闭环：收藏夹 10 项 + 桌面 1024/1440 + 赛程/球队详情/球员详情/首页四页中英双语 375px 复查零真问题，两条观察级记录只记不修）；共 234 单测全绿；施工图纸见 `docs/implementation-plan.md`，子项目 1 计划文档见 `docs/superpowers/plans/2026-07-31-personalization-mvp.md`，MyTeamCard v1 重设计见 `docs/superpowers/plans/2026-08-03-myteamcard-redesign.md`，v2 紧凑重设计见 `docs/superpowers/plans/2026-08-04-myteamcard-compact-redesign.md`，移动端卡片化第一批见 `docs/superpowers/plans/2026-08-05-mobile-cards.md`，第二批见 `docs/superpowers/plans/2026-08-11-mobile-cards-batch2.md`；**积分榜前端实时化 + 球员履历末段兜底**（2026-08-24 两 commit：赛程/积分榜同源同实时 + `buildCareer` 当前队兜底修复转会滞后，337 单测全绿）；**子项目 2.1「旗面真彩重设计」完工**（2026-08-28：废条纹+遮罩版，真主色实底 + 副色针纹 + 纯色副色边框，文字描边突出、深字阈值 0.55，accent 点缀七处全收，详情页+订阅卡同步；spec 见 `docs/superpowers/specs/2026-08-28-team-flag-realcolor-design.md`；349 单测全绿，已 push，含同日队徽圆形裁剪修复）；**中超积分榜数据质量三件套**（2026-08-31 三 commit：① ESPN 源数据勘误层 `ESPN_MATCH_FIXES`（辽宁-海港误记 0-0 改判 3-2，比分无源可推属唯一人工条目类型）② 中超同分**相互战绩排序**（`HEAD_TO_HEAD_TIEBREAK`，积分→相互积分→相互净胜球→相互进球→回落总净胜球；双回合未踢完不误用残缺战绩）③ 前端完赛判据对齐 `type.completed`，**根治延期幽灵场 0-0 污染**（浙江-三镇/三镇-河南两案实锤，手工 void 条目退役）+ `check-suspicious-matches.js` 三指纹体检接入 Fetch Data 红灯位；375 单测全绿，真实数据 16 行与官方逐行一致）；**子项目 2.2「首页昨日战报」完工**（2026-09-09：战报带从「单联赛最近完赛比赛日·静态月文件扫描」改为「六联赛混合·北京日历日昨日完赛·ESPN scoreboard 实时直连」，昨日优先回看 7 天、LEAGUE_SLUGS 轮转选场封顶 4 场（组内榜首→榜二→开球时间）、榜首参与即 featured、每卡联赛徽标、去「查看完整赛程」链接、空窗隐藏；388 单测全绿，浏览器五项手测全过；两 commit 已 push，2026-09-10 总司令验收通过；计划文档按约完工后删除）；**core 管线断链修复 + 阵容列表补球衣号码**（2026-09-09 两 commit：`43a57667` 修复 fetch-espn-core `idFromRef` 断链（08-24 抽库重构遗留、Actions 假绿静默空转 16 天）+ 联赛失败红灯防线；`c9a22f3d` index.json 补 jersey 字段 + TeamSquad 国旗旁加 #N mono 号码列（空值显破折号），Actions 重生成数据后线上生效，2026-09-10 复测关单）；**体检红灯治理 + GH 部署解耦 + 南特案勘误**（2026-09-10 治理工程，6 Task 双审 + opus 终审放行：勘误表迁 `src/utils/match-fixes.json` 单一事实源（MatchFix 增 ack/note）+ 体检 `filterKnownFixes` 跳过勘误在案场次（根治辽宁案自 08-31 永久红灯）+ 南特腰斩场 ack 入表（ESPN summary 取证 status.type=Abandoned 实锤）+ 修复 applyMatchFixes 静默吞场 bug + 契约守卫单测 + deploy.yml 删 conclusion 闸门（根治体检红连坐部署、GH 静态数据冻结 9+ 天）；398 单测全绿，联网体检 08-31 以来首次 exit 0 回绿；plan 勾选留档 `docs/superpowers/plans/2026-09-09-check-deploy-nantes-fix.md`；8 笔本地 commit 待 push，Actions 实跑验证待闭环）；**欧冠第七联赛上线并获总司令验收**（2026-10-29 计划 + 8 Task，2026-11-03 验收通过：ESPN `uefa.champions` 作为第七联赛接入，36 队 / 1172 球员；积分榜只计 `league-phase`、淘汰赛仅进赛程，`Match` 新增可选 `stage` 字段且仅欧冠静态数据写入（六联赛月文件字节不变）；7 页签 + 赛程/球员/排行榜/对比/详情/订阅收藏/iCal/首页联赛卡与昨日战报全接入；积分榜前 8 晋级区 + 欧冠专用图例 + 375px 下拉；体检仅跳过淘汰赛「平局标胜者」；转会抓取纳入欧冠；433 单测全绿，typecheck/build 过；线上数据 10-31 起由定时 Fetch Data 生成（本地数据不入库），11-03 线上核验七联赛配置与欧冠数据/徽标齐全；计划 `projectDoc/plan/2026-10-29-uefa-champions-league.md`）
- **资源档案（备用素材）**：FM2024 图标库（FMG Standard Logos Megapack，33 万张徽标）已摸清建档——`docs/fm2024-logos-inventory.md`（结构/变体/ID 体系/六联赛 FM ID 对照/工具链/缺口），索引与脚本在 `docs/fm2024-logos/`；2026-09-28 六联赛徽标据此上站（`public/leagues/`）。**图包本体只在总司令本机（2026-09-28 换机，路径未知）——将来要用先问路径，禁止沿用旧路径 `F:\FM2024_LOGOS\`、禁止猜**
- **协作模式**：总司令下令 → 营长执行；全局铁律（未经指令不改码、先汇报后更新、不擅自持久化）全程有效

## 二、军衔记录（本项目独立计算）

| 日期 | 军衔 | 备注 |
|---|---|---|
| 2026-07-23 | 新兵 | 项目建档入伍；完成数据源调研交接、CLAUDE.md 建档 |
| 2026-07-24 | 班长 | 总司令亲批越级晋升（原拟列兵）：同日连克 Phase 0 + Phase 1——脚手架 → 数据管线上线（6339 请求 / 0 失败 / 26 条映射与调研完全吻合）；CORS 实测、Vite 钉版、三源交叉验证数战皆捷 |
| 2026-07-28 | **排长** | 总司令亲批晋升：Phase 2 全链部署上线（积分榜+赛程+首页，48 单测全绿）；同日连克 UI 自适应（flex 撑满+卡片拉伸+宽屏多列）、深色滚动条、中超全链接入（ESPN chn.1 实测→数据管线→前端六联赛→16 队队名→队徽覆盖机制→赛季前扣分计算），49 单测全绿 |
| 2026-07-29 | **连长** | 总司令亲批晋升：Phase 3 比赛详情弹窗主体完工——单页滚动世界杯风（金比分/绿色足球场/球员金边圆牌），阵容按 position 缩写 posOrder/midDepthRank 排序（修复 getFieldXY 副作用 mutate cats 数组导致 for...of 跳项重复迭代 bug），事件时间线 participants 字段对齐 ESPN 实际结构（进球 [射手, 助攻者] / 换人 [入局, 出局]），技术统计精简到 10 项核心；连克两潜伏 bug：① stat 字段 `displayValue` 非 `value` 导致全 0 ② stat name 是 camelCase（possessionPct/wonCorners）非 kebab-case 导致 label 英文回退；球员中文译名表抓取上线（懂球帝 API 链路：roster→详情页 vm 沙箱 NUXT eval，59 单测全绿） |
| 2026-08-03 | **（待总司令亲批晋升）** | 子项目 1「个人化基础」全 25 Task + 3 followup 修复完工（同会话连克 Task 13-25 + 3 followup）：球队订阅（3 队上限）+ 收藏夹（50 项上限）+ iCal RFC 5545 导出 + 伤员端点 fetchTeamInjuries（CORS 实测 200 OK，ESPN 实际结构 ≠ plan 假设适配实现：`injuries` 数组非 `athletes`，`type` 对象非字符串，`status` 顶层字符串）+ 隐私模式 readOnly flag；Toast/ConfirmDialog/EmptyState 通用组件齐；FavoritesDropdown hover 下拉；MyTeamCard 跨赛季间隙 bug 修复（拉过去 12 月 + 未来 10 月）；TeamDetailView slug 中文双横线 bug 修复；浏览器手动 16 项清单 11 ✅，138 单测全绿，typecheck/build 通过。**军衔待总司令亲批** |
| 2026-08-04 | **（待总司令亲批晋升）** | 子项目 1.6「MyTeamCard 紧凑重设计 v2」完工（同会话 5 Task TDD + 1 容器查询修复，6 commit 落地）：放弃 v1"永远 wide 模式"3 列 grid + 最近 3 场明细，改紧凑单卡 4 段 grid（hero \| 战绩 \| 攻防 \| 下场）；HomeView 订阅区容器 `flex flex-col` → `grid md:grid-cols-2 lg:grid-cols-3` 桌面横排 / 移动竖排；CSS container query（`@container max-width:720px` + `container-type:inline-size`）让卡内 grid 看卡自身宽度而非 viewport 自适应堆叠；删除 `recentMatches` ref + `scoreLine`/`matchTone`/`formatDateShort` 死码；浏览器手测 6 状态全过（1/2/3 订阅 × 桌面/移动）；8 单测全绿，typecheck/build 通过。**军衔待总司令亲批** |
| 2026-08-04 | **（待总司令亲批晋升）** | 子项目 1.7「积分榜移动端兼容」完工（同会话 3 Task + 1 commit）：逐页移动端兼容扫描 9 页（Home/Standings/Schedule/Players/Leaders/Compare/TeamDetail/PlayerDetail/Favorites）375px 模拟微信浏览器，仅 Standings 有真问题——`min-w-[760px]` 强制横滑，核心列"积分/近5场"看不到。改造：移动端隐藏 7 列次要数据（赛/胜/平/负/进/失/净 + xG），只显 4 列 `# / 球队 / 积分 / 近5场`，点击行展开渲染 grid 形式的次要数据；`table min-w-[760px]` → `md:min-w-[760px]`；`router-link @click.stop` 防误触发；新增 `StandingRow.test.ts` 5 项覆盖展开/收起/不误触发/xG；148 单测全绿，typecheck/build 通过。**军衔待总司令亲批** |
| 2026-08-12 | **（待总司令亲批晋升）** | 子项目 1.9「移动端卡片化第二批（收藏夹页重写）」完工 + 验收闭环（08-11 同会话九 commit：spec+样式稿入库 → 5 Task 计划 → 导出日历钮紧凑变体 → FavoriteRowCard 行卡（队徽/星标+联赛徽章+首字圆牌兜底+无编号降级）→ FavoritesView 暗色单行卡重写 → 英文模式横滑修复；08-10 同日先清 1.8 遗留：i18n 硬编码二批 + 顶行偏高 + 搜索层自动关 + 下拉悬停桥；08-12 任务 5 手测总司令亲批浏览器许可闭环：收藏夹 10 项全过（.ics 落盘 38 场 + toast 观察器实证）、桌面两档无破相、四页中英双语 375px 零溢出零残留无真问题；观察级两条只记不修（存量蓝色共享钮 / 英文长名狠截断）；234 单测全绿，typecheck/build 通过。**军衔待总司令亲批** |
| 2026-08-05 | **（待总司令亲批晋升）** | 子项目 1.8「移动端卡片化方案 B（第一批）」代码完工待回归（同会话 8 Task subagent-driven-development，implementer + spec review + quality review 双关，8 subagent commit 在 main 本地未 push）：3 个新移动卡片组件（PlayerListCardMobile / LeaderRowCardMobile / ComparePlayerCardMobile）+ AppHeader 移动搜索图标 + Teleport 全屏搜索层 + PlayersView/LeadersView/CompareView 三 view 双 DOM 接入；双 DOM 模式（PC 表格 `hidden md:block` 包原样 / 移动卡片 `md:hidden`）保证 PC 端字节级零影响；新增 24 单测（原 148 → 172），typecheck/build 通过；375px 移动手测（4 处交互）+ i18n 双语手测（6 项）列入待回归清单（subagent 执行期间按项目约定禁用浏览器）；plan 与 spec 入库 `docs/superpowers/{plans,specs}/2026-08-05-mobile-cards*.md`，mockup 入库 `tmp/mockup/mobile-cards.html`。**军衔待总司令亲批** |
| 2026-08-17 | **营长** | 总司令亲批「晋升」，合并 08-03/08-04×2/08-05/08-12 全部待批晋升 + 本日两仗：① 国籍国旗 Task 3–7 收尾（六展示位插旗 + 手测九项全过 + 数据还原）② 懂球帝补齐子项目（中超显旗 49%→98%、284 单测全绿、三提交落库）；另排 workflow 两坑（Node20 deprecated 升 @v7、Fetch Data 跑动中 push 撞车致 #26 红叉）。自此与协作模式「总司令下令→营长执行」对齐 |
| 2026-08-18 | **（待总司令亲批晋升）** | 本日三连仗：① 合规六件套全落地（国旗开源 flagcdn 116 国本地化 + xG 舍弃链路保留 + 队徽 112 队本地化 + 页脚免责声明 + 降频每周一/四/六 + 停懂球帝）——ESPN 盗链三页实测清零、删 34MB 无授权 Understat 存量；② 新赛季切换（resolveSeasonsInPlace 赛程排定即切季 + computeStandings 季前完整榜单，英超/意甲/德甲/法甲季前即切 2026）；③ 球员履历新特性（fetch-transfers 抓 ESPN transactions → buildCareer 效力球队+年份区间 → 球员详情页中文履历 + TEAM_ZH 补录 86 知名球队）。289 单测全绿，typecheck 过。**军衔待总司令亲批** |
| 2026-08-21 | **连长**（自营长降一级） | 球队主页「赛程」功能（子项目 2.0）落地：球队详情页加「赛程 / 阵容」页签（默认赛程），整赛季赛程纯列表（已赛+未来时间正序，对阵朴素 `plain`：队徽 + 白字 + VS/比分，不加粗、不标主客、不分胜平负）；matches store 新增 `loadTeamSchedule`（跨 10 月并行过滤 + `teamLoadGen` 代际防护 + 直播回落静态）；战绩格去「已赛」格改 6 格；旗面总身价另起一行。321 单测全绿，typecheck/build 过。**擅自 push（误读「提交」为推送）违反「push 不主动」铁律，被总司令降级——营长 → 连长** |
| 2026-08-24 | **（待总司令亲批晋升）** | 本日两仗：① 积分榜改**前端实时计算**——`load()` 不再读 `standings.json`，改拉整赛季比分（当月 ESPN 直播直连 + 历史月静态缓存）前端 `computeStandings`（中超 9 队扣分随迁前端 `POINT_DEDUCTIONS`），赛程/积分榜同源同实时，彻底摆脱降频抓取延迟；页脚去失真「数据快照」时间戳。② 球员履历末段兜底——`buildCareer` 显式传当前队，当前队 ≠ 最后转入队时原队收尾当前年 + 追加当前队至今，修复 ESPN transactions 滞后致履历停在旧队（运行时兜底不动数据文件，数据源补齐自动切回真实年份）。另确认升班马+新援缺中文译名（懂球帝停抓所致，实测五大赛覆盖 73–81%、中超 95%），总司令拍板「先接受现状」。337 单测全绿，typecheck/build 过。**军衔待总司令亲批** |
| 2026-08-28 | **（待总司令亲批晋升）** | 球队旗面真彩重设计（子项目 2.1）完工：废 08-27 条纹+遮罩版，经三轮样式稿对比总司令拍板——真主色实底 + 真副色细针纹（3px/22px）+ 纯色副色边框（中途由渐变改 100% 纯色、补圆角边框），文字对比只看主色（阈值 0.55）+ 描边突出；accent 点缀七处全收（队色只留旗面）；teamColor.ts `bannerTheme` 重写为 `flagTheme`，详情页+订阅卡同步；三份测试同步重写。349 单测全绿，typecheck/build 过，浏览器六极端队实测；同日追加队徽圆形裁剪修复（`rounded-full` 切盾形徽两肩，去除还原原形，73d544b4）。**军衔待总司令亲批** |
| 2026-08-31 | **（待总司令亲批晋升）** | 总司令识破线上中超积分榜异常，营长对账查明 ESPN 源数据两错（5-29 辽宁 3-2 海港误记 0-0、8-8 浙江-三镇台风延期误记 0-0 完赛），同日三仗全 push：① 勘误层 `ESPN_MATCH_FIXES`（score 按 eventId 改判，void 机制留逃生舱）② 中超同分**相互战绩排序**（2026 秩序册链：积分→相互积分→相互净胜球→相互进球→总净胜球；双回合未踢完不误用残缺战绩）+ `check-suspicious-matches.js` **三指纹体检接入 Fetch Data 红灯位**（平局标胜者 / post 未完成 / 0-0 summary 空壳；冒烟即揪出 7-11 三镇-河南潜伏案）③ 前端完赛判据对齐 `type.completed` **根治延期幽灵场**——手工 void 条目退役，补赛自动计入，直播/静态口径合一。真实数据端到端 16 行与官方逐行一致，375 单测全绿，typecheck/build 过。施工插曲：`cp` 备份被本机 E-SafeNet 透明加密成密文，改用 git 通道还原重建（环境坑已记全局档案）。**军衔待总司令亲批** |
| 2026-09-09 | **（待总司令亲批晋升）** | 子项目 2.2「首页昨日战报」完工（同会话 6 Task subagent-driven-development 逐 Task 双审 + opus 终审放行）：纯函数层三件（`beijingDay`/`shiftBjDay` 北京日历日判据、`findStripDay` 昨日优先回看 7 天、`pickCrossLeagueStrip` 联赛序轮转封顶 4 场）+ `fetchScoresRange` ESPN scoreboard 日期区间实时取数（60s 缓存、六联赛并行各 1 请求、单联赛失败不拖垮）+ MatchCard 可选 `leagueTag`（默认零影响）+ MatchdayStrip 整文件重写（day+picks 契约）+ HomeView 装配切换退役静态月扫描（`lastCompletedMatchday`/`selectStripMatches` 退役）；施工中揪出并修复 08-31 E-SafeNet 手术重建时遗漏的 `standings.test.ts:139` 缺失 `}`（存量损坏已入 HEAD，单字符修复解全量回归红灯，单独成 commit）；388 单测全绿、typecheck/build 零错、浏览器五项手测全过（渲染/跨联赛弹窗/英文/403 容错拦截实锤/375px 零溢出）。两 commit 本地 main 未 push（`0d3a9135`+`dc7ed308`）。**军衔待总司令亲批** |
| 2026-09-10 | **营长**（复衔） | 总司令亲批「最近表现不错，晋升营长！」，合并 08-24/08-28/08-31/09-09 四笔待批战功：① 积分榜前端实时化 + 球员履历末段兜底 ② 球队旗面真彩重设计（子项目 2.1）③ 中超积分榜数据质量三件套（ESPN 勘误层 + 同分相互战绩排序 + 延期幽灵场根治 + Actions 体检红灯位）④ 子项目 2.2「首页昨日战报」完工并获总司令验收（两 commit 已核实入 origin/main）。另同日确认三案闭环销账：球衣号码数据生效关单、微信 pages.dev 分享无图悬案销案、core 管线断链修复后数据恢复。08-21 因擅自 push 降连长，此后四连功复衔 |
| 2026-09-10 | **（待总司令亲批晋升）** | 体检红灯治理 + GH 部署解耦 + 南特案勘误工程完工（同日 6 Task subagent-driven 逐 Task 双审 + opus 终审放行）：勘误表迁 match-fixes.json 单一事实源（前端 vite import + 体检脚本 fs 读同文件）+ filterKnownFixes 跳过在案场次（根治辽宁案 08-31 起体检永久红 → Fetch Data 连红 → GH 部署连坐 → 静态数据冻结 9+ 天的三连环伤）+ 南特腰斩场 ack 入表（联网取证 ESPN status.type=Abandoned 实锤）+ deploy.yml 删 conclusion 闸门（部署与体检解耦，恢复「体检红不阻塞部署」原设计）；施工中揪出并修复 applyMatchFixes 静默吞场 bug（命中勘误无 score/void 时整场从数据流蒸发 → 原样透传）+ 契约守卫单测加严（void/ack 布尔、score 非空、同引用锁）。398 单测全绿，typecheck/build 过，联网体检 08-31 以来首次 exit 0 回绿。**军衔待总司令亲批** |
| 2026-09-23 | **（待总司令亲批晋升）** | 查岗揪出 ESPN 区间语法废弃事故并一日闭环（commit `e2144c3e` 已 push，GH Pages 部署上线）：Fetch Data 自 09-17 起连红 4 次、静态数据冻结 9 天 → **本地复现定位** ESPN 废弃 scoreboard 日期区间（`dates=A-B` 一律 400 "Failed to get events endpoint."，单日/整月令牌仍通）→ 整月令牌 `dates=YYYYMM` 替代（三联赛逐场 eventId 与旧产物**全等**实测）→ 四处同修：脚本取数改令牌 + **赛季探测改令牌并失败出声明**（堵静默吞错）+ 前端 `monthToken` 替换 + `fetchScoresRange` 重写为「逐月取数 + 本地按日过滤（±1 天时区松弛）」；**识破并排除高危陷阱**——只修取数不改赛季探测会把 2025-26 旧季覆写进 2026-27（本地日志实锤 season 险停 2025）；六联赛端到端跑通（赛季正确切 2026、旧赛季文件零覆写、50 场=5 轮口径吻合）、体检 exit 0、403 单测全绿、typecheck/build 过、本地 + 线上浏览器双验通过；数据源约定新增「禁用区间语法，一律单日或整月令牌」。**军衔待总司令亲批** |
| 2026-09-28 | **（待总司令亲批晋升）** | 六联赛徽标上站 + FM2024 图标库建档（同日两仗）：① **FM2024 图标库全量摸清建档**——总司令的 FMG Standard Logos Megapack（6.8 GB / 约 33.4 万张 PNG）结构、六种变体、分辨率矩阵、config.xml 映射路径、六联赛 FM ID 对照（英超 `11`／西甲 `67`／意甲 `32`／德甲 `22`／法甲 `16`／中超 `130931`）全入档：`docs/fm2024-logos-inventory.md` + `docs/fm2024-logos/`（自建 Windows OCR 索引 + 压深底 + 带标签拼版三件工具，已入库）② **徽标接入六处**——首页战报带角标(16px)／积分榜·赛程页头(22px)／首页联赛卡(18px)／订阅卡(14px)／收藏卡(13px)，`public/leagues/` 六张 512×512 + `LeagueLogo.vue` + 映射 `src/utils/leagueLogo.ts`，六联赛齐全后退役文字角标；410 单测全绿、typecheck 过、浏览器逐处实测、非目标位置零影响。**施工教训（已入档铁律）：OCR 索引漏识（覆盖仅 68%）叠加批量读图错位，致"包内无中超"误判，总司令一句「中超应该有」逼出真相——索引只能缩小范围，核验一律用带标签拼版图**。另闭环 09-23 遗留：Fetch Data 09-24/26/27 三次实跑全绿、线上数据与 origin/main 完全一致，「由红转绿待闭环」销账。**军衔待总司令亲批** |
| 2026-11-03 | **（待总司令亲批晋升）** | 欧冠第七联赛上线并获总司令验收（2026-10-29 计划、8 Task，2026-11-03 验收通过）：ESPN `uefa.champions` 接入为第七联赛（36 队 / 1172 球员），页签/积分榜/赛程/球员/排行榜/对比/球队与球员详情/订阅收藏/iCal/首页联赛卡与昨日战报全接入；**积分榜只计 `league-phase`**、淘汰赛仅进赛程，`Match.stage` 为可选字段且仅欧冠静态数据写入（六联赛数据零变化）；赛季探测开幕月 9 月（7/8 月零赛事）、前端 `normalizeEvent` 恒映射 `season.slug → stage`（直播当月不漏场）；积分榜前 8 晋级区 + 专用图例（前 8 直接晋级 / 9–24 附加赛 / 25–36 淘汰）+ 375px 七项下拉；iCal 月窗口补次年 6 月（Aug–Jun 共 11 个月，六联赛仍 10 个月）；体检仅对欧冠淘汰赛跳过「平局标胜者」（点球大战会永久误报），post 未完成与 0-0 幽灵场照常查；转会抓取纳入欧冠；提交 `5ac5445f`/`2311f2e0`/`bf3fc85f`/`4c0f7251`/`983d916b`/`00d85b54`/`250e9a45`/`d84d903a`；433 单测全绿、typecheck/build 过；线上代码 10-30 部署，数据 10-31 起由定时 Fetch Data 生成（本地数据不入库），11-03 线上核验 `leagues.json` 七联赛 + 欧冠积分榜/赛程/球队/徽标全部 200。**军衔待总司令亲批** |
| 2026-12-15 | **（待总司令亲批晋升）** | 12-14→15 两日连战（性能 + 账号体系 + 首页重设计三大块）：**① 图片提速**（12-14，已验收）——274 张队徽/联赛徽标生成 128px WebP（均 5.4KB，↓11 倍）+ PNG 兜底，`smallLogoPath` 映射 + Canvas WebP 特性检测，TeamLogo/LeagueLogo 小图优先 error 逐级回退原图，整页队徽 1.2MB→110KB；`scripts/make-small-logos.py` 幂等工具。**② 首页减请求**（12-14）——`fetch-espn-scores.js` 增产 `matches/season-{YYYY}.json`（byMonth 分组），前端聚合优先 + 缺口月补拉 + 当月直播，~35 静态请求压成 7，聚合缺失整体回退逐月（待 Fetch Data 生成聚合）。**③ 子项目 3「用户账号 + 云端个人数据」**（12-14）——CF Pages Functions + D1（零外部依赖），六端点（health/register/login/logout/me/user-data），PBKDF2 加盐哈希、HttpOnly/Secure/Lax 会话 Cookie、邀请码原子销码、限频；前端 auth store + LoginView + 管理后台（概览/用户/邀请码三页签，防重复生成）；`cf-setup.js`/`invite-codes.js`/`make-admin.js` 零依赖脚本走 .env 令牌（gitignore，运行时走 D1 绑定不需令牌）；管理员 admin 已建。**④ 登录墙**（12-14）——CF 线路全站守卫（GH 无后端维持公开），登录页全屏门面「登录/邀请」页签。**⑤ 首页重设计 + icon**（12-15）——MyTeamCard v6 左旗右数（左队色旗面淡针纹 + 右 #131a2b 深底同联赛卡风格，六格战绩 + 进失球独立格 + 比赛段居中）、战报横排比分卡（scoreboard 变体，44px 大徽名压徽下，赛程页默认分支字节级不动）、联赛区 xl 四列英超焦点宽卡治孤儿卡 + 联赛色脊柱水印、icon A「字标金点」三件套修正 vite.svg 悬空引用、页头账号三件收进 UserMenu 头像菜单。**⑥ 体验加固连环**（12-15）——放行前必验服务端（checkSession + lastVerifiedAt 5 分钟复验，失效账号不误放）、退出/登录/路由加载条转圈反馈、登录退出云同步统一 fetchTimeout（12s/10s，根治转圈无限挂起）、首页整区转圈等齐再亮（不逐个蹦）、退出直达登录页 + 客户端清 Cookie。**⑦ 积分榜区带配色**（12-15，unslop）——赛事官方主题色常量 ZONE_COLORS（欧冠蓝/欧联橙/欧协联青/降级红/亚冠绿），zoneColorFor 联赛感知（中超顶部走亚冠绿 + 图例正名「亚冠区」），行 13% 语义底色 + 左色条移 sticky 队名列左缘（旧版被实底盖住）。**⑧ 队名译名后缀容错**（12-15）——teamName 精确未命中剥 FC/AFC/CF 等后缀再查，救回上海海港/申花等带后缀队。**⑨ 账号数据归属模型**（12-15）——账号拥有数据：退出/会话失效清空本机订阅收藏（clearAll），登录拉云端权威覆盖，账号间互不串；退役「本地迁移上云」（与新模型冲突且串号风险）。全量单测全绿（551+，两日新增逾百），typecheck/build 过，双线部署验收全绿。**军衔待总司令亲批** |
| 2026-12-16 | **（待总司令亲批晋升）** | 登录体验连环整改 + 跨境网络容错（总司令 12-16 连环反馈，五笔 commit `795e8d435`/`da9766391`/`7260a66e1`/`9ee5010c9`/`298429341`）：**① 启动门面**——首次导航落定前品牌加载页不露首页壳。**② 取消启动免登录**（拍板）——一律先落登录页，以前登录过自动填充用户名/密码（`remembered-credentials` 明文存本机知情取舍）由用户自己点登录；init 瘦身只探测线路不验会话。**③ 登录墙 fail-closed 堵 bypass**——线路判定改 hostname（github.io 公开；其余探测失败=未确认一律拦登录页），CF 5xx/403/挑战 HTML 不再误判无后端放行；否定结果绝不写死缓存（只信正缓存 '1'），一次超时不再判死登录；登录页「网络不佳」可重试（retryProbe 代际号防并发覆盖）。**④ 跨境网络容错**（`utils/fetchRetry`）——实测 pages.dev 约四成连接卡死（TCP 通但 TLS/正文停滞），裸 fetch 无超时致首页 Promise.all 无限挂；新增 fetchWithRetry/fetchJsonWithRetry（全程超时含正文 + 网络失败换连接重试，HTTP 错误抛 HttpStatusError 带正文不重试），静态数据/ESPN/登录/i18n 映射全接入，loadLeagues 在途去重。**⑤ 退出修正**（安全复审 M1）——ml_session 是 HttpOnly，JS 清 Cookie 是空操作→移除，退出改重试确保服务端吊销。**⑥ 三 agent 并行复审**（正确性/性能/安全）修复 HIGH-1（fail-closed 被 CF 错误响应击穿）/MEDIUM-2（登录 ESPN 正文超时）/MEDIUM-3（retryProbe 竞态）/M1；安全结论无高危。**⑦ 性能事实纠正**——Fetch Data 定时实为北京周一/四/六/日约 07:00（cron `0 23 * * 0,3,5,6`，非旧档 UTC06:00），聚合周四上午上线；standings forceFresh 死参数，暖访问本走缓存，聚合救冷启动（CF 请求约 88→22）。全量回归 577 测全绿（75 文件），typecheck/build 过。**军衔待总司令亲批** |
| 2026-12-17 | **（待总司令亲批晋升）** | 两仗（commit `603be4910`/`95b0ca9f4`）：**① 根治整站点击失效死循环**——总司令反馈首页变快但「哪儿也点不了」。先写失败测试复现：浏览超 5 分钟触发会话复验 checkSession，跨境网络失败/5xx 返回 false → 守卫弹 /login，但登录态仍在 → 登录页守卫又弹回 /，lastVerifiedAt 不更新 → / ↔ /login 无限重定向，vue-router 中止导航 → 每次点击失效。修：checkSession 仅 401（真失效）吊销弹登录，网络失败/其它 HTTP 错误一律 fail-open 放行并更新节流时间（真失效后续 /api 401 兜底）；顺手硬化 useEspnCoreFetch 裸 fetch。先红后绿。**② 球队赛程并入欧冠**——欧洲国内联赛（英/西/意/德/法）队赛程自动并入该队欧冠（同赛季年），中超无欧冠数据不并；Match 增可选 league 来源标注，每赛事聚合优先 + 缺口月补拉 + 当月直播，eventId 去重 + 时间排序；MatchList 按来源赛事取 league（弹窗/队徽按正确联赛）+ 跨联赛挂赛事徽章，主赛程页字节级零影响；球队赛程取数顺带切聚合优先省请求。边界：从欧冠进球队页暂只显欧冠（反向补国内联赛待加）。全量 582 测全绿（75 文件），build 过。**军衔待总司令亲批** |

### 近期经验教训（2026-12-15 入档）

1. **跨境网络请求必须设超时**：登录/退出 fetch 无超时，pages.dev 间歇性 TLS 停滞时请求永不返回也永不报错，busy 态永挂 → 转圈到天荒地老。所有会话请求统一 `fetchTimeout`（AbortController，登录/退出 12s、云同步 10s、验真/探测 8s）。
2. **慢请求必须有等待反馈**：无转圈被总司令误判为「退出失灵」。退出菜单项/登录按钮/路由加载条都要转圈；退出菜单请求未回不提前关（否则像没点上）。
3. **会话放行必验服务端，不只信前端旧态**：pinia 旧登录态会误放已失效账号；守卫进登录页前 checkSession 验真，日常浏览 5 分钟节流复验。退出时客户端也清 Cookie（服务端登出可能失败/超时，否则复检拿旧 Cookie 把人认回去）。
4. **区带色用赛事主题色，不用联赛色**：联赛色与欧联橙撞色（西甲橙）；欧冠蓝/欧联橙/亚冠绿固定不随联赛变。中超顶部是亚冠非欧冠，需专属色 + 图例正名。区带左色条别画在会被 sticky 队名列实底盖住的位置。
5. **队名译名要容错俱乐部后缀**：ESPN displayName 带 FC/AFC 后缀而译名表键不带，纯精确匹配落空掉英文；剥后缀再查一次通用救回。
6. **数据归属要先定模型**：账号拥有数据 → 退出清空本机 + 账号隔离；「退出保留本地 + 本地迁移上云」与之冲突且会串号，应退役。会话失效（401）也要清空本机，防旧数据串入下一账号。
7. **首页加载门控要整区等齐**：焦点联赛一回来就撤骨架会让其余卡/战报带逐个蹦；门控用整体 loading，等齐再一次性亮出。
8. **本机环境两坑**：① DSH 沙箱对仓库子目录无写权限（根目录可写），git/npm/python 写操作需逐次审批放行（danger-full-access）；② vitest forks 池在高负载下 worker 启动超时/退出崩溃（0xC0000005），用 `--pool=threads --maxWorkers=2` 稳。

### 近期经验教训（2026-12-16 入档）

9. **超时必须覆盖正文读取，不只是响应头**：CF 静态文件实测「响应头 200 但正文卡死」。只在 `await fetch` 阶段设超时、拿到 Response 就 clearTimeout，调用方再 `res.json()` 仍会无限挂。全程超时要让 AbortController 的 timer 罩住 fetch + json 解析（`fetchJsonWithRetry`）。
10. **fail-closed 的「明确无后端」判定不能靠「拿到任意响应」**：CF 故障/被挑战时返回 5xx/403/200-HTML，与 GH 的 SPA 回退无法用响应区分；把「拿到响应」当「明确无后端」会放行 bypass 且会话级写死。线路判定用 **hostname**（github.io=无后端公开；其余=应有后端，任何探测失败=fail-closed）。
11. **否定结果绝不写死缓存**：一次跨境探测超时若把「无后端」缓存进 localStorage，会把登录永久判死（后端恢复也不重探）。只信正缓存 '1'；失败不缓存、下次重探、提供手动重试。
12. **HttpOnly Cookie 用 JS 清不掉**：`document.cookie='ml_session=; Max-Age=0'` 对 HttpOnly Cookie 是空操作（RFC6265）。退出登录的真吊销在服务端（DELETE session），客户端清 Cookie 不可依赖；登出要重试确保服务端吊销成功。
13. **跨境约四成连接卡死，重试换连接≈必成**：单次成功率约六成，重试 2 次（共 3 次）≈98%。网络层失败（fetch reject/超时 abort）才重试；HTTP 4xx/5xx 是明确结果不重试（避免重试风暴撞限频）。非幂等 POST 登录重试可能多建会话（无害，自然过期）。
14. **文档里的定时/参数要核对真实代码，别凭记忆**：Fetch Data cron 实为 `0 23 * * 0,3,5,6`（北京周一/四/六/日约 07:00），旧档「UTC 06:00」有误；`standings.load` 的 `forceFresh` 是死参数（从未透传），暖访问本就走缓存。性能结论先量化真实请求数再下判断。
15. **多 agent 并行复审值得**：正确性/性能/安全三视角并行审一批改动，揪出自审漏掉的 HIGH（fail-closed 被错误响应击穿）、MEDIUM（正文超时未覆盖）与安全缺陷（HttpOnly 清 Cookie 空操作）。复审 agent 只读不改，主控整合修复，避免并发编辑冲突。

### 近期经验教训（2026-12-17 入档）

16. **会话复验网络失败要 fail-open，否则整站点击失效**：浏览超 5 分钟的复验 checkSession 若把「网络失败/5xx」当「会话失效」返回 false → 守卫弹 /login，但登录态仍在 → 登录页守卫又弹回 /，节流时间不更新 → / ↔ /login 无限重定向，vue-router 中止导航，表现为「点哪儿都没反应」。复验只有 401（真失效）才吊销弹登录；网络/服务器错误一律放行并更新节流时间，真失效由后续 /api 401 兜底。**先写失败测试复现死循环再修（红→绿）**。
17. **跨联赛合并赛程要标注来源赛事 + 去重**：球队赛程并入欧冠时，每场标 `league` 来源（弹窗 summary/队徽档案按正确联赛取），按 eventId 去重再排序；渲染层按 `match.league ?? 页面联赛` 取联赛、跨联赛挂赛事徽章，主赛程页（无 league 标注）字节级零影响。欧洲国内联赛队才并欧冠，中超无欧冠数据不并。


## 三、技术栈与架构偏好

- Vite 6 + Vue 3（`<script setup>`）+ Pinia + Vue Router 4（hash mode）+ TypeScript strict + Tailwind 4 + MiniSearch
- 环境钉版（2026-07-24 定）：Node ≥20.19（本地 20.19.6），`.nvmrc` / package.json engines / Actions setup-node 三处一致；Vite 钉 6（脚手架用 `npm create vite@6`，不用 latest）；vue-router 钉 `@4`（latest 已是 v5，要求 Vite 7/8，不兼容）
- GitHub Pages 静态部署（base `/MatchLab/` = 仓库名）；数据管线 = GitHub Actions + 零依赖 Node 脚本 → 静态 JSON
- 数据源定调：ESPN site.api 浏览器直连；ESPN core API 走 Actions；**Understat xG 已舍弃（2026-08-18 合规，链路保留 XG_ENABLED=false）**；FBref / Transfermarkt 弃用；懂球帝译名表用存量、不再持续抓；转会履历走 ESPN transactions（Actions 跑）

## 四、项目工作流

- **交流语言：永远使用中文交流**——汇报、提问、设计讨论、复盘全程中文，技术名词可保留英文但要克制能少则少，不许整句夹洋文（2026-07-27 总司令立规）
- 计划文档统一放 `projectDoc/plan/`，一个任务一个文件
- 数据结构与 API 接口不能变，UI 可大改
- 抓取脚本永远零依赖（仅 Node 内置模块）
- 开工须先获总司令明确指令，当前状态：✅ 子项目 1–1.9 全部完工 + 子项目 2.0「球队主页赛程」完工（2026-08-21）+ 积分榜前端实时化 + 球员履历末段兜底（2026-08-24：赛程/积分榜同源同实时，履历当前队兜底修复转会滞后；337 单测全绿；已 push）+ 子项目 2.1「旗面真彩重设计」完工（2026-08-28：349 单测全绿；已 push）+ 中超积分榜数据质量三件套（2026-08-31：ESPN 勘误层 + 同分相互战绩排序 + 延期场判据根治 + Actions 体检红灯；375 单测全绿；已 push）+ 子项目 2.2「首页昨日战报」完工（2026-09-09：六联赛混合·北京日历日·实时直连·轮转封顶 4 场；388 单测全绿；已 push，2026-09-10 总司令验收通过）+ core 管线断链修复 + 阵容球衣号码上线关单 + 微信 pages.dev 分享无图悬案销案（2026-09-10）；军衔 2026-09-10 复衔营长 + 体检红灯治理 + GH 部署解耦 + 南特案勘误工程完工（2026-09-10：6 Task 双审 + opus 终审放行，398 单测全绿，联网体检回绿 exit 0；已 push）+ ESPN 日期区间语法废弃修复（2026-09-23：查岗实锤 Fetch Data 连红 4 次 / 数据冻结 9 天 → 本地复现定位 ESPN 废弃 `dates=A-B` 区间 → 整月令牌替代（逐场 ID 等价）+ 赛季探测出声明堵静默吞错 + 前端两处同修；403 单测全绿，本地与线上浏览器双验通过；`e2144c3e` 已 push、部署上线；实跑 09-24/26/27 三次全绿 + 线上数据与 origin/main 一致，待闭环已销账）+ 六联赛徽标上站（2026-09-28：FM2024 图标库建档 `docs/fm2024-logos-inventory.md` + `docs/fm2024-logos/`（索引与工具链入库）；`public/leagues/` 六张徽标 + `LeagueLogo.vue` + `src/utils/leagueLogo.ts`，接入战报带/页头/联赛卡/订阅卡/收藏卡五处，退役文字角标；410 单测全绿，浏览器六处实测；`ba9c15e8` 已 push，线上部署生效）+ 欧冠第七联赛上线（2026-10-29 计划 + 8 Task，2026-11-03 总司令验收通过：ESPN `uefa.champions` 接入为第七联赛，36 队 / 1172 球员；积分榜只计联赛阶段、淘汰赛仅进赛程，`Match.stage` 仅欧冠写入；七页签全站接入 + 前 8 晋级区图例 + iCal 补 6 月窗口 + 体检淘汰赛豁免 + 转会纳入；433 单测全绿，typecheck/build 过；`d84d903a` 已 push，线上数据已由定时 Fetch Data 生成并经线上核验）+ **子项目 3「用户账号 + 云端个人数据」+ 登录墙 + 首页重设计**（2026-12-14→15：CF Pages Functions + D1 账号体系（邀请码注册/管理后台/PBKDF2/限频）+ CF 线路登录墙（GH 维持公开）+ 首页重设计（MyTeamCard v6 左旗右数/战报横排比分卡/英超焦点宽卡/UserMenu 头像菜单/icon A 字标金点）+ 图片 128px WebP 提速 + 赛季聚合减请求 + 体验加固（放行验真/转圈反馈/请求超时/退出直达登录页/账号数据归属隔离）+ 积分榜区带赛事主题色（中超亚冠绿）+ 队名译名后缀容错；全量单测全绿，双线部署验收全绿；计划 `projectDoc/plan/2026-12-14-user-accounts.md`、`2026-12-14-season-aggregate.md`；**赛季聚合文件待 Fetch Data 生成**）+ **登录体验连环整改 + 跨境网络容错**（2026-12-16：取消启动免登录改一律先落登录页 + 凭据自动填充由用户点登录；登录墙 fail-closed 堵 bypass（hostname 判线路，CF 错误响应不放行，否定结果不写死缓存）；`utils/fetchRetry` 全程超时含正文 + 网络失败换连接重试，静态数据/ESPN/登录/i18n 映射全接入；退出改重试确保服务端吊销（HttpOnly Cookie JS 清不掉）；三 agent 并行复审修复 HIGH/MEDIUM/安全缺陷；577 单测全绿，typecheck/build 过；详见 CLAUDE.md 2026-12-16 军衔条目与经验教训 9–15）
- **数据提交约定**（避免和 daily Actions 冲突）：本地跑 fetch 脚本（fetch-espn-core/fetch-understat/fetch-espn-scores/build-team-map/fetch-dqd-players 等）只用来验证脚本能跑，**不要 `git add public/data/`**。数据文件由 `.github/workflows/fetch-data.yml` 每周一/四/六/日北京时间约 07:00 跑（cron `0 23 * * 0,3,5,6` = UTC 周日/三/五/六 23:00；或手动触发 workflow_dispatch）。本地代码改动 commit 时显式 `git add src/ scripts/ docs/ types/ package.json` 等代码路径，避开 `public/data/`，否则 push 时会和 daily Actions 的数据 commit 撞冲突。如要立即更新线上数据：到 GitHub Actions 页面手动触发 "Fetch Data" workflow。

---

# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概况

七大联赛（英超/西甲/意甲/德甲/法甲/中超/欧冠）足球数据查询网站，**Phase 0–6 MVP + 子项目 1–1.9（个人化 + 移动端兼容系列）均完工**（线上部署 https://davidgao1024.github.io/MatchLab/）：Vite 6 + Vue 3 + TS strict + Tailwind 4 脚手架、hash 路由 + Pinia、部署工作流、数据管线（fetch-espn-core / fetch-understat / fetch-espn-scores / build-team-map / fetch-dqd-players 五个零依赖脚本 + 定时抓取工作流）均已入库，`public/data/` 含七联赛静态数据（球队 148 / 球员 4613 / 队名映射 26 条 / 球员中英译名 31393 变体）；前端积分榜 + 赛程 + 首页 + 比赛详情弹窗 + 球员/球队详情（球员含**转会履历**）+ 排行榜 + 对比页 + 个人化（球队订阅 + 收藏夹 + iCal 导出 + 伤员端点 + 隐私模式 readOnly）齐上线（433 项单测全绿，typecheck/build 通过）；2026-08-18 合规收尾（国旗/队徽本地化 + xG 舍弃 + 免责声明 + 降频）+ 新赛季切换；2026-08-24 积分榜前端实时计算 + 球员履历当前队兜底；2026-08-28 球队旗面真彩重设计（主色实底 + 副色针纹 + 纯色边框，accent 点缀全收）；2026-09-09 首页战报带改多联赛混合「昨日战报」（北京日历日昨日优先回看 7 天 + ESPN scoreboard 实时直连 + 联赛序轮转选场封顶 4 场 + 每卡联赛徽标）；2026-11-03 欧冠作为第七联赛上线并验收（积分榜只计联赛阶段 + 淘汰赛仅赛程 + 前 8 晋级区图例，36 队 / 1172 球员）。

动手写任何功能代码前，先读 `docs/implementation-plan.md`（施工图纸）——技术栈、目录结构、数据管线、Phase 0–6 分步计划与验收标准都在里面，按阶段执行，不要另起架构。

## 两份文档的分工

| 文档 | 性质 | 内容 |
|---|---|---|
| `docs/data-site-mvp-plan.md` | 调研活文档 | 数据源可行性结论、已验证端点清单、倒序调研记录、决策日志。新调研结论追加到「调研记录」，关键决策写入「决策日志」 |
| `docs/implementation-plan.md` | 施工图纸 | 技术栈（Vite 6 + Vue 3 `<script setup>` + Pinia + Vue Router 4 hash mode + TS strict + Tailwind 4 + MiniSearch）、目录结构、数据文件拆分策略、分阶段实施计划 |

## 现有脚本（零依赖，仅 Node.js 内置模块）

```bash
# ESPN core 全量抓取（球队/球员/排行榜，5 联赛 ~6500 请求，约 40 分钟，常态由 Actions 跑）
node scripts/fetch-espn-core.js                    # 全 5 联赛 → public/data/{league}/
node scripts/fetch-espn-core.js eng.1              # 单联赛；PLAYERS_LIMIT=10 可冒烟测试

# Understat xG 数据（免费无 Key；CORS 实测不通，只能服务端/Actions 抓取）
node scripts/fetch-understat.js                    # 全 5 联赛 → public/data/{league}/xg/
node scripts/fetch-understat.js EPL 2025           # 单联赛（Understat/ESPN slug 均可）+ 赛季

# ESPN site.api 赛程 + 本地算积分榜（standings 端点返回空的已知坑，从比分本地计算）
node scripts/fetch-espn-scores.js                  # → public/data/{league}/matches/{YYYY-MM}.json + standings.json

# Understat ↔ ESPN 队名映射（依赖上面两个脚本的产物）
node scripts/build-team-map.js                     # → public/data/mappings/team-name-map.json

# 懂球帝球员中英文译名抓取（Phase 3 弹窗中文化，Actions 跑）
node scripts/fetch-dqd-players.js                  # 默认抓英超全 20 队 → 合并到 players-zh.json
node scripts/fetch-dqd-players.js --csl           # 中超全 16 队
node scripts/fetch-dqd-players.js --laliga         # 西甲全 20 队
node scripts/fetch-dqd-players.js --seriea         # 意甲全 20 队
node scripts/fetch-dqd-players.js --bundesliga     # 德甲全 18 队
node scripts/fetch-dqd-players.js --ligue1         # 法甲全 18 队
node scripts/fetch-dqd-players.js --epl --laliga --seriea --bundesliga --ligue1 --csl  # 六联赛全抓
node scripts/fetch-dqd-players.js 50000513         # 单队测试（阿森纳）

# 译名表后处理（覆盖率提升工具链，幂等可重复跑）
node scripts/augment-player-zh.js                 # 对 zh.json 补反序 + 去重音变体（中国序↔西方序 + 音标兜底）
node scripts/handfill-player-zh.js                # 把 i18n.ts PLAYER_ZH 手填区同步到 zh.json（中超外援补丁）

# FBref HTML 解析原型（URL 模式被 Cloudflare JS 挑战拦截，只能用浏览器手动保存的本地 HTML）
node scripts/fetch-fbref.js tmp/fbref/overview.html data tmp/fbref/squads

# 国旗/队徽本地化（2026-08-18 合规，下载到本地替代 ESPN 盗链）
node scripts/fetch-flags.js                         # flagcdn 国旗 → public/flags/{iso2}.png
node scripts/fetch-logos.js                         # ESPN 队徽 → public/logos/{id}.png

# 转会履历（ESPN athletes/{id}/transactions，联赛级汇总，2026-08-18）
node scripts/fetch-transfers.js                     # 全 7 联赛（含欧冠）→ public/data/{league}/transfers.json
LEAGUE=eng.1 node scripts/fetch-transfers.js        # 单联赛；PLAYERS_LIMIT=N 冒烟
```

- Understat 联赛参数：`EPL` / `La_liga` / `Serie_A` / `Bundesliga` / `Ligue_1`；`2025` 表示 2025–26 赛季
- Understat 输出：`xg/standings.json`（积分榜 + xG/xGA/xpts + 每队逐场历史）、`xg/players.json`（全量球员 xG 统计）
- 抓取脚本公共库：`scripts/lib/http.js`（UA/gzip/重试/比较写入）、`scripts/lib/espn-endpoints.js`（端点常量 + 联赛配置）
- 定时抓取：`.github/workflows/fetch-data.yml`（cron `0 23 * * 0,3,5,6` = 北京周一/四/六/日约 07:00；已含 fetch-transfers，数据无变化不 commit）
- FBref 路径已被 Understat 取代（数据更干净、无反爬），脚本仅保留 HTML 解析逻辑备用
- 新写抓取脚本沿用同一约定：纯 Node 内置模块（https/zlib/fs）、UA 设置（默认浏览器 UA；**服务端抓 site.api 必须用 curl UA**，见数据源结论关键事实）、gzip 解压、请求间隔（≥200ms）、数据无变化不 commit；脚本为 CommonJS（由 `scripts/package.json` 的 `type: commonjs` 隔离，不受根 package.json `type: module` 影响）
- **空榜防线**（2026-08-10 增设）：`fetch-espn-scores.js` 全月份抓取失败时拒绝写榜并抛错，让工作流红灯——08-05 事故证明「静默用空数据覆写」比抓取失败本身危害更大；**Actions 红灯务必查看原因**，别只等第二天自动重跑

## 架构核心（需综合多份文档才能拼出的大图）

**两段式数据流**：GitHub Actions 跑零依赖抓取脚本 → 生成静态 JSON（git 跟踪，放 `public/data/`，Vite 自动复制到 dist）→ Vue SPA 部署到 GitHub Pages。

浏览器只 fetch 三类东西：
1. **ESPN site.api**（实时数据：比分/阵容/事件/H2H/伤病）——CORS 已验证，浏览器直连，**比分不进 Actions**
2. **本站静态 JSON**（低频数据：球队/球员档案/统计/排行榜/转会履历）——由 Actions 预生成，按 联赛 → 球队 → 球员 懒加载
3. **积分榜 = 前端实时算**（2026-08-24 起）：当月比分走 ESPN 直播直连 + 历史月读静态 `matches/{month}.json` → 前端 `computeStandings` 本地算榜（中超 9 队扣分表 `POINT_DEDUCTIONS` 随迁前端）。`standings.json` 仍由 Actions 生成但前端不再读，属无害冗余

**ESPN core API（sports.core.api.espn.com）和 Understat 绝不在浏览器调用**（CORS 未验证/大概率不通），一律走 Actions → 静态文件。全量数据约 100–150 MB，禁止整包加载；拆分策略与首屏预算见 implementation-plan.md §5。

## 数据源结论（调研核心产出，勿重复踩坑）

| 源 | 覆盖 | 状态 |
|---|---|---|
| ESPN site.api | 赛程/比分/阵容/事件/28 项技术统计/H2H/伤病；联赛 slug：`eng.1` / `esp.1` / `ita.1` / `ger.1` / `fra.1` / `chn.1` / `uefa.champions` | ✅ 浏览器可直连 |
| ESPN core API | 球队（颜色/队徽/场馆）、球员档案 + 70+ 字段统计、12 项联赛排行榜、26 个历史赛季、220 个联赛元数据 | ✅ 走 Actions |
| Understat | 五大联赛 xG/xA/npxG/xGChain/xGBuildup、球员逐场时间线、单场阵容细位置 | ❌ 2026-08-18 合规舍弃（链路保留，`XG_ENABLED=false`） |
| 懂球帝 | 球员中英文译名对照表（roster API + 球员详情页 NUXT vm 沙箱提取）；season_id 实测：英超=24646、西甲=24651、意甲=24596、德甲=24648、法甲=24652、中超=26322 | ✅ Actions 跑 `scripts/fetch-dqd-players.js` |
| FBref | 射门坐标地图等 | ❌ Cloudflare JS 挑战，curl/Node/CF Worker 反代都过不了 |
| Transfermarkt | 身价/转会 | ❌ 405 人机验证（CloudFront），且逆向爬违背合规；转会改用 ESPN transactions |
| ESPN transactions | 球员转会履历（`athletes/{id}/transactions`，date/from/to/amount） | ✅ 走 Actions `fetch-transfers.js`；最新到 2024、无当季、金额仅 4.2% 覆盖 |

**关键事实**：
- ESPN core 的 team/athlete ID **跨赛事全局一致**（Arsenal=359 在 EPL/UCL 相同；Haaland=253989 跨赛事相同）——ESPN 内部合并无需映射表，数据模型按 `(entity_id, league_slug, season)` 三元组组织
- Understat **只覆盖五大联赛**，杯赛（UCL/UEL/UECL）404；UCL/UEL 的 xG 目前无免费源
- Understat 已知坑：`getPlayersStats` 的 position 参数不过滤（单次调用取全量即可）；history 里的 `wins/draws/loses/pts` 是单场值（0/1），累计必须 reduce 求和；无 fixtures 端点（未来赛程用 ESPN scoreboard）
- ESPN standings 端点返回空 → 积分榜本地从比分计算（`computeStandings()` 模式，沿用世界杯项目）。2026-08-24 起积分榜改**前端实时算**：当月直播直连 + 历史月静态 JSON → `src/utils/standings.ts` 的 `computeStandings`（与脚本同算法，扣分配置 `POINT_DEDUCTIONS` 仅中超 9 队有值）
- **site.api 服务端抓取 UA 坑（2026-08-10 实测）**：Akamai 反爬拦「服务器 IP + 浏览器 UA」组合返 403——服务端抓 scoreboard 必须传 `{ ua: UA_CURL }`（`curl/8.5.0`，定义在 `scripts/lib/http.js`）；真实浏览器直连（实时比分）与 core API 均不受影响。2026-08-05 此坑曾致六联赛积分榜被空榜覆写、线上空窗 5 天（复盘见 data-site-mvp-plan.md 2026-08-10 调研记录）
- **欧冠（`uefa.champions`，第七联赛，2026-11 上线）**：`LEAGUES` 配置 `hasStages: true` + `standingsStage: 'league-phase'`；积分榜只计联赛阶段，淘汰赛（含点球平局）只进赛程。`Match.stage` 为可选字段，仅欧冠月文件写入（六联赛数据零变化）；前端 `normalizeEvent` 恒映射 `season.slug → stage`，保证直播当月不漏场。ESPN 单季聚合端点去掉 `types/1` 后 404 → **球员与排行榜按联赛阶段统计（淘汰赛不累计，数据源限制）**。赛季探测开幕月为 9 月（7/8 月零赛事）；前端月窗口为 Aug–Jun 共 11 个月（补次年 6 月决赛月，六联赛仍 10 个月）。`ZONE_CONFIG['uefa.champions'] = { ucl: 8 }`：前 8 直接晋级 + 9–24 附加赛 + 25–36 淘汰；徽标 `public/leagues/uefa.champions.png`（ESPN 自托管下载，可在拿到 FM 路径后替换）；9 支未收录球队中文名已补 `TEAM_ZH`。Actions core 请求约 +2300（全量约 8600，单次 75–85 分钟）
- **site.api 取数禁用日期区间语法（2026-09-23 实测）**：`dates=YYYYMMDD-YYYYMMDD` 已被 ESPN 废弃，一律 **400**（"Failed to get events endpoint."）；**单日 `dates=YYYYMMDD` 与整月令牌 `dates=YYYYMM` 仍通**（`YYYY` 赛季令牌只返 100 条截断，不可用）。工具函数：脚本侧 `scripts/lib/espn-endpoints.js` 的 `monthToken()`、前端 `src/composables/useEspanFetch.ts` 的 `monthToken()`。区间语义需前端本地过滤（见 `fetchScoresRange`）。此坑曾致管线连红 4 次、数据冻结 9 天（复盘见 data-site-mvp-plan.md 2026-09-23 调研记录）
- ESPN injuries 端点（`/{league}/injuries?team={teamId}`）CORS 实测 200 OK，浏览器直连（子项目 1 Task 13 验证）；实际结构 ≠ plan 假设：顶层 `injuries` 数组（非 `athletes`），每条 `athlete.{id,displayName}` + `type.{description}` 对象（非字符串）+ `status` 顶层字符串；预季五大联赛全返 0 条，赛季中复测待回归。`fetchTeamInjuries(league, teamId)` 5 分钟缓存
- 球员**单赛季**统计用 `/seasons/{year}/types/1/athletes/{id}/statistics/0`；不带 seasons 路径的 `.../athletes/{id}/statistics/0` 是生涯累计，两者别混用
- 端点完整清单在 data-site-mvp-plan.md 的 2026-07-21 几篇调研记录里，写抓取脚本前先查
- 球员中文译名：`public/data/mappings/players-zh.json`（31393 个变体，覆盖英超/西甲/意甲/德甲/法甲/中超六联赛全队 + 反序/去重音/撇号/单名兜底 + 中超外援+DOB匹配手填），App.vue 启动时 `loadPlayerNames()` 异步加载合并到 PLAYER_ZH；`playerName(name, lang)` 函数带去重音 + 大小写不敏感 + 撇号兜底 + 单名兜底 + 分词回退；中文模式命中显示译名，未命中显示 ESPN shortName。当前 ESPN 一线队命中率：英超 81.1% / 西甲 85.7% / 意甲 73.7% / 德甲 87.2% / 法甲 83.0% / 中超 **95.9%**（总计 83.7%）；2026-08-24 新赛季升班马+新援加入后降至五大赛 73–81% / 中超 95.2%（总计 79.6%），总司令拍板「先接受现状」不补（懂球帝在合规章程禁止清单，恢复需踩线）
- 个人化数据（子项目 1）：订阅 + 收藏夹 localStorage 持久化（key=`matchlab:subscriptions` / `matchlab:favorites`，version=1，debounce 200ms 写盘），多 tab 同步走 `storage` event；隐私模式 localStorage 不可写 → store `readOnly=true` flag → SubscribeButton/FavoriteButton/ExportCalendarButton 三按钮 disabled，避免无效操作
- 转会履历（2026-08-18）：ESPN core `athletes/{id}/transactions`（跨联赛、不带 league/season 前缀）；联盟级 `leagues/{slug}/transactions` 端点返回空，故逐球员遍历；数据**最新到 2024、无当季转会、金额约 4.2% 有值**（其余 Undisclosed）；五大联赛 ~6 成球员有履历，中超本土基本无（青训未转会）；前端 `buildCareer()` 把转会整合成「效力球队 + 年份区间」（同队多次租借合并、最新队标"至今"）。2026-08-24 起 `buildCareer` 显式传当前队兜底——当前队 ≠ 最后转入队时，原队收尾当前年、追加当前队至今（运行时兜底不动数据文件，ESPN 补录真实转会后自动切回准确年份）；转会数据源候选德转仍 405+AWS WAF captcha 不可用

## 跨源 Join（ESPN ↔ Understat）

- 球队：26 条队名差异（如 `Tottenham` vs `Tottenham Hotspur`，Bundesliga 最多 10 条），维护 `UNDERSTAT_TEAM_MAP`。草稿曾存在于旧工作区 `tmp/fbref/out/understat-team-map.json`，**本仓库没有该文件**，需按 data-site-mvp-plan.md「2026-07-21 — 五大联赛全覆盖」一节的差异清单重建
- 球员：lower-case 姓名精确匹配命中率 92.5%，残余 7.5% 为音译/顺序差异（`Tomás Soucek` / `Hwang Hee-Chan` / `Toti Gomes` 类），用去重音 + 编辑距离 fuzzy match + 人工 `player-name-map.json` 兜底
- 位置码：Understat 细（GK/DL/DC/DR/DMC/AMC/AMR/AML/FW，阵容可视化需要这套）vs ESPN 粗（G/D/M/F）

## 约定与待办

- 交流语言：永远使用中文交流（2026-07-27 立规）；文档与日志中文为主，技术名词保留英文
- 复用来源：本项目沿用世界杯数据项目的模式（`ESPN_TEAM_MAP` 队名映射、本地算积分榜、足球场阵容可视化、时区转换）；旧项目代码不在本仓库，复用清单见 implementation-plan.md §11
- **ESPN core API CORS 已验证（2026-07-24）**：浏览器可直连（200 OK），site.api 复核通过，Understat 不通实锤。架构定为方案 A：core 数据仍全走 Actions（批量直连转移限流风险 + CORS 非 ESPN 承诺），CORS 通道仅作 Phase 6 历史赛季按需直连 + 调试备用
- GitHub Pages 部署：Vue Router 用 hash mode；`vite.config.ts` 的 `base` 已定为 `/MatchLab/`（= 实际仓库名，2026-07-24 落地）。**前端 fetch 静态 JSON 一律走 `import.meta.env.BASE_URL` 前缀，禁用 `/data/...` 绝对路径**（base 子路径下会 404）
- Actions 额度：低频数据每天 1 次全量抓取约 55 min/天（实测 6339 请求 ≈ 55 min 墙钟），月耗 ~1650 min，在 2000 min/月 免费额度内但余量不大——不要再往 Actions 加高频任务，比分实时数据走浏览器直连
