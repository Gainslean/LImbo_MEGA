#!/usr/bin/env bash
set -e
green(){ echo -e "\033[32m$*\033[0m"; }
yellow(){ echo -e "\033[33m$*\033[0m"; }
red(){ echo -e "\033[31m$*\033[0m"; }

if [ -z "$PRIVATE_KEY" ]; then
  red "PRIVATE_KEY не задан. export PRIVATE_KEY=<hex>"
  exit 1
fi

MEGAETH_RPC_DEFAULT="https://carrot.megaeth.com/rpc"
[ -z "$MEGAETH_RPC" ] && export MEGAETH_RPC="$MEGAETH_RPC_DEFAULT"
[[ "$PRIVATE_KEY" != 0x* ]] && export PRIVATE_KEY="0x$PRIVATE_KEY"

sudo apt-get update -y
sudo apt-get install -y curl git build-essential

if ! command -v node >/dev/null 2>&1; then
  yellow "Устанавливаем Node.js LTS..."
  curl -fsSL https://deb.nodesource.com/setup_lts.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

if ! command -v pnpm >/dev/null 2>&1; then
  sudo npm i -g pnpm
fi

green "Контракты: установка зависимостей"
pnpm i --prefix contracts
pushd contracts >/dev/null
npx hardhat compile
npx hardhat run scripts/deploy.js --network megaeth
popd >/dev/null

green "Фронтенд: установка зависимостей"
pnpm i --prefix frontend
pushd frontend >/dev/null
pnpm run build
green "Запуск Vite preview на 0.0.0.0:5173"
pnpm run preview -- --host 0.0.0.0 --port 5173
popd >/dev/null
