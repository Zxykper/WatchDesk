# 观澜 WatchDesk

面向 A 股与美股的本地看盘工作台。支持多周期 K 线、通达信公式、条件选股、行情预警、模拟交易与复盘。

[使用指南](docs/GUIDE.md) · [更新记录](docs/CHANGELOG.md) · [示例文件](examples/)

## 快速启动

安装 Node.js 22.13 或更新的 LTS 版本。Windows 用户可以双击 **Start-WatchDesk.cmd**，也可以在项目根目录运行 `npm start`。

打开终端显示的地址，默认是 http://127.0.0.1:8765/ 。首次进入选择市场，按 **Ctrl + K** 查找功能，按 **?** 打开快捷键教程。

行情可能延迟。模拟盘独立记录成交，不向券商发送订单。首次创建的模拟账户默认提供 50 万元人民币或 10 万美元。

## 项目结构

| 目录 | 内容 |
| --- | --- |
| [src](src/) | 行情接口、图表、指标、选股和模拟盘源码 |
| [desktop](desktop/) | Windows 桌面端与安装程序构建脚本 |
| [docs](docs/) | 使用指南和版本记录 |
| [examples](examples/) | 日线 CSV 和通达信公式示例 |
| [tests](tests/) | 自动化测试 |
| [scripts](scripts/) | 浏览器检查和性能测试 |

## 开发验证

在项目根目录运行 `npm test`。浏览器检查另需 Edge 和 playwright-core，安装后运行 `node scripts/workspace-audit.cjs`。

本地行情缓存存放在 `private/`，浏览器设置按站点保存。升级时请保留本地数据。
