<div align="center">

<img src="assets/icon.png" alt="洛克助手图标" width="116" />

# 洛克助手

**《洛克王国：世界》玩家的随身助手**

[![Expo SDK](https://img.shields.io/badge/Expo-SDK%2057-000020?logo=expo&logoColor=white)](https://expo.dev)
[![React Native](https://img.shields.io/badge/React%20Native-0.86-61DAFB?logo=react&logoColor=black)](https://reactnative.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Platform](https://img.shields.io/badge/platform-Android%20%7C%20iOS-3DDC84?logo=android&logoColor=white)](#)
[![Release](https://img.shields.io/github/v/release/Dream-Tian/luoke-helper?label=release)](https://github.com/Dream-Tian/luoke-helper/releases)
[![License](https://img.shields.io/badge/license-MIT-2EA44F)](LICENSE)

[功能特性](#功能特性) · [界面预览](#界面预览) · [快速开始](#快速开始) · [数据与隐私](#数据与隐私) · [项目结构](#项目结构) · [免责声明](#免责声明)

</div>

**洛克助手**是一个用 Expo / React Native 编写的《洛克王国：世界》辅助应用，支持 Android 和 iOS（原生增强功能仅 Android，见[平台支持](#平台支持)）。

从查蛋鉴定、异色蛋收集、炫彩统计，到远行商人提醒、家园信息与玩家名片，常用的查询和收藏都收进了一个 App。配合 Android 上的 PCAPdroid 抓包导入，还可以离线查看自己的账号档案、家园精灵和收集明细。

> **非官方项目**：本项目由玩家开发，与《洛克王国：世界》官方无关。游戏及相关素材、数据的版权归其权利方所有。

## 界面预览

<p align="center">
  <img src="docs/screenshots/home.jpg" width="360" alt="洛克助手首页：远行商人、精灵工具与收藏查询" />
</p>

## 功能特性

### 远行商人

- 首页直接显示本轮上架商品、数据更新时间与距下一轮的倒计时。每天 **08:00 / 12:00 / 16:00 / 20:00**（北京时间）刷新，00:00–08:00 休息。
- 本轮商品来自第三方「远行日历」（lkmerchant.online）的公开接口，无需 API Key。
- **稀有商品提醒**（仅 Android）：本轮有棱镜球、国王球、祝福项坠或炫彩蛋时发送本地通知，提醒时长可选 3 / 5 / 10 / 30 分钟；Android 16 及以上以系统「实时更新」、ColorOS 流体云胶囊的形式呈现，到点由系统闹钟唤醒检查，WorkManager 兜底。
- **商人记录**：自动收录每一轮商品，按本周 / 本月 / 总共查看稀有商品的售卖区间，支持按日期筛选、补齐往期记录。

### 查蛋鉴定

- 输入蛋的**身高（m）和体重（kg）**，按 `wiki/pet-eggs` 图鉴筛选可能孵化出的精灵和形态；蛋池可选「不限 / 同乘精灵 / 普通蛋 / 可出炫彩」。
- 展示模型匹配度（不是孵化概率）、同乘与体型提示；按身高 / 体重的四舍五入边界匹配，支持卡片 / 列表视图和隐藏尺寸范围。
- 每次查询自动保存到本机，最多保留 50 条，可离线回看。

### 可繁殖查询

- 输入精灵名，根据**蛋组**找出共享蛋组的精灵与形态。
- 支持「筛选出有异色的」和「筛选没有对应异色蛋的精灵」（读取本机异色蛋收集记录）。性别、无性别和特殊繁殖规则以游戏内为准。

### 蛋体型

- 按精灵蛋图鉴列出每份蛋配置的身高 / 体重范围、蛋池标签，以及前 2% 的「大块头」与后 2% 的「小不点」参考区间。
- 支持按名称、形态、图鉴编号或蛋池搜索；身高和体重需同时落入区间。

### 异色蛋收集

- **97 种异色蛋**的收集图鉴：特殊 3 种 + S1–S5 共 94 种，按赛季分组，支持全部 / 未收集 / 已收集筛选和跨赛季搜索。
- 点蛋图记录收集 +1，支持「减去 1 枚」纠错；每个赛季独立计数。
- **收集时间线**记录每次增删（最多 300 条）。也可以从 PCAPdroid 的 `.pcap` 或 JSON 快照「按差异更新」/「覆盖为快照」。

### 炫彩统计

- 按导入或手动登记的炫彩收藏，统计**常规配色 39 种 × 4 种粒子**、5 款赛季炫彩（S1 暗夜拾光 / S2 狂欢怪谈 / S3 铅字幻梦 / S4 月涌狂想 / S5 圣龙宝藏）与常驻隐藏「黑白」。
- 「色系统计」按色系分组浏览，可叠加精灵头像、导出 1080px 宽长图。
- 支持粘贴或选择 `rocom-glass-snapshot` JSON / pcap 文件，把本机炫彩记录覆盖为当前账号的快照。

### 家园信息

- 读取本地档案里的家园快照：家园名称、已放置精灵的等级、性格、蛋组、身高 / 体重 / 声音百分比、奖牌提示与蛋状态。
- 默认使用本机档案；也可以按当前 UID 手动在线查询。图鉴资料暂不可用时，先用已有数据展示并标为未知。

### 玩家名片与排行榜

- 按 UID 查询玩家名片：昵称、等级、异色 / 炫彩收集、图鉴进度。
- 全服**异色 / 炫彩排行榜**，绑定 UID 后标出自己的排名。

### 公告活动

- 官方公告与限时活动，按进行中 / 未开始 / 已结束排序，显示北京时间起止时间、倒计时与奖励明细。

### 兑换码

- 只展示未过期的兑换码，支持搜索、一键复制，并按名称从图鉴补齐奖励图标。

### 账号管理与抓包更新

- 「我的」页支持**多账号**：点 UID 旁的「切换」添加、切换或删除本地档案；每个 UID 的档案、异色蛋、时间线、炫彩收藏与家园数据分别保存。
- **Android 自动抓包导入**：授权 PCAPdroid 的文件夹后，会自动发现当前账号的新 `.pcap` 文件，预览确认后更新档案 / 异色蛋 / 炫彩收藏 / 家园；解析全部在本机完成，不上传文件。
- 快照与抓包都会校验 UID，混入其他账号登录记录的文件会被拒绝；iOS 和 Expo Go 使用手动选取文件。
- 「数据导入导出」可以把异色蛋和炫彩记录备份、迁移到其他设备（备份带 UID，导入时校验）。

更细的规则、数据文件与解析实现见 [docs/features.md](docs/features.md)。

## 平台支持

Android 和 iOS 共用同一套页面与查询逻辑，主要功能两个平台都可以使用。平台差异如下：

| 能力 | Android | iOS |
| --- | :---: | :---: |
| 查蛋鉴定、蛋体型、可繁殖查询、异色蛋收集、炫彩统计、家园信息、玩家名片、排行榜、公告活动、兑换码、多账号 | ✅ | ✅ |
| 手动选择 `.pcap` / JSON 快照导入 | ✅ | ✅ |
| 授权 PCAPdroid 文件夹后自动发现新抓包 | ✅ | —（手动选文件） |
| 远行商人稀有商品提醒 | ✅ | — |
| 远行商人桌面小组件 | ✅ | — |

iOS 原生工程由 Expo prebuild 生成（`ios/` 不入库），需要 macOS + Xcode 或 EAS + Apple 开发者签名自行构建；仓库暂未提供 iOS 构建产物。

## 快速开始

### 环境要求

- Node.js 20.19.4+（React Native 0.86 的要求）
- Android：JDK 17 与 Android SDK（`ANDROID_HOME`）
- iOS：macOS 与 Xcode

### 本地运行

```sh
git clone https://github.com/Dream-Tian/luoke-helper.git
cd luoke-helper
npm install

# 配置自己的 RoCom API Key（该文件已在 .gitignore 中，不会提交）
echo '{ "apiKey": "你的 RoCom API Key" }' > src/private-config.json

npx expo start
```

Expo Go 可以预览大部分界面；涉及 Android 原生模块的功能（抓包文件夹自动检测、远行商人原生提醒）需要使用开发构建：

```sh
npm run android   # npx expo run:android
npm run ios       # npx expo run:ios
```

`android/` 与 `ios/` 是 Expo prebuild 在本地生成的原生工程（已在 `.gitignore` 中），请通过 `app.json` 和配置插件调整原生行为，不要手动修改。

### 检查与测试

```sh
npm test            # Node.js 逻辑测试（tests/*.cjs）
npm run typecheck   # tsc --noEmit
npm run lint        # expo lint
```

### 打包

```sh
# 云端构建（需要 Expo 账号与签名配置）
npx eas-cli@latest build --platform android --profile preview
npx eas-cli@latest build --platform ios --profile preview

# 或者在本地构建 release APK
cd android && ./gradlew assembleRelease
# 输出：android/app/build/outputs/apk/release/app-release.apk
```

Android `preview` 产物为可侧载 APK；iOS 安装包需要 Apple 开发者签名配置。

> 自用安装包会把 API Key 内置进应用。请不要把自己构建的 APK 分享给他人。

## 技术栈

- **Expo SDK 57** / React Native 0.86 / React 19 / TypeScript 6
- **Expo Router**：页面路由全部位于 `src/app/`
- expo-image、expo-secure-store、expo-file-system、expo-background-task、expo-task-manager、expo-media-library、expo-sharing、react-native-view-shot、react-native-svg
- 本地 Expo 原生模块（Android）：`modules/capture-folder`（抓包文件夹访问）、`modules/merchant-alert`（远行商人提醒 / 实时更新通知）
- 测试：Node.js 自带的 `node:test` 风格脚本（`tests/*.cjs`）

## 项目结构

```text
src/
├── app/            Expo Router 页面（首页、我的、查蛋、收藏、设置等）
├── components/     界面与交互组件
├── context/        全局数据（商人、账号、提醒等）
├── hooks/          自定义 Hooks
├── data/           图鉴与快照（异色蛋、炫彩色卡、精灵目录等）
└── *.ts            解析、存储与业务逻辑
modules/
├── capture-folder/ Android 抓包文件夹访问（原生模块）
└── merchant-alert/ Android 远行商人提醒（原生模块）
tests/              Node.js 逻辑测试（npm test）
assets/             图标、色卡、异色蛋图片等资源
docs/               文档与截图
```

## 数据与隐私

- **本地优先**：账号档案、异色蛋收集、炫彩收藏、收集时间线、查蛋历史、远行商人记录等保存在手机本机的应用文档目录 / SecureStore 中；卸载应用或清除应用数据会一并删除。可用「数据导入导出」在本机备份迁移。
- **抓包只在本地解析**：`.pcap` 文件不会上传。Android 的文件夹授权只会读取你指定的 PCAPdroid 目录。
- **抓包文件属于敏感数据**：pcap 里可能包含登录凭据、会话密钥和 UID，请不要上传、分享或提交到 Issue；完成导入后建议及时删除。
- **会访问的接口**：RoCom 社区接口（`wegame.shallow.ink`，按功能需要）、《远行日历》（`lkmerchant.online`，远行商人）、兑换码接口（`lkwg.tian14.cloud`）、游戏官方图片 CDN（`game.gtimg.cn`）。
- **API Key**：`src/private-config.json` 不入库，设备上的 Key 保存在 SecureStore。请使用自己申请的 API Key，并仅查询你本人或已获授权的数据。

## 数据来源

- [RoCom 社区接口](https://wegame.shallow.ink/swagger/index.html)：图鉴、玩家名片、排行榜、公告活动等。
- [远行日历](https://lkmerchant.online)：远行商人本轮与往期商品。
- 兑换码接口：`lkwg.tian14.cloud`。
- 游戏官方图片 CDN：`game.gtimg.cn`。
- 抓包工具：[PCAPdroid](https://github.com/emanuele-f/PCAPdroid)。

以上数据由第三方提供，接口可能变动，本项目不对数据准确性负责。感谢数据与工具的作者。

## 版本号约定

`package.json`、`app.json`（`expo.version` / `android.versionCode`）与本地生成的 `android/app/build.gradle` 中的版本号保持同步。`npm run version:bump` 升一个小版本（patch 归零），`npm run version:major` 升一个大版本；`versionCode = major * 10000 + minor * 100 + patch`，保证安装包可以覆盖升级。

更新记录见 [Releases](https://github.com/Dream-Tian/luoke-helper/releases) 与 [src/data/changelog.ts](src/data/changelog.ts)。

## 贡献

欢迎通过 Issue 反馈问题或提交 PR。提交前请先运行上面的检查与测试命令。

## 免责声明

- 本项目为个人开发的**非官方**工具，与腾讯及《洛克王国：世界》的开发、运营方没有任何关联，也未获得官方授权或认可。
- 本项目仅用于**个人学习、研究与技术交流**。请勿用于外挂、作弊、绕过安全限制、批量查询他人信息、商业牟利，或任何违反法律法规与游戏用户协议的行为。
- 抓包功能只应作用于**你本人拥有或已获明确授权的设备与账号**。PCAP 文件可能包含登录凭据、会话密钥、UID 等敏感信息，请勿上传或分享给他人；完成导入后建议及时删除。
- 《洛克王国：世界》的游戏名称、图片、图标、文字与数据等版权归其权利方所有，本项目不主张对上述素材的权利。如权利人认为内容不当，请联系删除。
- 本项目按「现状」提供，不附带任何明示或暗示的担保。第三方接口的准确性、完整性与可用性不作保证；因使用或误用本工具造成的账号处罚、数据丢失或其他后果，由使用者自行承担。
- 下载、安装或使用本项目即表示你已阅读并同意以上说明；如不同意，请停止使用。

## License

[MIT](LICENSE) © Dream-Tian

代码以 MIT 许可发布；游戏官方素材不在该许可范围内。上述免责声明是对使用场景的说明与倡议，不改变 LICENSE 的许可条款。
