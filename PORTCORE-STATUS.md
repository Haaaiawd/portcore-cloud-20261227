# PortCore 自主推进状态

> 本文件是 Cron/会话交接的唯一当前状态源。SHA 由 `git rev-parse HEAD` 现算，不把本文件当 Git 真相。

## 授权
用户原话：「盯好你的 Cron 等逐步推进直到完成所有内容。完成时需要注意不时的 Keeper 去做这个检测，确保方向无误，然后做出来是合乎逻辑的」。

解释：全权逐步推进至 TASK-006 完成；每个阶段必须真实产物、独立测试和 Keeper 审查。遇重大阻塞才停。禁止伪造人工走查、模型实测、计时数据或逐关批准。

## 仓库
- 主工作树：`/home/haa/sites/portcore/PortCore-Handoff/PortCore`
- 当前分支：`main`
- 当前 HEAD：以现场 `git rev-parse HEAD` 为准；本文件不固定 SHA，避免提交后过期。
- TASK-003 worktree：`/home/haa/sites/portcore-task003`
- TASK-003 分支：`feat/task-003-execution-review`
- 本仓无 remote，不部署、不碰生产。

## 已完成基线（2026-12-26）
- `npm test`：31/31，exit 0。
- `npm run build`：exit 0；`dist/Case.html` 已作为基线提交。
- `python3 test/policy.py`：exit 0。
- `skeinn check`：healthy=true，exit 0。
- `node tools/review.mjs`：exit 0，当前仅允许 TASK-003。
- `.skeinn/reviews.json` stage 1 已按用户授权记录 approved；不是伪造人工逐关讨论。
- TASK-003 已 `reopen` + `focus`，状态 active。

## 已知连续性风险
- 交接包旧 Git anchor `3c8d9dc...` 在新 Git 历史中不可达，`skeinn check` 报 review anchor lost。
- `.skeinn/state.json` 保留了旧的 prepared/reviewed digests；必须由现场 Keeper checkpoint 重新建立审查窗口，禁止手改 state.json 伪造通过。
- TASK-001/002 有历史 lock violation warnings；不要抹除历史，只记录并在最终报告说明。

## 当前运行
- Cron：`ccc4da3ee01f`，schedule `*/20 * * * *`，永久周期，deliver `origin`。
- Keeper baseline Devin：`proc_1a57314ac4ec`，PID `2407104`，日志 `/home/haa/.hermes/profiles/worker/cache/scratch/devin-portcore-keeper-baseline-20261226.log`。
- Keeper brief：`/home/haa/.hermes/profiles/worker/cache/scratch/portcore-keeper-baseline-brief.md`。
- Keeper 结果目标：`/home/haa/.hermes/profiles/worker/cache/scratch/portcore-keeper-baseline-result.json`。
- 实时机器状态：`/home/haa/.hermes/profiles/worker/cache/scratch/portcore-supervisor-state.json`。
- 该 Keeper 只审基线/方向并写 Skeinn checkpoint，不实现产品代码。

## 下一步
1. 等 Keeper baseline 真实结束，检查退出码、日志、结果 JSON 和 `skeinn check`。
2. Keeper clean 后，派 Devin 在 `/home/haa/sites/portcore-task003` 实现 TASK-003；若 Keeper 报阻塞，先派 Devin 修连续性/规格，再重跑 Keeper。
3. TASK-003 交付后由 Hermes 独立复跑测试，并派全新 Keeper checkpoint。通过后才合并到 main、关闭 TASK-003。
4. 按同样流程推进 TASK-004 → TASK-005 → TASK-006；每阶段更新本文件。
5. 最终全量验收、整理交付说明、暂停 Cron 并通知用户。

## 硬边界
- 只做本地脱敏模拟，不访问真实账号、生产服务或凭证。
- 不修改 Loop Keep 生产或任何无关项目。
- 不用破坏性 Git 命令；卡住保留 WIP。
- Devin 自述不是证据；测试、构建、页面和 Keeper 结果由 Hermes 复核。
- 不把未执行的人工实验/模型调用写成完成。
- 同一工作树同一时刻只允许一个 Devin 写入；启动前检查真实进程与日志。
