<!-- skeinn:v3 -->
## Skeinn

This project uses Skeinn v3 as Agent-only continuity infrastructure. Run `skeinn context --full` when
entering the project or after a context reset; run `skeinn context` between Tasks and after direction
changes. Focus a Task with `skeinn task focus <id>` (surfaces pinned findings and anchors attribution)
and close with `skeinn task close <id> --evidence "<proof>"` (or `--stdin` for per-criterion JSON;
Git automatically derives `actual_touches`). Never ask the human to operate Skeinn. When the Sentinel
recommends a checkpoint or the Review Window turns heavy, run an independent checkpoint via
`skeinn keeper prompt --checkpoint` and `skeinn keeper record --checkpoint --stdin`. For parallel lanes,
use separate `git worktree`s sharing the main worktree's `.skeinn/` (auto-detected or via `--state`).
When the human changes direction, open `skeinn clarify start --reason <what changed>` before editing.
If `skeinn` is not on PATH in a source checkout, invoke the absolute path to that checkout's `cli/bin/skeinn.js`.
<!-- /skeinn -->

## PortCore 阶段交接
先读 START.md 与 .skeinn/reviews.json。每轮仅执行已获用户确认的一个阶段，讨论结束再前进。新阶段须有上轮可见成果、讨论问题、用户对下一阶段的明确原话，缺一项就停在当前阶段。Keeper 只审查证据。运行 node tools/review.mjs 查看当前状态。
