# 异色蛋图片来源

2026-10-11 从 RoCom `wiki/egg-items` 全部 11 页（1051 条蛋物品）获取，按描述中的“异色”及明确的 `egg_conf_id` 筛选，联结 `wiki/pets?has_shiny=true` 的图鉴名称、形态及 `season_id`。共 76 种有真实蛋图片的精灵/形态；S1 20 种、S2 18 种、S3 19 种、S4 19 种。火红尾的上游赛季归属为 0，按用户确认归入 S1，标记 `seasonSource: user-confirmed`；旧版待确认分组中的火红尾数量在首次读取时迁移到 S1。其余赛季采用图鉴标注，不根据物品编号或排列顺序推测。小帕尔虽为图鉴任务奖励，但图鉴标注为 S1，沿用该归属。

同种精灵由普通异色、首领奖励、通行证或保证天分等不同配置产生的蛋，下载验证图像一致后合并计数。地鼠和刺轮砣的不同形态分别保留；海盔虫的磨损形态没有独立异色蛋物品，未编造独立蛋。随机异色精灵蛋不属于具体精灵图鉴项；没有图标且未标明赛季的云梦豚配置没有加入。

`src/data/shiny-eggs.json` 记录原始物品编号、关联蛋配置和实际下载的图片 URL。彩色图为 256 × 256 的上游 PNG 原图，重新进行无损压缩；`-gray.png` 是同图转灰度后保留透明通道的版本。图片随安装包分发，页面不依赖在线图片服务。

- [蛋物品接口](https://wegame.shallow.ink/api/v1/games/rocom/wiki/egg-items)
- [精灵图鉴接口](https://wegame.shallow.ink/api/v1/games/rocom/wiki/pets)
- [接口文档](https://wegame.shallow.ink/swagger/index.html)
