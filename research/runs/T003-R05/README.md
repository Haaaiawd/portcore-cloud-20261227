# T003-R05｜04 执行复核 Keeper R2 剩余发现修复证据包

## 范围

本包只覆盖 TASK-003 在 `feat/task-003-execution-review` 上的本地脱敏模拟修复：FND-006 剩余的实际阶段回执来源角色、FND-010 人工确认当前性/重审、FND-011 新 receipt 请求 payload 强制。未合入 main、未关闭 TASK-003、未开始 TASK-004；没有真实账号、生产服务、真实业务回执、真实模型调用或人工计时实验。T003-R01/R02/R03/R04 均未改写。

## 修复语义

- H01/H02/H03 的肯定实际阶段回执与 REPLY 一样核对来源角色：H01 只接受船公司/船司，H02 只接受码头/场站，H03 只接受车队/堆场。四条合法人工路径仍保留；否定 REPLY 的来源约束继续生效。
- 人工签认绑定 confirmedAt 时可见的箱况证据集。confirmedAt 之后到达的同号异文更正、权威来源相反回复，或改变 BOOKED/PICKED/GATED/LOADED/DELIVERED 投影与 H01–H03 候选路径的新实际证据，使旧签认失效并要求重审。exact retransmission、确认前已知冲突版本的重送、迟到但只补入既有历史的证据、支持原路径的同阶段证据、与 H01–H03 无关的业务证据不误阻塞。receivedAt 等于 confirmedAt 的证据可参与该次签认；receivedAt 等于 asOf 的证据可见，晚于 asOf 不参与。恢复办理需要重审后的新的显式确认。
- `recordExecution` 对新 receipt 强制要求 `request.operation/scope/billIds` payload；缺失时写入端抛 `BAD_INPUT`。历史快照中已有的 legacy receipt 仍可由 review 读取，并按显式幂等键冲突降级，不会被静默当成成功重复。

## 实测命令与结果

- 修复前 Keeper R2 独立探针：`independent-boundary-probe.before.json`，38/40；失败项为 wrong-source actual stage receipt 与 later stage-changing evidence，和 Keeper R2 一致。
- 修复后同一探针：`independent-boundary-probe.after.json`，39/40，exit 1。原两项阻塞均已通过；唯一失败是 `legacy receipt missing payload degrades to explicit conflict` 在构造历史 receipt 时调用 `recordExecution`，被 FND-011 新写入拒绝 `BAD_INPUT: execution event 缺少请求 payload，不能写入新 receipt`。这不是遗留放行，而是 brief 验收间的直接冲突：同一探针原样使用该写入端构造 legacy，而 FND-011 要求该写入端拒绝缺 payload 新写入。该 payloadless 写入对象没有任何字段能把它与普通新写入区分开，因此接受它就会违反 FND-011；不存在同时满足“原探针 40/40”和“payloadless 新写入拒绝”的语义一致实现。为保持设计语义，未篡改探针、未伪造 40/40；legacy 语义由 `regression-probe.mjs` 用历史快照注入方式单独证明。
- `node --experimental-strip-types research/runs/T003-R05/regression-probe.mjs`：exit 0，14/14；见 `regression-probe.json`。覆盖 H01/H02/H03 肯定回执错来源、确认后 LOADED/PICKED/GATED 更正或回退、倒叙矛盾 LOADED、相反权威回复、无关证据不误阻塞、exact retransmission、等时支持证据、等时矛盾重审、显式重审恢复、新 receipt 缺 payload 拒绝、legacy 显式冲突。
- `npm test`：exit 0，114/114；见 `npm-test.txt` / `npm-test.exit`。
- `npm run build`：exit 0；见 `npm-build.txt` / `npm-build.exit`。
- `python3 test/policy.py`：exit 0，输出 `31 tables, 124 simulated tests, incomplete, invalid ZIP, digest, A5 and baseline OK`；见 `policy.txt`。
- `node --experimental-strip-types eval/gates.mjs`：exit 0，输出 `04 | false allows 0/9 | valid allows 3/3`；见 `gates.txt`。`execution-cases.json` 是该命令真实生成的 `eval/gates-result.json` 副本，二者 SHA-256 均为 `aabd6eff43611251e702fdbcab4df69b4e3d3c259142af523ab9ab267690a7ab`。
- `python3 test/view.py <scratch>/view-1440.png <scratch>/view-390.png <scratch>/browser-export.json`：exit 0，输出 1440/1024/390 OK；导出复制到 `artifacts/browser-export.json`，实测 manual=2、receipts=4、末次 path=[false,true]、result=04。截图在 `artifacts/`。
- `node test/screen.mjs`：exit 0，输出 `Screen logic OK, simulated DOM`；见 `screen.txt`。
- `node tools/review.mjs`：exit 0，输出 `本轮仅允许 TASK-003`；见 `task-gate.txt`。
- 原 Keeper boundary probe：exit 0；见 `boundary-probe.after.json`。baseline allowed=true，额外第四答案、重复证据、无关 E1/E2、跨版本重复写入、prepare 越界与 fabricated permit 仍按 R04 预期拒绝。
- R04 `replay-check.mjs`：exit 0，12/12；R04 `independent-probe-r2.mjs`：exit 0，8/8。
- R03 `logic-probe.mjs`：exit 0，6/6。
- R03 `independent-probe.mjs`：exit 1，5/7；未改写历史探针。两个失败项都先用手工构造的无 payload receipt 调用 `recordExecution`，因此现在被 FND-011 写入端拒绝；其中 `receipt for a different plan version cannot satisfy idempotency` 还包含 Keeper 已判正当过时的旧跨版本幂等预期。修正后的语义由 R04 independent-probe-r2 8/8、本包 regression-probe 14/14 和 npm test 固定回归覆盖。

## TDD 红绿记录

- FND-006 red：`red-fnd-006.txt` exit 1，`positive actual stage receipts must come...` 失败；green：`green-fnd-006.txt`。
- FND-010 red：`red-fnd-010.txt`、`red-fnd-010-backdated.txt`、`red-fnd-010-conflict-duplicate.txt`、`red-fnd-010-retransmitted-contradiction.txt`、`red-fnd-010-equal-conflict.txt` 均为对应行为先失败；green：`green-fnd-010*.txt` 与最终 `npm-test.txt`。
- FND-011 red：`red-fnd-011.txt` exit 1，`new receipts without request payload...` 失败；green：`green-fnd-011.txt`。

## artifact 与限制

`manifest.json` 记录本包关键 artifact 的 SHA-256 与字节数；`probe-sha256.txt` 记录两个外部 Keeper 探针源文件哈希。`.skeinn/state.json` 与 Hermes CHK-007 物理备份 SHA-256 实测一致，均为 `7ea91003bb07bddc954275f375fc5e572bf4ab2f5f5a23ebd53a7ddcfba23d18`，未手工改写。`expected-actual.csv` 由真实生成的 execution-cases 逐行提取。当前证据仍是纯函数、固定输入与本地页面证据；并发在途提交、数据库事务、真实业务回执、真实账号、真实模型、人工计时实验，以及 prepare 是否应在所有箱况重审状态下继续询价，均未在本包验证。本 README 是实现者自述，不是 Keeper 最终验收。
