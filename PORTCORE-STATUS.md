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
- Cron：`ccc4da3ee01f`，schedule `*/20 * * * *`，永久周期，deliver `origin`；2026-12-26 15:45 因父会话协调临时 paused，已有 Cron R4 写者不受影响，本轮结束后恢复。
- Keeper baseline：已完成，session `proc_1a57314ac4ec`，exit 0。
- 实时机器状态：`/home/haa/.hermes/profiles/worker/cache/scratch/portcore-supervisor-state.json`。
- TASK-003 第三轮修复 `8ae307b` 已通过 Hermes 独立复跑：82/82、构建、124 条规则、固定门、浏览器导出、screen、review、artifact 哈希、原探针 7/7、逻辑探针 6/6 全通过；R01/R02 保留，工作树干净。
- 独立 Keeper 复审已结束：CHK-006 判 `drift_detected`，不允许合入 main 或关闭 TASK-003。FND-004 已由真实浏览器导出关闭；FND-005 仍未关闭。
- Keeper 新发现：FND-006 人工证据只验存在性；FND-007 同一 requestKey 跨方案版本可产生第二张 receipt；FND-008 prepare 可携带执行范围绕过核验；FND-009 保存的 evidence 输入不能独立重放。
- TASK-003 R2 修复已提交 `80562e5`，Hermes 独立复跑：99/99、构建、124 条规则、12/12 重放、原边界探针全部按预期拒绝且合法 baseline 仍放行、8/8 独立探针、6/6 逻辑探针、浏览器导出与 screen/review 全通过；工作树干净。
- Keeper R2（CHK-007）已结束：`drift_detected`。FND-005/007/008/009 已关闭；FND-006 仍开放（肯定阶段回执未核来源角色），新增 FND-010（确认后箱况变化未要求重审）与 minor FND-011（新 receipt 可缺 request payload）。Hermes 独立复跑 Keeper 探针 38/40，与报告一致；不允许合并。
- TASK-003 R3 已提交 `654a7d2`，Hermes 独立复跑：114/114、构建、124 条规则、固定门、12/12 重放、8/8、6/6、浏览器导出、screen/review 全通过。原 Keeper 两项阻塞已转绿；40 例探针现为 39/40，唯一失败是旧探针用 `recordExecution` 构造无 payload legacy receipt，被 FND-011 新写入门拒绝；R3 用历史快照注入单独证明 legacy 显式冲突，14/14。
- Keeper R3（CHK-008）已结束：`drift_detected`。FND-010/011 已关闭；FND-006 残余来源匹配过宽被列为 blocking FND-012（`shipper` 被误认船公司并可解锁执行）；另新增 minor FND-013（重审期间安全 `QUOTE_INQUIRY` prepare 被误拦）。Hermes 已亲自复跑 Keeper 11 例探针：9/11，两项失败与报告一致；不允许 TASK-003 合并或关闭。
- 当前唯一 TASK-003 写者：Cron 已先派发的 R4 修复波次，brief `/home/haa/.hermes/profiles/worker/cache/scratch/portcore-task003-r4-brief.md`，日志 `/home/haa/.hermes/profiles/worker/cache/scratch/devin-portcore-task003-remediation-r4-20261226.log`，CLI PID `2762177`、ACP PID `2762244`；只修 FND-012/013，保留 CHK-008 state checkpoint，不改 `.skeinn/` 语义，不合并、不关闭。父会话重复派的那一份已终止，避免双写。
- 下一步：R4 交付后 Hermes 独立复跑原 11 例探针及全套门禁；再派全新 Keeper。clean 后才合入 main、关闭 TASK-003。
- 用户已明确允许不影响后续进度的隔离并行：TASK-004 worktree `/home/haa/sites/portcore-task004`，分支 `feat/task-004-agent-tools`，已以 merge 方式基于 TASK-003 `654a7d2`，基线提交 `7d42735`；与 TASK-003 文件隔离。TASK-004 只实现，不合 main、不关闭依赖。
- TASK-004 已交付：实现 `9a2847c`、证据 `34988db`，工作树干净。Hermes 独立复跑：agent 15/15、npm test 129/129、build/policy/gates/view/screen/review 全 exit 0，真实 HTTP probe 10/10 场景符合预期。真实模型首请求被 `OPENAI_HTTP_402` 拒绝，16 次评测未执行、未伪造，仍为 blocked。
- TASK-004 当前为 Hermes 独立 Keeper 审查波次：brief `/home/haa/.hermes/profiles/worker/cache/scratch/portcore-task004-keeper-r1-brief.md`，只写 scratch，不改产品、不提交、不合并、不关闭；辖区锁 `portcore-task004-verify` 由 `worker-parent-20261226` 持有。
- 为避免 Cron 与手工会话重复派发，Cron `ccc4da3ee01f` 于 2026-12-26 15:45 临时 paused；已有 Cron R4 写者继续运行，未杀掉。完成本轮协调后必须恢复 Cron。
- TASK-005 worktree：`/home/haa/sites/portcore-task005`，分支 `feat/task-005-case-flow`，基线 `a13059f`（main + TASK-003 `654a7d2` merge），基线 `npm test` 114/114 exit 0，工作树干净。brief `/home/haa/.hermes/profiles/worker/cache/scratch/portcore-task005-brief.md`，只做双入口回放、接驳异常与签收结案；不改 TASK-003/004 工作树、不提前关闭依赖、不合 main。
- TASK-005 已派实现：会话 `proc_22daac7b18d9`，wrapper 2680453，日志 `/home/haa/.hermes/profiles/worker/cache/scratch/devin-portcore-task005-flow-20261226.log`；只实现双入口回放、接驳异常与签收结案，不合 main、不关闭任务。

## 并行波次
- TASK-003 Keeper R3、TASK-004 实现、TASK-005 页面串联位于三个不同 worktree，可同时运行。
- 合并顺序仍是 TASK-003 → TASK-004 → TASK-005 → TASK-006；并行只提前实现，不跳过依赖验收。
- 共享 `.skeinn/` 写入串行：TASK-004/005 实施期间不改 `.skeinn/`，待 TASK-003 Keeper 结束后由 Hermes 统一处理账本。
- Hermes 已于 14:35 补验 TASK-003 R05 浏览器路径：1440/1024/390 exit 0，导出 4 条回执与 2 条人工记录、最终 04；61 个 manifest artifact 哈希全匹配；桌面与手机截图目视无明显遮挡或溢出。

## 下一步
1. R4 修复波次只允许写 `/home/haa/sites/portcore-task003`，原样复现并修复 FND-012/013；不得重复派发或改其他工作树。
2. R4 交付后核对原 Keeper 11 例探针是否 11/11，以及 FND-005/007/008/009/010/011 回归证据；再派全新 Keeper。
3. 若 Keeper clean：合入 main、用 `skeinn task close TASK-003` 关闭；随后按 TASK-004 → TASK-005 顺序验收、合并和关闭。非 clean 则按 findings 续派修复。
4. TASK-004/005 只提前实现，未通过 Hermes 独立复验和 Keeper 前不得合并或关闭。
5. TASK-006 仅在真实模型证据、12 例业务记录和人工计时条件具备后推进；缺测如实留空。
6. 最终全量验收、整理交付说明、暂停 Cron 并通知用户。

## 硬边界
- 只做本地脱敏模拟，不访问真实账号、生产服务或凭证。
- 不修改 Loop Keep 生产或任何无关项目。
- 不用破坏性 Git 命令；卡住保留 WIP。
- Devin 自述不是证据；测试、构建、页面和 Keeper 结果由 Hermes 复核。
- 不把未执行的人工实验/模型调用写成完成。
- 同一工作树同一时刻只允许一个 Devin 写入；启动前检查真实进程与日志。
