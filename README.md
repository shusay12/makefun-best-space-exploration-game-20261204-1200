# makefun-best-space-exploration-game-20261204-1200

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/shusay12/makefun-best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/shusay12/makefun-best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

<sub>Entered on [make.fun](https://make.fun/?ref=susay21&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>

---

# Vela Reach — A Surveyor's Voyage

An original 2D space exploration game on a single canvas. You fly the survey
ship **SS Kestrel** across the Vela Reach, a 3600×2400 star map, and chart
seven original worlds before the Day 12 deadline: volcanic **Emberfall**
(ferric ore), ocean **Tidemere** (a fuel cache), derelict **Hollowspire** (a
working ion thruster), ice **Glintshard** (cryo-ore), the violet anomaly
**The Veil** (plasma + a full chart reveal), desert **Dusthollow** (an ancient
relic) and aurora-lit **Auroral** (plasma ore). Every burn spends fuel, every
scan costs time, and docking at **Haven Ring** is the only way to refuel —
so every route is a decision. Chart all seven worlds and dock home to win;
run dry and drift, or let Day 12 end, and the voyage is lost.

**What you see:** a ship with real inertia and drift on a parallax star map,
planets that read as places, a HUD with fuel gauge, ore total, mission clock
and charted count, a discovery log panel, and a star-map minimap.

**Controls:** W / ↑ — thrust; A / D or ← / → — turn; S / ↓ — brake;
E — scan a world in range; Click a world — fly there (or scan it when close);
Click empty space — set a waypoint course; P / Esc — pause; R — restart;
M — mute; Space / click — start.

**Testing:** headless-Chrome scripted self-checks pass (thrust moves the
ship and burns fuel, turning and braking, scan fires with ore and a log line,
clock advances, reset, full autopilot win path, both lose paths, docking
refuels); each of the 4 screenshots rendered twice byte-identical from
`?shot=<name>&seed=1`. Serve locally with `node serve.ts`, then open
http://localhost:8080.

MIT — see [LICENSE](LICENSE).
