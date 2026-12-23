# AI 档案 · 《墨影江湖》

> 给任何 AI 编程工具（Freebuff、Cursor、Codex、Claude Code 等）看的项目记忆。
> 改代码、改模型、发版前先读本文件；每次改动后按第 7 节写一条记录到 `AI_CHANGELOG.md`。

最后更新：2026-12-23 · 当前线上版本：versionName `1.2.3` / versionCode `7`

## 1. 项目是什么

中文 3D 武侠动作网页游戏，纯前端（Three.js `0.188` + Vite `8`），无后端、无数据库。
手机浏览器可玩，另有 Android APK（WebView 套壳 + 应用内更新）。

- 正式站（国内可访问，APK 下载与更新检查都走它）：https://tk24vf.gicp.fun
- 备用站（Freebuff Sites）：https://site-li8by1.freebuff.site
- 仓库：`origin = https://github.com/18836522/moying-jianghu.git`（私有）
- 线上已发布 1.2.3，但本地所有改动**尚未提交、尚未推送**（等用户明确说才提交）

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
public/models/hero.glb     正式主角模型（4,186,440 字节，44,999 面，9 骨骼）
public/version.json        版本号、APK 地址、更新说明（APK 更新检查读它）
public/moying-jianghu.apk  已签名 APK（约 4.7 MB）
models/hero_jianxia_static.glb   Meshy 源模型（22 MB，100 万面，T-pose）
models/_work/              减面/绑骨中间产物和验证截图（可删）
tools/                     模型处理脚本：decimate / rig / darken_cape / inspect
android/                   Android 壳：AndroidManifest.xml、build.sh、src/、res/、keystore.jks
.env                       本地签名密码（已 gitignore）；格式见 .env.example
deploy/worker.js + freebuff-site.json   备用站 Worker 与部署清单
.hsk/resources.json        花生壳文件托管资源 id（已 gitignore）
handoff/                   交接包内容（含密钥，已 gitignore）
```

## 4. 主角模型链路（写实模型替换）

- 源模型 T-pose、无骨骼、无动画；全部在云端 Node 里处理，**不依赖 Blender / Meshy / Mixamo**。
- `tools/build.sh` 三步：
  1. `decimate.mjs`：反量化 → 焊接顶点 → 减面到 `TARGET_TRIS=45000` → 贴图压 1024 WebP
  2. `rig.mjs`：建 9 根骨骼 + 分段平滑权重，手臂旋转约 83.2° 下垂，写 Skin 与逆绑定矩阵
  3. `darken_cape.mjs`：只压暗 baseColor 里的蓝色像素（披风/围巾），`SCALE=[0.55,0.50,0.52]`、`OFFSET=[8,6,10]`
- 骨骼必须与 `src/character.js` 的 `HERO_JOINT_NAMES` 同名：`model → legL / legR / upper → head / armL → elbowL / armR → elbowR`。
- idle / run / attack / dodge / stagger / exec 都是代码驱动（`animateRig` 绝对角度赋值），GLB 内**无动画**。
- 加载：`loadHeroModel()` → `applyRealHeroModel()` 原地替换 rig 骨骼引用；发光长剑挂 `elbowR`，位置 `(0,-0.34,0.03)`；残影用 `SkeletonUtils.clone`。加载失败保留程序化主角。
- 已知工具坑：`gltf-transform v4.5.1` 要显式传 `simplifier: MeshoptSimplifier`，`meshoptimizer` 锁 `0.25.0`；源模型 POSITION 是量化整数（节点 scale `0.00011593`）；UV 需应用 `KHR_texture_transform`。在项目根执行 `node -e` 引用 `sharp` 会报找不到模块，要先 `cd tools`。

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
- 本地改动（v1.1.1～v1.2.3、建模工具、Android 壳、版本文件）尚未提交。
