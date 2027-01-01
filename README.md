# 观澜 WatchDesk

**v1.7.12**　美股和虚拟货币新增自选复盘、雷达与基准对比，完善虚拟货币行情质量、日志和仓位计算。详见 [更新记录](docs/CHANGELOG.md)。

**启动安全模式**　Windows 完全退出后（包括托盘），按住 Shift 启动，或运行 `WatchDesk.exe --safe-mode`。本次启动使用系统标题栏，弹窗询问是否连接 GitHub 检查更新。选择否可继续阅读协议，稍后也可点击协议页的「检查更新」。下次正常启动恢复原有模式。

[用户协议](docs/TERMS.md) · [隐私政策](docs/PRIVACY.md) · [免责声明](docs/DISCLAIMER.md)

[User Agreement](docs/TERMS.en.md) · [Privacy Policy](docs/PRIVACY.en.md) · [Disclaimer](docs/DISCLAIMER.en.md)

![版本 1.7.12](https://img.shields.io/badge/version-1.7.12-007C73) ![Node.js 22.13+](https://img.shields.io/badge/Node.js-22.13%2B-317346) ![A 股、美股与虚拟货币](https://img.shields.io/badge/markets-CN%20%2F%20US%20%2F%20Crypto-365B90)

在同一个工作台查看 A 股和美股，叠加通达信指标，筛选股票，再用模拟盘记录和复盘交易。电脑端可从自选栏打开迷你 K 线，悬浮查看或拖到右侧、底部停靠。

Windows 版支持沉浸式顶栏，可拖动左上角标志移动窗口，双击最大化或还原。轻量安装包需要电脑已安装 .NET Framework 4.8 和 WebView2 运行时。

**[下载最新源码 ZIP](https://github.com/Zxykper/WatchDesk/archive/refs/heads/main.zip)**　·　[使用指南](docs/GUIDE.md)　·　[更新记录](docs/CHANGELOG.md)　·　[开发待办](docs/ROADMAP.md)　·　[反馈问题](https://github.com/Zxykper/WatchDesk/issues)

Windows x64 用户可前往 [GitHub Releases](https://github.com/Zxykper/WatchDesk/releases/latest) 下载名称以 `-win-x64.zip` 结尾的桌面包，完整解压后运行 `WatchDesk.exe`。在「设置中心 → 更新设置」管理更新。v1.5.43–v1.6.26 仍从「关于观澜」升级，更早版本需手动升级。[升级和回滚说明](docs/OTA.md)

![WatchDesk A 股工作台，显示日线、均线、成交量和自选列表](docs/workspace.png)

_截图使用模拟数据，仅用于展示界面。_

配置 Google Web 客户端后可使用 Google 登录，同邮箱账号须手动绑定。首次进入可直接选择游客模式。点击顶栏人像打开账号中心，登录后自动加密同步两市自选、布局和模拟账户。两端修改冲突时自动采用云端版本，覆盖前在本机保存快照。

可选的[账号与云同步](docs/SYNC.md)可使用独立服务或在公网工作台接入 PostgreSQL。默认不连接云端，普通用户无需注册。部署者需自行配置 HTTPS、持久化存储、账号服务密钥和 Google Apps Script 或 Resend 发信服务。

## 行情中心

从顶栏或 Ctrl+K 打开「行情中心」。A 股支持行业板块、成分股、资金流向、按日期查询龙虎榜和沪深北涨跌分布。美股支持宽基和行业 ETF、自选排行、相对 SPY 的区间表现及行业涨跌分布。点击股票或 ETF 会打开 K 线，未加入自选的标的会同时加入自选。

A 股首次进入可选择预下载最近 60 个交易日的日线。手机和电脑均可从「设置中心 → 缓存设置 → 下载管理」按板块下载、查看进度和续传。

公开行情可能延迟或缺失。统计口径、数据上限及本地服务检查见 [1.0 版本说明](docs/market-overview.md)。

## 从看盘到复盘

| 任务 | 在哪里操作 |
| --- | --- |
| 看行情 | 顶部切换市场，按 **S** 搜索股票，用 **↑ ↓** 浏览当前自选组 |
| 分析走势 | 在图表上方切换周期，打开指标中心或公式编辑器，试用[示例公式](examples/example.txt) |
| 选股与预警 | 打开选股设置组合条件，在预警中心批量跟踪价格和指标信号 |
| 练习交易 | 在模拟盘提交委托，为持仓设置止盈止损，在模拟账户中心查看回撤和盈亏贡献 |
| AI 投研助手 | 个股详情或 **Ctrl + K** 搜索「AI 投研助手」，可对比自选股、追问、收藏报告 |
| 定制布局 | 底部栏一键进入工作台（**Alt + L**）、浮窗与键盘模式；支持 7 大模块拆出悬浮、贴边自动吸附停靠右侧或底部、拖拽标签页脱出与命名布局保存 |

<details>
<summary>查看全部功能入口与快捷键</summary>

自定义 OpenAI 兼容服务支持公网 IPv4 HTTPS（443），可填写域名、以 /v1 结尾的基础地址或完整 /chat/completions 地址。获取模型时请求同路径下的 /models，若不支持请手填模型。测试连接会发出一次可能计费的简短请求。密钥经本机服务临时转发至确认的服务商，请仅使用可信服务。

AI 投研助手先在本机计算指标。选择模型和对比股票，展开数据预览后再决定是否生成。调用云端模型时，浏览器会将密钥用于所选服务的身份验证，关闭窗口即清除。成本均价需要单独勾选，追问默认附带上一份报告摘要，可主动移除。本地报告仅在确认收藏后保存，每个市场最多 20 份，含问题和已选成本信息。

按 **Ctrl + K** 搜索功能。选择图钉将常用工具固定在工作台，选择「定位入口」查看原按钮的位置。按 **?** 打开快捷键练习。

![全部功能面板，按类别浏览工具并固定快捷入口](docs/features.png)

</details>

## 快速启动

下载源码 ZIP 并解压，进入包含 package.json 的目录。安装 Node.js 22.13 或更新的 LTS 版本。Windows 用户可以双击 **Start-WatchDesk.cmd**，也可以在项目根目录运行 `npm start`。

打开终端显示的地址，默认是 http://127.0.0.1:8765/ 。首次进入选择市场，按 **Ctrl + K** 查找功能，按 **?** 打开快捷键教程。

行情可能延迟。模拟盘独立记录成交，不向券商发送订单。首次创建的模拟账户默认提供 50 万元人民币或 10 万美元。

## 项目结构

| 目录 | 内容 |
| --- | --- |
| [src](src/) | 行情接口、图表、指标、选股和模拟盘源码 |
| [desktop](desktop/) | Windows 桌面端与安装程序构建脚本 |
| [docs](docs/) | 使用指南和版本记录 |
| [examples](examples/) | 日线 CSV 和公式示例 |
| [tests](tests/) | 自动化测试 |
| [scripts](scripts/) | 浏览器检查和性能测试 |

## 开发验证

在项目根目录运行 `npm test`。浏览器检查另需 Edge 和 playwright-core，安装后运行 `node scripts/workspace-audit.cjs`。

本地行情缓存存放在 `private/`，浏览器设置按站点保存。升级时请保留本地数据。
