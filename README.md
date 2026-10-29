# 波波智囊

宁波银行财富营销助手（总行下发 / 分支行使用）静态站点。

## 线上入口

GitHub Pages：<页面地址见仓库 About 或 Settings → Pages>

## 目录

| 文件 | 说明 |
|---|---|
| `index.html` | 全站单页应用，含「产品库 / 本周主推 / 权益活动 / 收益试算 / 智能咨询 / 沟通记录」六个模块 |
| `products.json` | 理财产品库（字段以总行素材原文为准，不编造） |
| `benefits.json` | 权益政策与活动 |
| `weekly.json` | 本周主推 |
| `version.json` | 数据版本号，用于分支行判断是否需要刷新 |

## 更新方式

由配套 WorkBuddy 技能 `bobo-zhinang-update` 驱动：改 JSON → 本地回归测试 → 推送本仓库 → Pages 自动重发。
详见技能内的 SKILL.md。
