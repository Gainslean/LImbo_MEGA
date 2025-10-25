# Limbo — Кроличье DeFi на MegaETH (Testnet)

**Одна команда запуска:**

```bash
cd limbo
export PRIVATE_KEY="ВАШ_ПРИВАТНЫЙ_КЛЮЧ"   # может быть с 0x или без
# (опц.) export MEGAETH_RPC="https://carrot.megaeth.com/rpc"
bash run.sh
```

Скрипт сам: установит Node/pnpm, соберёт и задеплоит контракты, пропишет адреса во фронт, соберёт и запустит сайт (Vite preview) на 5173.
