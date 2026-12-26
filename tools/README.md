# 主角模型工具

## 当前主角（v1.3.0 起，VRM 动漫角色）

```bash
cd tools && node prep_anime_hero.mjs ../models/hero_anime_B.glb ../public/models/hero.glb
```

`prep_anime_hero.mjs` 读取 VRoid 动漫角色源模型 `models/hero_anime_B.glb`（VRM 骨架 J_Bip_*、125 关节、带 Idle/Walk/Wave 与表情），去掉动画轨道和 56 个表情形态键、贴图转 1024 WebP，输出约 2.1 MB 的 `public/models/hero.glb`（15,259 面、125 骨骼、无动画）。游戏动作仍由代码驱动：`src/character.js` 的 `applyAnimeHeroModel()` / `syncAnimeHero()` 把 9 个虚拟关节的角度重定向到 VRM 骨骼，细节见 `AGENTS.md` 第 4 节。

下面的减面 / 绑骨 / 压暗披风流程针对旧写实主角源模型（`models/hero_jianxia_static.glb`），仅留档，当前不用。

---

把 Meshy 导出的静态模型 `models/hero_jianxia_static.glb`（约 100 万面、无骨骼、无动画）
重新生成旧主角模型（约 4.5 万面、9 根骨骼蒙皮、无动画）。

全程只用 Node，不需要 Blender、Meshy 或 Mixamo。

## 环境

- Node.js 18 或更高
- 第一次使用先装工具依赖（独立于游戏本体，不影响 `npm run build`）：

```bash
cd tools && npm ci && cd ..
```

注意：`meshoptimizer` 必须锁在 `0.25.0`。1.x 的 `simplify` 返回 Promise，`@gltf-transform` 会报错。

## 重新生成

在项目根目录运行：

```bash
bash tools/build.sh
```

或：

```bash
cd tools && npm run build
```

生成的结果直接覆盖 `public/models/hero.glb`。中间文件放在 `models/_work/`。

可选参数（环境变量）：

```bash
TARGET_TRIS=60000 ERROR=0.002 bash tools/build.sh   # 面数更多、更接近原形
```

## 三个步骤

| 步骤 | 脚本 | 作用 |
| --- | --- | --- |
| 1 | `decimate.mjs` | 反量化 → 焊接顶点 → 网格简化到目标面数 → 贴图压到 1024 WebP |
| 2 | `rig.mjs` | 建 9 根骨骼并写平滑权重，T-pose 手臂转到自然下垂，写 Skin 和逆绑定矩阵 |
| 3 | `darken_cape.mjs` | 把 baseColor 贴图里的亮蓝色（披风、围巾）压暗成深蓝，适配夜景 |

`inspect.mjs` 只读检查任意 GLB 的节点、骨骼、面数、包围盒、贴图和动画。

## 单独运行某一步

```bash
node tools/decimate.mjs models/hero_jianxia_static.glb models/_work/hero_decimated.glb 45000 0.003
node tools/rig.mjs models/_work/hero_decimated.glb models/_work/hero_rigged.glb
node tools/darken_cape.mjs models/_work/hero_rigged.glb public/models/hero.glb
node tools/inspect.mjs public/models/hero.glb
```

## 骨骼与代码的对应关系

`rig.mjs` 生成的 9 根骨骼与 `src/character.js` 中 `HERO_JOINT_NAMES` 完全同名：

```
model → legL / legR / upper → head / armL → elbowL / armR → elbowR
```

- 骨骼 rest 旋转都为 0，所以 `animateRig` 里的绝对角度赋值可以直接用。
- 动作（idle / run / attack / dodge / stagger / exec）全部由 `src/character.js` 用代码驱动，GLB 本身不含动画。
- 换源模型或改身材比例时，主要调 `rig.mjs` 顶部的 `S`、`Y0`、`DZ`、`SH`、`HIP`、`UP`、`NECK` 和权重区间。
- 想恢复原来的亮蓝色披风：删掉 `build.sh` 里的第 3 步，或在 `darken_cape.mjs` 里把 `SCALE` 改成 `[1, 1, 1]`、`OFFSET` 改成 `[0, 0, 0]`。

## 已知限制

- 肩部、腋下和披风连接处是分段平滑蒙皮，极端动作下可能有拉伸。
- 没有手指骨和披风物理，手部和披风跟随手臂/躯干整体运动。
