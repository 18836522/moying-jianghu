# AI 改动记录 · 《墨影江湖》

> 每次改动后在最上方追加一条，格式见 `AGENTS.md` 第 7 节。

## 2026-12-23 · 签名密码移出 build.sh，改为读 .env（版本 1.2.3 / code 7，未发版）
- 改了什么：新增 `.env`（`MOYING_KS_PASS`、`MOYING_KS_ALIAS`，权限 600，已忽略）和 `.env.example`（占位符，不忽略）；`android/build.sh` 改为先加载 `.env` / 环境变量，缺 `MOYING_KS_PASS` 直接报错退出，不再含默认密码；`.gitignore` 放行 `.env.example`；`AGENTS.md`、`handoff/交接说明.md` 同步说明。
- 为什么：密码不再随脚本进入版本库。
- 验证：`bash android/build.sh` 成功；新旧 APK 签名证书 SHA-256 均为 `43f3cf55…103295`（一致），v2/v3 校验通过；badging 仍为 7 / 1.2.3；APK 4,895,937 字节，内含 4,186,440 字节 `hero.glb`；临时移走 `.env` 时脚本以退出码 1 报错；全项目（除 `.env`）已无明文密码。
- 是否已发版：未发版（重新打出的 APK sha256 为 `325fe6f4…27281b`，与线上旧包字节不同但内容、版本、签名一致，线上未替换）。

## 2026-12-23 · 建立 AI 档案与敏感文件隔离（版本 1.2.3 / code 7，未发版）
- 改了什么：新增 `AGENTS.md`（项目记忆）、`AI_CHANGELOG.md`（本文件）；`.gitignore` 增加 `android/keystore.jks`、`handoff/`、`moying-handoff.zip`、`moying-site.zip`、`models/_work/`、`dl.pid`、`.env*`。
- 为什么：让其他 AI 工具能读到项目状态、约定和发版流程；防止签名密钥和交接包被误提交。
- 验证：`git check-ignore` 确认上述敏感路径被忽略；未改游戏代码、未重新构建、未发版。
- 是否已发版：未发版（纯文档与忽略规则，不影响线上）。

## 2026-12-23 · 发布 v1.2.3（versionCode 7）：写实主角模型 + 压暗披风
- 改了什么：`src/character.js` 加载 `public/models/hero.glb` 并原地替换骨骼；`src/effects.js` 残影改用 `SkeletonUtils.clone`；`tools/` 新增减面/绑骨/压暗披风脚本；`public/version.json` 与 `android/AndroidManifest.xml` 升到 7 / 1.2.3；重新打包 APK。
- 为什么：用写实带骨骼模型替换程序化主角，披风压暗融入夜景，同时保留原有操控、连招、锁定与碰撞。
- 验证：`bash tools/build.sh` 生成 44,999 面 / 9 骨骼 / 4,186,440 字节 GLB；无头浏览器实测标题与战斗画面正常、无报错；APK 4,895,937 字节，v2/v3 签名通过，内含新 GLB；两站 `version.json`、GLB sha256、APK sha256 一致。
- 未验证：真机安装/覆盖更新、真机帧率与触屏体验。
- 是否已发版：已发版（正式站 + 备用站 + APK）。

## 2026-12-22 · v1.2.2：操控改造、Android 壳与交接包
- 改了什么：摇杆相对镜头移动、人物朝向=摇杆方向、360° 环绕镜头、自动索敌（R/锁定，背后俯视 45°）；新增 `android/` 壳工程与应用内更新；新增 `handoff/` 交接包。
- 为什么：完善操作手感并提供可安装的安卓版本。
- 验证：无头浏览器驱动游戏循环通过；APK 版本号与签名校验通过。
- 是否已发版：已发版（v1.2.2 / code 6）。
