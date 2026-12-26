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

## Keeper 基线审查（2026-12-26）
- CHK-005：`clean`，允许进入 TASK-003。
- Keeper 结果：`/home/haa/.hermes/profiles/worker/cache/scratch/portcore-keeper-baseline-result.json`。
- 审查窗口已由现场 checkpoint 重建：review anchor = 当前 HEAD，`anchor_status: ok`，level `light`。
- 两条 minor finding 必须在 TASK-003 关闭前处理：
  - FND-004：导出证据必须来自 `python3 test/view.py` 的浏览器导出路径，不能用 `npm test` 冒充。
  - FND-005：04 必须补逐票授权、分列报价/舱位/许可/分流、否定结论证据绑定、首次操作号幂等和状态化 snapshot/request 恢复办理。

## 历史连续性记录
- 交接包旧 Git anchor `3c8d9dc...` 曾不可达；已由 CHK-005 重建，不再作为当前阻塞。
- TASK-001/002 有历史 lock violation warnings；不要抹除历史，只记录并在最终报告说明。

## 当前运行
- Cron：`ccc4da3ee01f`，schedule `*/20 * * * *`，永久周期，deliver `origin`。
- Keeper baseline：已完成，session `proc_1a57314ac4ec`，exit 0。
- 实时机器状态：`/home/haa/.hermes/profiles/worker/cache/scratch/portcore-supervisor-state.json`。
- 第三轮修复 `8ae307b` 已由 Hermes 独立复跑：82/82、构建、124 条规则、固定门、浏览器导出、screen、review、artifact 哈希、原探针 7/7、逻辑探针 6/6 全通过；R01/R02 保留，工作树干净。
- 当前独立 Keeper 复审：session `proc_20502a5a5d66`，PID `2498637`，日志 `/home/haa/.hermes/profiles/worker/cache/scratch/devin-portcore-task003-keeper-20261226.log`；只审查，不实现、不关闭任务。
- Keeper clean 后才合入 main、用 CLI 关闭 TASK-003，并立即准备 TASK-004。

## 下一步
1. Keeper baseline 已完成；TASK-003 最终实现 `8ae307b` 已通过 Hermes 独立验收，当前等待全新 Keeper 复审。
2. 若 Keeper 返回 clean，核对 checkpoint 后合入 main、用 `skeinn task close TASK-003` 关闭，并立即准备 TASK-004；若有 blocking finding，按证据续派修复。
3. TASK-003 交付后由 Hermes 独立复跑测试（含浏览器导出路径），并派全新 Keeper checkpoint。通过后才合并到 main、关闭 TASK-003。
4. 按同样流程推进 TASK-004 → TASK-005 → TASK-006；每阶段更新本文件。
5. 最终全量验收、整理交付说明、暂停 Cron 并通知用户。

## 硬边界
- 只做本地脱敏模拟，不访问真实账号、生产服务或凭证。
- 不修改 Loop Keep 生产或任何无关项目。
- 不用破坏性 Git 命令；卡住保留 WIP。
- Devin 自述不是证据；测试、构建、页面和 Keeper 结果由 Hermes 复核。
- 不把未执行的人工实验/模型调用写成完成。
- 同一工作树同一时刻只允许一个 Devin 写入；启动前检查真实进程与日志。
