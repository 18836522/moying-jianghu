# AI 档案 · 《墨影江湖》

> 给任何 AI 编程工具（Freebuff、Cursor、Codex、Claude Code 等）看的项目记忆。
> 改代码、改模型、发版前先读本文件；每次改动后按第 7 节写一条记录到 `AI_CHANGELOG.md`。

最后更新：2026-12-26 · 当前线上版本：versionName `1.3.0` / versionCode `8`

## 1. 项目是什么

中文 3D 武侠动作网页游戏，纯前端（Three.js `0.188` + Vite `8`），无后端、无数据库。
手机浏览器可玩，另有 Android APK（WebView 套壳 + 应用内更新）。

- 正式站（国内可访问，APK 下载与更新检查都走它）：https://tk24vf.gicp.fun
- 备用站（Freebuff Sites）：https://site-li8by1.freebuff.site
- 仓库：`origin = https://github.com/18836522/moying-jianghu.git`（公开）
- 线上已发布 1.3.0；本地改动是否已提交以 `git log` 为准

## 2. 常用命令

```bash
npm install                    # 只有 three、vite
npm run dev                    # 开发预览（默认 3000/5173 端口）
npm run build                  # 生成 dist/
cd tools && npm ci && cd ..    # 首次用模型工具时执行
bash tools/build.sh            # 源模型 → public/models/hero.glb（约 3 秒）
bash android/build.sh          # 构建网页 + 打 APK + 签名 → public/moying-jianghu.apk → 重建 dist/
```

## 3. 目录与关键文件

```
index.html                 页面结构、HUD、触屏按钮、加载页；APK 下载链接带 ?v=
src/main.js                入口：渲染循环、键鼠/触屏输入、镜头、锁定切换
src/game.js                玩家、战斗、连段、锁定索敌、波次与结算
src/enemies.js             山贼/Boss 的 AI 与状态机
src/character.js           程序化主角（兜底）+ 动作系统 + 写实模型加载
src/world.js               场景、地形、建筑、灯光
src/effects.js             剑光、粒子、伤害数字、残影（cloneSkinned）
src/audio.js               WebAudio 音效（无素材文件）
src/ui.js / src/style.css  HUD、菜单、样式
public/models/hero.glb     正式主角模型（动漫角色，约 2.1 MB，15,259 面，VRM 125 骨骼，无动画）
public/version.json        版本号、APK 地址、更新说明（APK 更新检查读它）
public/moying-jianghu.apk  已签名 APK（约 7 MB，含新主角模型）
models/hero_anime_B.glb    VRoid 动漫角色源模型（9.2 MB，带 Idle/Walk/Wave 与表情；游戏不使用）
models/hero_jianxia_static.glb   旧写实主角源模型（22 MB，仅留档）
models/_work/              模型/发版中间产物和验证截图（可删）
tools/                     模型处理脚本：prep_anime_hero / decimate / rig / darken_cape / inspect
android/                   Android 壳：AndroidManifest.xml、build.sh、src/、res/、keystore.jks
.env                       本地签名密码（已 gitignore）；格式见 .env.example
deploy/worker.js + freebuff-site.json   备用站 Worker 与部署清单
.hsk/resources.json        花生壳文件托管资源 id（已 gitignore）
handoff/                   交接包内容（含密钥，已 gitignore）
```

## 4. 主角模型链路（当前：VRM 动漫角色）

- 当前主角是 VRoid 样本 AvatarSample_B（紫发、角、白外套、短裙）。源模型 `models/hero_anime_B.glb`：T-pose、无表情形态键保留、VRM 骨架 `J_Bip_*`（125 关节），原带 Idle/Walk/Wave 动画。
- 生成正式模型：`cd tools && node prep_anime_hero.mjs ../models/hero_anime_B.glb ../public/models/hero.glb`。该脚本删掉动画轨道与 56 个表情形态键、贴图转 1024 WebP、清理孤立资源；约 2.1 MB。
- 游戏动作全部仍是代码驱动（`animateRig` 对 9 个虚拟关节写绝对角度），GLB 内**无动画**。
- 适配方式：`src/character.js` 的 `applyAnimeHeroModel()` 把模型绕 Y 翻 180°（源模型面向 -Z）、放大 `VRM_SCALE=1.35`，保留虚拟关节；`syncAnimeHero()` 在每个动画帧把虚拟关节旋转换成 VRM 骨骼世界旋转，再写本地四元数。映射：hips→`J_Bip_C_Hips`、upper→`J_Bip_C_Spine`、head→`J_Bip_C_Head`、armR/elbowR→`J_Bip_L_*Arm`、armL/elbowL→`J_Bip_R_*Arm`、legR→`J_Bip_L_UpperLeg`、legL→`J_Bip_R_UpperLeg`（游戏的 armR/legR 在角色 +X 侧）。T-pose 手臂通过 `ARM_DOWN_R/L` 转到下垂。
- 发光长剑挂在握剑手骨 `J_Bip_L_Hand`，局部位置 `(-0.035,0,0.005)`、绕 Z 转 -90°（手骨在模型空间沿 -X 伸出）。残影用 `SkeletonUtils.clone`。模型材质是 unlit（MeshBasicMaterial），`flashMats` 为空，受击闪光不生效。
- 兼容旧 9 关节模型：`applyRealHeroModel()` 仍保留；`tools/build.sh` 的减面/绑骨/压暗流程针对旧 Meshy 源模型，仅留档。
- 已知工具坑：`gltf-transform v4.5.1` 要显式传 `simplifier: MeshoptSimplifier`，`meshoptimizer` 锁 `0.25.0`；旧源模型 POSITION 是量化整数（节点 scale `0.00011593`）；UV 需应用 `KHR_texture_transform`。在项目根执行 `node -e` 引用 `sharp` 会报找不到模块，要先 `cd tools`。

## 5. 发版流程（顺序不能乱）

1. 升版本：`public/version.json`（`versionCode` +1、`versionName`、`releasedAt`、`notes`）→ `android/AndroidManifest.xml` 同步 → `index.html` 里 APK 链接的 `?v=` 同步。
2. `bash android/build.sh`（JDK 17 + Android SDK 35 + build-tools 35.0.0，默认在 `/tmp/androidbuild`，会话不保留，需重装；脚本用 `ANDROID_SDK_ROOT`、`JAVA_HOME`）。
3. 打 zip：`rm -f moying-site.zip && (cd dist && zip -qr ../moying-site.zip .)`
4. 上传正式站：`npx -y @aweray/hsk-cli file-hosting update ./moying-site.zip --resource-id 1797936141510183078 --yes --format json`（CLI 经常无输出并超时，必须用 curl 校验）。
5. 部署备用站：Freebuff Sites，siteId `ab30ea95-af5f-4607-98be-dfc83e691ebc`，production，manifest `freebuff-site.json`，每次用新 `requestId`。
6. 校验两站：`version.json` 的 versionCode/versionName、首页引用的 `assets/index-*.js` 哈希名、`models/hero.glb` 大小与 sha256 前 16 位、APK 大小与 sha256、`apksigner verify`。

## 6. 敏感文件与红线

| 文件 | 作用 | 泄露风险 | 丢失后果 |
| --- | --- | --- | --- |
| `android/keystore.jks`（alias `moying`） | APK 签名私钥 | 别人可签冒充更新包 | **无法覆盖安装更新**，老用户只能卸载重装 |
| `.env` 里的 `MOYING_KS_PASS`（以及 `MOYING_KS_ALIAS`） | 打开 keystore；`android/build.sh` 从环境变量或 `.env` 读取，缺失即报错退出 | 与 keystore 一起泄露更严重 | 同上；新环境复制 `.env.example` 为 `.env` 填回即可 |
| `.hsk/resources.json`（resourceId、校验码） | 花生壳上传目标 | 别人可替换正式站内容 | 无法更新正式站，要重新建托管 |
| `handoff/`、`moying-handoff.zip` | 含密钥的交接包 | 不能公开 | 无影响，仅备份 |
| Freebuff 部署密钥 / 账号 | 部署备用站 | 别人可改备用站 | 备用站停更（不影响正式站） |

红线：
- **keystore 必须沿用**，不要重新生成，不要改 alias。它和密码要离线备份（私密网盘/密码管理器），但不进公开仓库、不发群。
- 密码只放 `.env`（或环境变量），不要再写进 `android/build.sh` 等会被提交的脚本。`.env.example` 只放占位符。
- 不要把 keystore、密码、`.hsk/`、`handoff/` 放进 `dist/`、`public/`、APK 包或任何未忽略的新文件；`.gitignore` 已覆盖这些路径。
- 不主动 `git commit` / `git push` / 部署，除非用户明确要求。
- 校验以线上实际文件为准，不以 CLI 返回为准。

## 7. 改动记录规则（给后续 AI）

每次改完项目，在 `AI_CHANGELOG.md` **顶部追加**一条：

```md
## YYYY-MM-DD · 标题（版本 x.y.z / code N）
- 改了什么：文件 + 要点
- 为什么：需求或问题
- 验证：跑了什么、看到什么、没验证什么
- 是否已发版：网页 / APK / 未发版
```

要求：只写实际看到的结果；没验证的要写明；敏感值不写进记录。

## 8. 已知限制 / 待办

- 未验证：安卓真机安装与覆盖更新流程、真机触屏布局与帧率、中国大陆真实网络。
- 云主机软件渲染约 1 fps，不代表手机表现。
- 模型肩部/腋下/披风连接处是分段平滑蒙皮，极端动作可能拉伸；无手指骨、无披风物理。
- 中文字体是 740 字子集，新增文案缺字会回退系统字体。
- 新动漫主角没有表情/口型动画、无手指动作、头发与裙摆是蒙皮随动；持剑手型为 T-pose 默认手型。
