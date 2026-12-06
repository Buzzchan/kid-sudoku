#!/bin/sh
# 数独乐园 · NAS 一键更新
#
# 从 GitHub 取源码（只有一百多 KB）→ 本地构建 → 重启容器。
# 全程不拉 ghcr.io 的镜像，所以 NAS 拉不动大镜像也能更新。
#
# 用法：
#   sh nas-update.sh                # 自己从 GitHub 取源码
#   sh nas-update.sh /path/to/src   # 用已解压好的源码目录，跳过下载
#
# 可选环境变量：
#   KID_SUDOKU_SRC  源码工作目录，默认 /vol2/1000/docker/kid-sudoku-src
set -e

OWNER=Buzzchan
REPO=kid-sudoku
BRANCH=main
IMG=ghcr.io/buzzchan/kid-sudoku:latest
SRC=${KID_SUDOKU_SRC:-/vol2/1000/docker/kid-sudoku-src}

# 操作 docker 需要 root。没权限就提示输密码，然后用 root 重跑自己
if ! docker info >/dev/null 2>&1; then
  echo ">>> 需要管理员权限，请输入密码："
  exec sudo sh "$0" "$@"
fi

# 现有容器会告诉我们 compose 在哪、项目名是什么。
# 不带对项目名直接 up 会报"容器名已被占用"。
DEPLOY=$(docker inspect kid-sudoku --format '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' 2>/dev/null || true)
PROJ=$(docker inspect kid-sudoku --format '{{index .Config.Labels "com.docker.compose.project"}}' 2>/dev/null || true)
[ -n "$PROJ" ] || PROJ=kid-sudoku

# ── 1/4 取源码 ──
if [ -n "$1" ] && [ -f "$1/Dockerfile.local" ]; then
  echo ">>> 1/4 用已解压的源码：$1"
  SRC_DIR=$1
else
  echo ">>> 1/4 从 GitHub 取源码（只有一百多 KB）"
  mkdir -p "$SRC"
  cd "$SRC"
  rm -rf "kid-sudoku-$BRANCH" src.tar.gz
  GOT=0
  # codeload 是 GitHub 真正放源码包的域名，github.com/.../archive 会重定向到它。
  # 两个都试，避免某个域名不通就整个失败。
  for URL in \
    "https://codeload.github.com/$OWNER/$REPO/tar.gz/refs/heads/$BRANCH" \
    "https://github.com/$OWNER/$REPO/archive/refs/heads/$BRANCH.tar.gz" ; do
    echo "    尝试 $URL"
    if curl -fL --retry 2 --connect-timeout 15 --max-time 180 -o src.tar.gz "$URL"; then
      if tar tzf src.tar.gz >/dev/null 2>&1; then
        GOT=1
        break
      fi
      echo "    下载到的不是有效压缩包，换下一个地址"
    fi
  done
  if [ "$GOT" != 1 ]; then
    echo "✗ 取源码失败。请确认 NAS 能访问 codeload.github.com"
    exit 1
  fi
  tar xzf src.tar.gz
  SRC_DIR="$SRC/kid-sudoku-$BRANCH"
fi

# ── 2/4 构建镜像 ──
echo ">>> 2/4 构建镜像"
cd "$SRC_DIR"
if docker image inspect "$IMG" >/dev/null 2>&1; then
  echo "    离线构建：以本机已有的镜像当底，不联网"
  docker build -f Dockerfile.local -t "$IMG" .
else
  echo "    本机没有旧镜像，改用标准构建（会从 Docker Hub 拉 node:22-alpine）"
  docker build -t "$IMG" .
fi

# ── 3/4 重启容器 ──
echo ">>> 3/4 重启容器（compose 项目名：$PROJ）"
if [ -n "$DEPLOY" ] && [ -f "$DEPLOY/docker-compose.yml" ]; then
  cd "$DEPLOY"
else
  echo "    没找到现有部署目录，改用源码目录（进度会是空的）"
  cd "$SRC_DIR"
fi
docker compose -p "$PROJ" up -d

# ── 4/4 等待就绪 ──
echo ">>> 4/4 等待服务就绪"
i=1
while [ "$i" -le 15 ]; do
  if curl -fsS -o /dev/null "http://127.0.0.1:8001/api/state" 2>/dev/null; then
    echo ">>> 更新完成，访问 http://<NAS IP>:8001"
    exit 0
  fi
  i=$((i + 1))
  sleep 2
done

echo "✗ 服务 30 秒内没起来，请看日志：docker logs kid-sudoku"
exit 1
