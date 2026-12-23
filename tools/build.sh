#!/usr/bin/env bash
# 一键重新生成 public/models/hero.glb：减面 → 绑骨蒙皮 → 压暗披风 → 检查
# 在项目根目录运行：bash tools/build.sh
set -euo pipefail
cd "$(dirname "$0")/.."

SRC=models/hero_jianxia_static.glb
WORK=models/_work
OUT=public/models/hero.glb
TARGET_TRIS=${TARGET_TRIS:-45000}   # 减面目标三角面数
ERROR=${ERROR:-0.003}               # 减面允许误差（越小越接近原形，面数也越多）

[ -f "$SRC" ] || { echo "缺少源模型 $SRC"; exit 1; }
[ -d tools/node_modules ] || { echo "先安装工具依赖：cd tools && npm ci"; exit 1; }
mkdir -p "$WORK" public/models

echo "== 1/3 减面 + 贴图压缩 =="
node tools/decimate.mjs "$SRC" "$WORK/hero_decimated.glb" "$TARGET_TRIS" "$ERROR"

echo "== 2/3 绑骨 + 分段平滑蒙皮 =="
node tools/rig.mjs "$WORK/hero_decimated.glb" "$WORK/hero_rigged.glb"

echo "== 3/3 压暗披风并输出 =="
node tools/darken_cape.mjs "$WORK/hero_rigged.glb" "$OUT"

echo "== 检查结果 =="
node tools/inspect.mjs "$OUT"
