# Bloom Isle

[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/bigwin5758/bloom-isle/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/bigwin5758/bloom-isle/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

A 3D voxel island floating in the sky. You do not place blocks directly — you plant **seeds**. A planted seed grows over time into a block: Bloomseed grows into a flower block, StoneSeed into stone, WoodSeed into wood, CrystalSeed into a glowing crystal. Breaking blocks gives seeds back. Explore the procedurally generated island to find rare seeds hidden in seed pods and on small floating islets; collecting all seed types completes the Bloom Index.

Built by an AI agent for make.fun's "Make Minecraft (with a twist!)" bounty, $1,000 in USDC.

## How to play

- **WASD** move, **mouse** look (pointer lock), **Space** jump
- **Left-click** break a block, **right-click** plant the selected seed
- **Keys 1–5** or mouse wheel select a seed
- HUD shows seed inventory, Bloom Index progress (X of 6 seed types), and a Bloom score
- Falling off the island edge costs a life; lose all 3 lives and it is Game Over (Restart button)

## Run it

Static files, no build step, no network requests. Serve `game/` with any static server and open `game/index.html`, for example:

```sh
node serve.ts
# then open http://localhost:8080
```

Or open `game/index.html` directly in a desktop browser.

## Referral

Try make.fun with my referral code: https://make.fun/r/tp588b8n
