# XuanLuo WF Tools

Warframe 桌面辅助工具，基于 Electron 构建。

## 功能

- Warframe 状态：活动、警报、突击、执刑官突击、双衍王境、电波、入侵、虚空裂缝、集团赏金、钢铁之路、仲裁、虚空商人、Vault 宝库、日历
- 仲裁：排期推算、评级与筛选
- 集团赏金：按集团分卡片展示，支持等级排序与汉化
- Warframe Market：物品库、订单查询与发布、我的订单、最近订单、裂罅市场、在线状态
- 裂罅市场：词条/极性/价格/卖家状态/交易类型筛选，词条数值相对平均值标注，紫卡订单上传
- 工具箱：裂罅数值列表
- 支持深色/浅色/跟随系统主题，配置持久化
- 自动更新：从 GitHub Releases 检查并安装新版本

## 运行

```bash
npm install
npm start
```

## 打包与发布

```bash
npm run dist
```

推送 `v*` 标签后，GitHub Actions 会自动构建并发布安装包。

## 许可证

本项目采用 AGPL-3.0-only 或 GPL-3.0-only 双许可证，详见 [LICENSE](LICENSE)。
