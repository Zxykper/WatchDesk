## 项目目标与核心大需求

- 观澜 WatchDesk 是面向个人用户的本地看盘、研究、预警、模拟交易与可选加密云同步工作台。
- 状态以 **v1.7.23** 主线为准。[x] 已完成，[~] 进行中或部分支持，[ ] 未开始。
- [x] 首次启动可选择游客模式或邮箱登录/注册，并选择 A 股或美股，后续按设备恢复进入方式与上次市场，顶栏可直接切换。
- [x] 支持代码、中文名和拼音找股，A 股除权除息标识与完整名称分开显示。
- [x] 自选支持分组、排序、搜索及批量操作；大列表在自选股中心按可见区域渲染，侧栏 150+ 只起分组渲染与事件委托，支撑千股流畅切换。
- [x] 两市自选侧栏展示名称、分时简图、最新价及日涨跌幅，支持收起和展开。
- [x] 行情中心展示指数、自选股和市场概览，可从列表联动到主图。
- [x] A 股复盘提供竞价中心、七因子研究评分与行业梯队。竞价只采纳北京时间 09:25–09:30 前台有效快照，锁定首笔，禁止盘中数据回填。回归运行 node scripts/menus-audit.cjs。
- [x] A 股量化中心复用七因子竞价样本、分时成交批次与概念榜。核心池锁定名单与权重，入池表现仅按前台采样，题材轮动仅记录本机观察日。修改后运行 node scripts/menus-audit.cjs。
- [x] A 股智能复盘按交易日核对资金与竞价。wd5.cnObservation.v1 存最近 20 份本机计划，可手动迁移，私人笔记、复核结果不进入 AI 请求。修改后运行 node scripts/menus-audit.cjs 与 node scripts/ai-review-audit.cjs。
- [x] A 股分时资金按同日交易分钟对齐。强势股、昨日涨停池支持按日期查看，当前概念与入选依据不可用于历史归因。修改后运行 node scripts/menus-audit.cjs。
- [x] A 股可查行业成分、强弱对比、资金流向、龙虎榜、涨停连板和市场情绪。
- [x] 美股可查宽基及行业 ETF、相对 SPY 表现和行业涨跌分布。
- [x] 个股详情提供行情、财务、历史同期及综合诊断，数据缺失有明确提示。
- [x] 支持分钟、日、周、月 K 线，按市场提供分时、复权或延长交易时段选项。
- [x] 支持导入本地日线 CSV，离线样本可用于查看图表和试算公式。
- [x] 行情引擎（#13）支持双源/备用网关故障切换、请求合并、延迟监控、历史日/分钟线核查与常规时段分钟线手动修复。
- [x] A 股行情缓存下载管理（#15）支持按板块预下载近 60 个交易日不复权日线，支持标准/低速后台下载、暂停、断点续传和重试失败项。
- [x] 看盘矩阵支持同时间光标、统一缩放、点选换位、涨跌幅排序和前台异动提醒。修改后运行 node scripts/matrix-audit.cjs。
- [x] 支持单图、多图、光标联动、画线、测量、历史回放和图表导出。
- [x] 支持指标库、主副图管理、指标组合、图例读数及单线显隐。
- [x] 公式编辑器支持可读源码导入、校验、预览、兼容检测、保存和导出；已完成主副图统一识别、A 股历史股本补齐与 6 组经典指标回归（#12）。
- [~] 通达信函数、跨周期引用、财务与筹码字段已有覆盖，仍需按样本补齐；CZS/COS 走选股方案入口，TN6 可识别格式，执行仍需可读源码。
- [x] 信号支持交叉方向、零轴分类、文字或符号、颜色和单独大小设置；近期信号展示含义与时间，点击定位对应 K 线。
- [x] 支持条件选股、可视化组合、策略库、扫描记录及 A 股本地日线定时扫描。
- [x] 策略回测支持成本、滑点、退出条件、参数优化和结果对比。
- [x] 智能盯盘与预警（#14）覆盖单股及批量、多指标组合、跨周期共振、突然放量、60 秒急涨急跌、突破新高与画线预警，支持时间轴分组、触发定位、收盘报告、信号矩阵与桌面通知。
- [x] 交易计划联动仓位计算，真实交易日志支持持仓、收益及策略复盘。
- [x] A 股和美股模拟账户支持下单、委托、持仓、止盈止损及独立成交日志；模拟账户中心展示净值、资产分布、持仓和盈亏。
- [x] AI 支持自然语言选股、公式修复、投研问答、报告收藏和本地回看；自定义 AI 服务支持基础地址补全、获取模型、测试连接及分类报错。
- [~] 自定义中转站经模拟接口验证，具体服务商、模型权限和计费需分别核实。
- [~] 美股支持可选富途 OpenD 接入，真实授权环境验收须与协议模拟测试区分。
- [x] 设置中心与全部功能支持中文、全拼、首字母搜索，可收藏或固定常用入口；支持跨设备数据迁移与本机自动快照（最近 5 份）。
- [x] 提供主题预览、涨跌色设置、首次引导、功能教程、快捷键练习、帮助中心以及中英文用户协议、免责声明和隐私政策（v2.2）。
- [x] 工作台支持停靠、分屏比例、侧栏模块排序、命名布局及本地备份恢复；右侧栏面板支持标题直接拖出与全区域吸附（PR #24）。
- [x] Issue #9 已支持七种工作台内组件，包括自选行情、五档盘口、近期信号、模拟持仓、模拟下单、行情预警和键盘看盘，可拖动、缩放、折叠、吸附停靠、调节透明度并恢复布局。
- [x] 电脑端支持 AI 投研独立报告弹窗、短屏布局、超宽屏底部自选卡片和独立监视窗口。
- [x] Windows 支持迷你行情、投屏、自选、概览与模拟盘独立窗口，按市场记忆位置、大小和置顶，支持移屏、收回及唤醒重连。
- [~] 其他组件独立化、混合 DPI 多屏热插拔与物理休眠实测仍待评估。
- [x] 手机端提供五标签导航、行情抽屉、K 线双指缩放、双击/重点周期回最新、分组设置、4×2 功能网格、移动端报价分行显示与无遮挡滚动条。
- [x] 手机端适配模拟盘资产 KPI 与持仓、交易日志、信号矩阵、预警底栏和账号中心，折叠屏支持转屏恢复停靠。
- [x] iOS 可添加至主屏幕独立运行（三主题顶栏零色差），网页和 PWA 支持前台版本检查。
- [x] Node.js 服务支持本机模式与 Render 等托管环境的公网模式。
- [x] Windows 桌面端 OTA 自动更新（#10、#11）支持签名清单与 SHA-256 校验、运行库哈希选包、断点续传、更新角标、更新管理中心、中断事务恢复、手动回退与加密用户数据快照。
- [~] Windows 桌面端 OTA 仍待补充双真实 Windows 登录会话并发启动、物理断电恢复验收及可选国内镜像/差分包评估。
- [x] 可选邮箱和 Google 账号与两市加密云同步（#16，v1.6.0–v1.6.20）：打开账号中心直接显示登录入口，输入邮箱后按是否已有账号转到登录或注册；支持游客模式、邮箱注册、6 位限时单次验证码登录、密码登录、密码重置、自动加密同步（AES-GCM）、版本核对与并发冲突保护；账号中心采用电脑端双栏/手机端单栏、密码显隐与强度提示设计，隐藏同步服务地址 UI，覆盖三套主题与中英文零溢出；支持独立 SQLite 或 Render PostgreSQL，以及 Resend / Google Apps Script 邮件通道。
- [x] Issue #6 支持中英文切换，Windows 安装语言可影响首次启动语言。

## 虚拟货币

- src/desk-ui.css 管理三市场主题、市场选中态与周期下划线。三个市场直接复用 src/index.html 顶栏、账号、设置、全部功能、图表、画线和自选分组。虚拟货币使用独立 USD 模拟账户 1–3，按交易所隔离，数量最多 8 位小数。
- src/coins.html、coins.js、coins.css 与 crypto-feed.js 提供现货行情面板及适配层。工作台本机键使用 crypto:<交易所>: 前缀，迁移旧版自选与公式。按交易所隔离，UTC 全天运行。以 base+USD 标识币种，优先 USDT、备用 USDC，用 Kraken 同期汇率折算。无汇率不可假设等价。自选、布局和模拟账户支持加密同步。watchdesk.crypto.v1 仅存本机，不进入股票同步或模拟盘。运行 node scripts/crypto-audit.cjs。

## 技术栈与关键目录

- `package.json` 定义版本（`1.7.23`）、Node.js 范围、依赖（`pg`、`jose`）及 npm 命令，`Start-WatchDesk.cmd` 为 Windows 启动入口。
- `server.js` 提供 Node.js 本机/公网 HTTP 服务、静态资源、行情路由、自定义 AI 转发及可选嵌入的同步接口。
- `sync-server.js`、`email-auth.js`、`google-identity.js` 提供独立/嵌入账号同步服务、SQLite/PostgreSQL 存储、邮箱验证码认证与 Resend / Google Apps Script 发信。
- `src/welcome.html`、`src/index.html`、`src/style.css` 负责市场入口、工作台结构和主题。
- `src/app.js`、`src/appearance.js` 负责工作台启动、主题外观、行情切换和 Canvas 图表。
- `src/cloud.js` 负责游客模式、账号中心、邮箱验证码/密码认证、AES-GCM 自动云同步与冲突保护。
- `src/privacy.js`、`src/privacy.css` 负责首次政策确认、用户协议、免责声明与中英文隐私政策展示。
- `src/dashboard.js` 负责自选侧栏、功能入口与引导。
- `src/workspace.js` 负责自选股中心、工作台布局、跨设备迁移、本地快照、预警与独立监视窗口。
- `src/widgets.js` 管理浮窗、锚点、停靠、侧栏拖放吸附、键盘看盘、手机导航和前台更新。
- `src/i18n.js` 处理翻译与语言切换，`src/i18n-en.js` 保存英文词典。
- `src/manifest.webmanifest`、`src/sw.js`、`src/apple-touch-icon.png` 和 192/512 图标用于 PWA 安装与静态资源缓存。
- `src/market.js`、`src/intraday.js`、`src/opend.js`、`src/quote-engine.js` 处理行情、分时、OpenD 接入及双源引擎保护。
- `src/china.js`、`src/cnstore.js`、`src/downloads.js` 处理 A 股数据源、缓存、选股数据及近 60 日分板块后台下载。
- `src/quotes.js`、`src/cnview.js`、`src/overview.js` 负责报价、详情和市场概览。
- `src/funds.js`、`src/flowboard.js`、`src/darkflow.js` 负责资金分析。
- `src/indicators.js`、`src/tdx.js`、`src/editor.js` 负责内置指标、公式引擎与编辑器。
- `src/signals.js`、`src/insights.js` 负责信号和分析。
- `src/research.js`、`src/strategy.js` 负责研究界面、AI、选股与回测。
- `src/plans.js`、`src/sizing.js` 负责交易计划及仓位计算。
- `src/journal.js`、`src/paper.js` 负责交易日志和模拟交易。
- `desktop/WatchDesk.cs`、`desktop/app.manifest` 为 Windows WinForms / WebView2 宿主、OTA 更新器与清单。
- `desktop/host.js` 管理桌面端本地服务生命周期。
- `desktop/build.ps1`、`desktop/installer.ps1`、`desktop/Setup.nsi` 负责桌面构建与 NSIS 安装。
- `tests/` 为 Node.js 测试（当前 534 项），`scripts/google-audit.cjs`、`scripts/ui-suite.cjs`、`scripts/cloud-audit.cjs`、`scripts/sidebar-drag-audit.cjs` 等用于浏览器验收，`scripts/watchdesk-mail.gs` 为 Google Apps Script 发信脚本。
- `README.md`、`docs/GUIDE.md`、`docs/CHANGELOG.md`、`docs/ROADMAP.md`、`docs/SYNC.md`、`docs/OTA.md`、`docs/QUOTE-ACCEPTANCE.md` 及中英文协议文档记录入口、用法、规范与验收。

## 架构约束与已踩过的坑

### 本机服务与公网部署

- 两市共用一套工作台。外观模式与切换时间全局共用，涨跌配色分市场保存。切换市场保留各自自选、配置、交易数据和货币口径。
- 保持浏览器和桌面端的本机来源稳定。更换主机名、端口或浏览器配置会隔离本地存储。
- 网页默认监听 `127.0.0.1:8765`，桌面端默认 `127.0.0.1:18765`，独立同步服务默认 `127.0.0.1:8877`。本机模式和桌面宿主必须保持回环监听，本机网页改端口使用 `WATCHDESK_PORT`。
- 独立启动 `server.js` 时，`WATCHDESK_PUBLIC=1` 或非空 `PORT` 均触发公网模式，监听 `0.0.0.0`。本地启动先检查继承的环境变量，勿用 `PORT` 调整本机端口。
- 公网模式保留 Origin 解析及主机匹配，畸形、null 或外站 Origin 应被拒绝且服务继续运行。修改路由时分别验证两种模式。
- 保留 Host、Origin、请求方法和写操作标识校验。桌面宿主退出时停止服务及行情流。
- 新增前端文件时核对页面加载顺序、服务端静态资源清单、桌面复制清单及 NSIS 文件清单。

### 账号与加密云同步（#16）

- 断网丢失回执或发生版本冲突后，必须先重读云端再上传。关闭账号面板不停止同步，退出账号中止同步。保留恢复失败逐项回滚和模拟盘独立备份提示。

- Google 登录需要配置 Web 客户端。同邮箱不自动合并，绑定与解绑必须经过最近 5 分钟的邮箱认证。桌面端只允许在系统浏览器打开指定验证页，连接码不得进入日志或持久化存储。

- 账号完全可选，游客模式可直接使用全部本地功能；登录后自动加密同步两市自选、布局和模拟账户。两端修改冲突时自动采用云端版本，覆盖前在本机保存快照。
- 短会话仅驻留当前页面内存。用户可自愿勾选保持登录 30 天，使用同源 HTTPS HttpOnly Cookie 或 Windows DPAPI 保存设备授权，主动退出撤销本机授权，重置密码或解绑撤销全部设备授权，不把凭据、密码或同步密钥写入 `localStorage` / 备份 / 日志。设备记住进入方式（`watchdesk.entryMode.v1`）。
- 邮箱验证码按用途限时 5 分钟单次有效（重发间隔 ≥ 60 秒、最多尝试 5 次）；注册和重置密码须 8–128 位，至少包含一个英文字母和一个数字，允许附加符号，登录兼容旧密码，重置密码后所有旧会话立即失效。
- 自动同步 A 股与美股各自的自选与分组、工作台布局、模拟账户 1–3，保留旧分项密文和版本，并发写入失败整批回滚；真实交易日志、行情缓存、AI 密钥与预警规则绝不参与云同步。
- 保留 `#cloudPanel` 内所有核心控件 ID 及 `320 / 390 / 720 / 721px` 中英文零横向溢出约束，兼容 `scripts/cloud-audit.cjs` 与 `tests/cloud.test.js`。
- 禁止在仓库或日志中记录 `WATCHDESK_ACCOUNT_SECRET`、`RESEND_API_KEY`、`WATCHDESK_GAS_SECRET`、`WATCHDESK_SYNC_DATABASE_URL` 等生产凭据。

### 电脑端、浮窗与折叠屏

- 侧栏高度和折叠信息保存在 `watchdesk.widgets.v1` 的 `sideLayout` 中。仅在桌面原位生效，保持两市隔离、旧布局兼容。修改后运行 `node scripts/side-split-audit.cjs`。

- Windows 主窗口沉浸式顶栏由 WatchDesk.cs 与 privacy.js / privacy.css 共同控制。保留旧运行时原生回退，检查普通、最大化、全屏、协议与登录弹窗。

- 侧栏尺寸和停靠方向由 `src/workspace.js:resizeBoards` 应用，保留窗口缩小时的边界约束。
- 布局变更同步检查 `wd5.geometry`、`wd5.workspaces.v1`、`watchdesk.modules` 和 `watchdesk.widgets.v1`，兼容旧字段缺失。
- 保留 DOM ID 唯一性（注意 `tests/dialogs.test.js` 校验 `\bid="..."`，自定义属性避免使用 `*-id` 后缀），新增入口检查事件绑定、快捷键、教程、主题和窄屏布局。
- 看盘矩阵只挂载当前页，共用自选行情与分钟请求。组合按市场仅存本机。运行 node scripts/matrix-audit.cjs 验证。
- 迷你 K 线最多同时打开 12 个。按市场保存控件股票和周期，箭头只切换当前控件，复用 observeDayTrend，关闭时释放观察。运行 node scripts/mini-k-audit.cjs 验收。
- 自选、主图、多图和浮窗共享行情及选中标的，避免重复订阅、重复预警和定时器泄漏。
- 拆出时复用原节点并保留锚点，复位、关闭和转屏后检查节点归属。右侧栏面板支持标题直接拖出与全区域吸附，修改侧栏或浮窗后跑 `scripts/sidebar-drag-audit.cjs`。
- 命名布局通过 `deskWidgets.snapshot` 和 `deskWidgets.apply` 保存与恢复，兼容旧布局、损坏数据和按市场备份。
- 右侧和底部停靠需覆盖仅剩下单面板、底部双面板、移动模拟盘、箭头展开和短屏吸附。窗口缩小时标题栏与按钮须可达，超宽屏自选卡片保留价格列边距。
- Windows 独立窗口仅允许用户主动打开白名单内的 about:blank 子视图。几何信息和置顶设置仅存本机，避免创建重复行情或交易引擎。测试见 docs/ROADMAP.md。
- 独立窗口需检查弹窗被拦截、窗口关闭及刷新计时器清理。键盘看盘避免抢占输入框、公式编辑器和弹窗快捷键。

### 手机端与 PWA

- 跨周期画线只读投影，不修改原始对象、预警链接与回放数据。`node scripts/interaction-soak.cjs 2 --heavy` 运行千股短测。诊断报告不导出持仓、标的清单或个人凭据。

- 运行 `node scripts/mobile-gestures-audit.cjs` 检查两市快滑、长按、缩放、历史平移及恢复请求合并。快滑仅限最新位置，避免抢占画线和回放。

- 以 CSS 视口宽度 720px 为手机端上限，保持 CSS 与 `matchMedia` 一致。验证 720/721px 跨界、折叠屏内屏横置及往返转屏。进入手机布局时将拆出节点放回锚点，返回宽屏时恢复摆放，不覆盖桌面布局。
- 保留 `#mobileNav` 的自选、行情、K 线、模拟盘、更多五个入口及当前页状态。手机端隐藏浮窗管理、拆出按钮、键盘模式、独立窗口和快捷栏图钉，检查全部功能搜索结果。
- 区分单指滑动、双指缩放、双击/重点周期回最新和画线，检查窄价格轴、分钟周期、指标读数、报价栏分行显示及行情抽屉不遮挡图表。保留电脑端鼠标、滚轮与快捷键操作。
- 固定弹窗头尾时背景不透底，正文独立滚动，隐藏常驻细滚动条防遮挡，预留状态栏、底部安全区和软键盘空间。手机端打开弹窗默认焦点落在容器自身（避免 `?`/`×` 高亮与自动唤起键盘），保留桌面端键盘导航焦点。交易日志、模拟盘和矩阵横向滚动时不得首列压字。
- 分别检查 Safari 与 iOS 主屏幕独立模式的状态栏（三套主题顶栏与安全区零色差）、底部留白、旋转及前后台恢复。Service Worker 网络优先，仅缓存允许的同源静态资源，跳过非 GET、跨源、`/api/` 与行情流，不能承诺完整离线运行。
- 网页和 PWA 通过 `/api/version` 检查版本。前台恢复可自动刷新，定时检查仅提示。弹窗、回放或输入期间避免自动刷新，同一版本防止循环重载。WebView2 跳过网页检查，改走 Windows OTA。

### 行情、缓存与本地数据

- 交易所常规日历由 src/market.js 的 tradingDay 提供。目前覆盖两市 2026、2027 年，新增年份需核对交易所公告与提前收盘时间，见 docs/QUOTE-ACCEPTANCE.md。

- 切换标的、市场、周期或复权方式后丢弃过期响应，不得闪现其他股票或演示数据。
- 预加载优先当前标的和自选，限制后台并发，缓存或网络失败不能阻塞首屏操作。
- 区分最新报价、日线收盘、历史分时与缓存快照，显示行情时间、来源、通道健康和延迟状态。
- A 股使用北京时间，美股使用纽约市场时间，按交易时段处理午休、夏令时和提前收盘。
- 自选与行情中心简图展示当日走势，美股闭盘后保留最近交易日，未交易时段留白。
- 报价头保留 20 日趋势。区间收益与日涨跌独立计算，涨跌色遵循市场和用户偏好。
- A 股侧栏保持紧凑固定列，不恢复易挤压分时图的独立日收列。自选股中心列配置另行管理。
- 核查缺柱先排除休市、停牌、真实跳空及复权差异，优先补取同口径真实行情。
- 视觉连线或估算不得伪装为真实 OHLCV，不可混入信号、选股、回测和模拟成交。
- 行情缓存上限只清理普通缓存。条件选股手动保存的数据及近 60 日缓存下载库独立管理，删除需明确操作。
- 本地 CSV 按交易日期严格升序读取，不自动复权，不混入在线基准。
- 旧布局和本机数据须可读取。修改存储结构同步更新校验、迁移、快照、导入导出和恢复测试。
- 工作台备份按市场选取设置及研究资料，交易日志和模拟账户单独选择备份，排除密钥与行情缓存。

### 图表、公式、回测与交易

- 主图价格轴隔离 MACD、固定坐标和非价格柱。副图独立缩放，隐藏输出不参与价格范围。
- 指标读数置于主图下方，光标移动时保持布局稳定。信号时间显示空间不足时提供悬停全文。
- 公式预览、图表、选股和预警共用计算语义与主副图判断，保留源码位置提示，新增语法附真实样本回归。
- 指标源码与选股方案分入口处理，文件头识别不能视为成功提取公式。
- 公式缺少财务、竞价或筹码输入时说明限制，区分无效值与零，避免伪造有效结果。
- `WINNER`、`COST` 使用筹码估算，不能表述为真实持仓。跨周期计算防止引用未来数据。
- 历史回放只读取进度内数据，隔离回放画线，暂停实时提醒，退出后重建基准。
- 默认日线回测收盘判定、下一交易日开盘执行，同根冲突卖出优先，最后一根信号不成交。
- 预警首次检查建立基准，按标的和周期去重。区分未收盘信号与收盘确认。
- 定时扫描依赖运行中的页面及已保存日线，不能承诺程序退出后继续运行。
- 模拟盘仅做本地练习，不连接真实券商下单。默认 A 股整手买入、T+1，美股 T+0。
- 模拟成交自动写入独立模拟日志。不得污染真实日志、账户或持仓统计。
- 保留费用、冻结资金、可卖数量和行情时效校验，明确区分日线收盘价练习与当前报价。

### AI 服务与投研

- 自定义服务仅支持公网 IPv4 HTTPS 443 的 Chat Completions。基础地址与完整地址均需正确处理。
- `src/research.js:chatAddress` 负责补全，`server.js:relayAI` 只允许模型列表和对话请求。
- `POST /api/ai` 要求同源、JSON、操作标识和 Bearer 认证。保留地址检查、解析结果绑定、超时及大小限制。
- 不跟随上游重定向，不向私网转发。预设本地 Ollama 走单独路径，不要求云端密钥。
- 仅在用户授权后发送密钥和必要内容。关闭 AI 窗口、切换服务或刷新时清除密钥。
- 密钥及自定义地址不写入偏好、日志、备份或仓库。测试使用模拟凭据，不索取用户密钥。
- 获取模型与连接测试分开。列表不可用仍可手填，测试不发送行情，提示可能计费。
- AI 投研默认不传持仓，发送前可预览。生成公式需本地校验，替换草稿或应用由用户决定。

### 界面文案与操作入口

- 中文是源语言。新增或修改界面中文时，同时在 `src/i18n-en.js` 补英文。
- 画布、导出文件和系统通知里的文字用 `i18n.t(...)`，用户填写的名称和笔记用 `i18n.own(...)` 标记。
- 提交前运行 `npm test`（或 `node tests/test.js` + `node --test tests/*.test.js`），漏译会列出文件和行号。
- 公式源码、股票代码、用户输入与存储标识保持原样。两种语言都检查窄屏长文本、教程定位、动态弹窗及语言切换后的重绘。
- 全部功能保留 Ctrl+K，工作台保留 Alt+L，外观设置从设置中心或全部功能进入。
- 常用功能入口须可发现，低频设置集中管理。新增入口同步更新搜索词和引导定位。
- 保留经典布局。弹窗优先适配短屏和窄屏，长内容可滚动或分页，不能裁切按钮或隐藏可达内容。
- 引导不可通过点击空白处退出，从帮助中心进入的教程完成后返回帮助中心。

## 版本更新与发布规则

- Windows 不升版本号的修复也要按 docs/OTA.md 连续编号、签名并发布 GitHub 预发布，保留正式版 Latest 和三段 Logo。

- 每次版本更新结束默认自动发布，无需再次确认，用户另有指示时按其要求执行。
- 同步版本号、桌面清单、安装脚本、页面、README 和更新记录，运行相关测试并核对提交范围。
- 仅提交本版改动，保留无关本地修改，排除密钥、个人数据、缓存、安装程序和生成产物。
- 发布提交推送至 GitHub `Zxykper/WatchDesk` 的 `origin/main`，同时推送 `vX.Y.Z` 标签。
- 核对远端分支和标签对应发布提交，禁止强推和覆盖已有标签。
- 从同一提交用 `git archive` 生成 `../WatchDesk-X.Y.Z-source.zip`，即使推送失败也要完成备份。
- 同名不同内容时追加短提交号，保留旧备份。逐项检查 ZIP 可读，交付 GitHub 和本地 ZIP 链接。
- 交付说明测试结果和未完成事项。默认不制作 Windows 安装包，按用户要求选择依赖模式。

## 构建与测试命令

- 在仓库根目录运行。Node.js 版本遵循 `package.json` 的 `^22.13.0 || >=23.4.0`。
- 默认只看关键输出或最后 50 行报错，避免全量刷屏。PowerShell 可用 `2>&1 | Select-Object -Last 50`。
- 管道结束核对 `$LASTEXITCODE`。定位失败用测试名筛选，输出和日志不得包含真实密钥。
- `git status -sb`、`git log -1 --oneline` 核对当前分支、未提交改动与基线。
- `npm start` 启动本机服务，`npm run sync` 启动独立同步服务，Windows 可用 `Start-WatchDesk.cmd`。
- `npm test` 运行基础用例和 Node.js 回归测试（PowerShell 如遇策略拦截可用 `node tests/test.js` 和 `node --test tests/*.test.js`）。
- `node --test tests/cloud.test.js` 验证账号认证、加密同步、邮件通道与冲突保护。
- `node --test tests/workspace.test.js tests/watch-center.test.js` 验证工作台和自选股中心。
- `node --test tests/ai-relay.test.js tests/ai-review.test.js` 验证 AI 转发和投研。
- `node --test tests/desktop.test.js tests/i18n.test.js tests/public-mode.test.js` 验证桌面端、翻译与公网模式。
- 浏览器测试需 Edge 和可解析的 `playwright-core`，使用隔离上下文和模拟行情。
- `node scripts/cloud-audit.cjs`、`node scripts/sidebar-drag-audit.cjs` 验证账号同步与侧栏拖出吸附。
- `node scripts/bottom-dock-audit.cjs`、`node scripts/duo-audit.cjs` 验证底部停靠与折叠屏。
- `node scripts/i18n-audit.cjs`、`node scripts/i18n-tour-audit.cjs`、`node scripts/indicator-settings-audit.cjs` 验证双语界面、教程与指标设置返回路径。
- `npm run audit:ui` 运行全部浏览器验收，检查汇总及失败脚本。
- `node scripts/workspace-audit.cjs`、`node scripts/watch-center-audit.cjs` 验收布局与自选交互。
- `node scripts/cache-audit.cjs`、`node scripts/startup-audit.cjs` 验证缓存、预加载与启动恢复。
- `node scripts/paper-audit.cjs`、`node scripts/monitor-audit.cjs` 验证模拟盘及预警。
- `node scripts/ai-review-audit.cjs`、`node scripts/ai-plan-audit.cjs` 验收投研和选股。
- `node scripts/release-audit.cjs`、`node scripts/stability-audit.cjs` 验收关键流程和稳定性。
- `scripts/benchmark.cjs`、`scripts/formula-benchmark.cjs` 对比同环境性能。
- `npm run desktop` 构建 Windows 桌面程序，不等于生成安装包。
- `powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File desktop/installer.ps1 -Online` 构建在线安装包；换用 `-Lite` 构建不含运行库的轻量安装包，去掉 `-Online` 构建离线安装包，需 NSIS 及对应依赖。
- `git diff --cached --check` 检查暂存内容，`git ls-remote origin refs/heads/main refs/tags/vX.Y.Z` 核对发布。

## 当前进度与下一步

- 最近发布标签 **v1.7.23.2**（正式版 v1.7.23），与 `origin/main` 同步。
- 本次基线核查通过 534 / 534 项 Node.js 测试（含配置 `WD_TEST_PG` 的 PostgreSQL 回环测试）。浏览器验收、真机、WebView2、真实收信、真实 OpenD 授权及中转站计费需分别记录，不能用模拟测试代替。
- 新会话先核对工作树、主线与标签，保留用户本地改动。涉及共享布局或账号中心时同时检查两市、两种语言、三套主题、手机（含 320/390px）与电脑端。
- 排查布局优先阅读 `src/dashboard.js`、`src/workspace.js`（`resizeBoards`）、`src/widgets.js`（锚点恢复、停靠与手机导航）及 `src/cloud.js`（账号中心与同步）。
- 跨屏断开恢复及 Windows OTA 多会话/断电验收仍待评估。路线图与源码进度不一致时先核查实际实现和测试。

### v1.6.18 验收补充

- Windows 完全退出后（包括托盘），按住 Shift 启动，或运行 `WatchDesk.exe --safe-mode`。本次启动使用系统标题栏，弹窗询问是否连接 GitHub 检查更新。选择否可继续阅读协议，稍后也可点击协议页的「检查更新」。下次正常启动恢复原有模式。
- 桌面构建后运行 `node scripts/webview-scale.cjs`，双端内存采样运行 `node scripts/interaction-soak.cjs 30`。测试边界见 docs/ROADMAP.md。
