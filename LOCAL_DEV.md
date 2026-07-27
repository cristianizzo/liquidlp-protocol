# Local dev: forked chain + indexer

Spin up a mainnet-forked chain, deploy Aurelia, seed real activity, and index it with a local
Graph node. Everything runs in Docker; contract scripts run from the host against the fork.

## Prerequisites
- Docker Desktop running
- Foundry (`forge`, `cast`) and Node/pnpm on PATH
- `.env` at repo root with `DRPC_KEY=...` (used to fork mainnet via dRPC)

## 1. Start the stack
```bash
docker compose up -d anvil graph-node ipfs postgres
```
- `anvil` forks mainnet **at latest** on host `:8547` (container `:8545`). It forks at latest on
  purpose: anvil stamps blocks with real time, so a pinned old block would make the live Chainlink
  feeds look stale (`STALE_PRICE`).
- `graph-node` reaches the fork over the compose network as `mainnet:http://anvil:8545`.

## 2. Deploy + seed
```bash
cd packages/contracts
./script/local/run.sh
```
This deploys the protocol (mainnet addresses for WETH/USDC/Uniswap/Chainlink), writes
`deployments/local.json`, then seeds: wrap ETH → swap to USDC → add V2 liquidity → `supply` →
`deposit` LP as collateral → (wait for the 1-block borrow cooldown) → `borrow`. Emits
`MarketCreated`, `Supply`, `PositionCreated`, `Borrowed`.

> Deploy relaxes oracle `maxStaleness` to 24h (USDC/USD updates ~daily) — local fork only.

## 3. Deploy the subgraph
```bash
cd ../subgraph
pnpm prepare-local     # export ABIs from contracts/out + write networks.json from the deploy
pnpm create-local      # once per graph-node instance
pnpm deploy-local      # codegen + build + deploy
```
Addresses/startBlock come from `networks.json` (generated); the tracked `subgraph.yaml` keeps
`0x0` placeholders. `deploy-local` temporarily rewrites them — run `git checkout subgraph.yaml`
afterwards to keep git clean.

## 4. Query
- GraphQL: http://localhost:8000/subgraphs/name/aurelia/local
- Indexing status: http://localhost:8030/graphql
- Fork RPC: http://localhost:8547

```graphql
{
  markets(orderBy: id) { id lpType maxLtv borrowAsset }
  positions { id status depositValue currentDebt market { id } }
  protocolStats(id: "1") { totalPositions totalBorrowed totalTVL }
}
```

## Reset / re-fork
Re-forking anvil resets the chain head to a **lower** block. graph-node persists the last-seen head
and will reject the new one ("provider went backwards"), so a re-fork **must** wipe graph-node's
state. Use `-v` (named volumes make this clean):
```bash
docker compose down -v          # stop everything + wipe postgres/ipfs volumes
rm -rf packages/contracts/deployments packages/subgraph/{generated,build,abis,networks.json}
```
Then start again from step 1 (fresh fork → new startBlock; re-run `create-local` since the DB is empty).

> Re-seeding on the **same** running anvil (without restarting it) does not need a reset.
