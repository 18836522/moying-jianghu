# 墨影江湖 · 指挥台

> lead（DSH）维护。基线：v1.3.0 / code 8，本地 commit `dda56b5`。
> GitHub main 仍停在 12-24 的 `68ed70a0`，v1.3.0 尚未推送。
> 枢纽任务：`hub/state/jobs/J-20261226-213403`（v1.4.0 第一轮）

## 分工原则

- **lead**：拆单、定验收、审 diff、跑构建与验证、合并、发版前核对。发版（version.json / APK / 上传）只由 lead 做。
- **WorkBuddy**：只接前台短单，只动前端可见的东西（`index.html` / `src/style.css` / `src/ui.js`）。
- **Chatbox**：文案 / 命名 / 评审；任务单经枢纽投递，只交文本，不碰代码。
- **Freebuff**：编码工人；只接单文件/小范围补丁，任务单经枢纽投递（GitHub 项目会话）。
- 所有 App 工人都经 `/root/workspace/hub` 派单与回收：一单一验收、不过打回、最多两次。
- **WorkBuddy 只能在前台运行**：不排后台、不排夜间、不派长任务；一单一次做完就回。
- **Chatbox 前置**：投递前确认已选对模型和会话；当前用 `DeepSeek V4.1 Flash`。若出现连接失败先重试一次，仍失败转 dsh 子代理。
- **Freebuff 前置**：进入「GitHup」项目的新对话；若显示 offline 点重试。单次额度按 App 显示为准。

## 红线（每单验收都查）

- 不碰 `.env`、`android/keystore.jks`、`.hsk/`，不进 APK/dist。
- 不改 `version.json`、`AndroidManifest.xml`、`index.html` 的 `?v=`（发版才动）。
- 一单一个分支 `feat/<编号>-<短名>`，只为一个目的改文件。
- 改完在 `AI_CHANGELOG.md` 顶部追加一条（按 AGENTS.md 第 7 节），没验证的写"未验证"。
- 过门槛：`npm run build` 通过；控制台无报错；附改动截图或验证记录。

## 当前队列

### WB-01 结算页与暂停页重排（WorkBuddy · 前台）
- 文件：`src/style.css`、`index.html`（只动 end-screen / pause-screen 的结构和样式）
- 目标：竖屏 390×844 上不溢出、按钮不叠字；结算页把"侠名 / 时辰 / 斩敌"三项做成一组。
- 验收：两张截图（暂停、结算）+ 控制台无报错。

### WB-02 触屏 HUD 安全区（WorkBuddy · 前台）
- 文件：`src/style.css`
- 目标：四角按钮避开圆角与刘海，`env(safe-area-inset-*)`；横屏不遮挡摇杆。
- 验收：竖屏 + 横屏各一张截图。

### T-01 第三重波次 + Boss 二阶段文案（Chatbox · 初版有缺字，已被 T-03 取代）
- 初版：第三重「鬼面伏兵 / 月冷林深 / 林中伏杀 / 暗处藏刀，刀下无冤魂」；把关发现 13 字不在字体子集，打回重写。

### T-03 文案重写（Chatbox · accepted，最终版）
- 第三重「鬼面伏兵 / 月冷林深 / 林中伏杀 / 暗处藏刀，刀下不留命」（敌人：山贼开路，悍匪合围，刀客断后）
- 血衣楼主二阶段：「血衣未破，不算伤。」「先前留手，是留一条残命。」「沈某此行无归，剑不回头。」顶栏「血衣楼主·血怒」
- 结算：胜「血衣已褪，江湖留名。」败「剑未归鞘，明朝再上楼。」
- lead 复核：字数合规，用字全部在 Noto Serif SC 子集内（缺字 0）。

### T-02 主角受击闪白补丁（Freebuff · accepted，已合入本地 main）
- 产出：`setupFlashTargets` / `applyFlashTint` + game.js 3 处调用；lead 已按 v1.3.0 锚点落位。
- 验收：Node 测试通过（闪白生效、共享材质不串色、归零恢复）；`npm run build` 通过；画面未目视。
- 后续：浏览器/真机目视确认。

### CODE-01 命中反馈增强（待派）
- 文件：`src/character.js`、`src/game.js`、`src/effects.js`
- 目标：重击命中加短顿帧与火花。
- 验收：无头浏览器触发重击，帧数据/截图对比；不破坏原有动作。

### CODE-02 第三重波次 + Boss 二阶段实现（待派）
- 文件：`src/game.js`、`src/enemies.js`
- 目标：按 T-01 文案落地新波次；血衣楼主血量过半进入二阶段（招式与移速变化）。
- 验收：从头打到通关的脚本化测试通过，无报错。

## 等待推上 GitHub

- 先把 v1.3.0 基线 + 本指挥台推到 `main`。
- 之后每单一个分支，lead 审过后合。
