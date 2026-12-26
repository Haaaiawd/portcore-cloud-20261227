# T003-R04｜04 执行复核 Keeper 边界修复证据包

## 范围

本包只覆盖 TASK-003 CHK-006 后的本地脱敏模拟修复：H01–H03 人工确认结构与语义证据、同一逻辑 requestKey 跨方案版本幂等、prepare 安全边界、可重放证据输入，以及 failed permit 否定结论的证据库绑定。没有真实账号、生产服务、真实模型调用或人工走查结论；T003-R01/R02/R03 均未改写。

## 修复语义

- 人工确认只承认四条合法路径：05=`[true]`、04=`[false,true]`、03=`[false,false,true]`、02=`[false,false,false]`。额外、缺失或越过终止条件的答案都不是合法确认路径。每个回答位置必须有独立 evidenceId；该 ID 必须唯一对应 replay.records 中的实际证据，并且证据类型/来源/答案必须与 H01/H02/H03 的是或否语义匹配。BOOKED/PICKED 等无关记录和重复使用同一证据不能替代人工确认。证据 receivedAt 不得晚于 confirmedAt/asOf，且在箱级快照中必须绑定同一 boxId；候选路径仍不能当确认。
- requestKey 是同一逻辑请求的跨版本幂等键。已存在 receipt 时，同一 operation/scope/billIds 的跨版本重提返回首次 operationId 且不重复办理；同一 key 绑定不同业务 payload 是显式幂等键冲突；缺失 payload 的旧 receipt 不能安全比较，也按显式冲突而非静默 duplicate 处理；不同 requestKey 不会被永久误判为重复。recordExecution 与快照校验都拒绝第二个同 key receipt。
- prepare 只允许白名单中的 `QUOTE_INQUIRY` 且 scope 必须正好是 `['QUOTE']`。`MOVE_BOX_AS_PREPARE`、当前执行操作、携带 `CUSTOMS_CANCEL`/`MOVE_BOX` 等执行范围的 prepare 都拒绝；合法独立询价正例保留。
- 许可证据进入 `evidenceStore`。verified/failed 都必须在快照时间内存在且 permit 与 result 语义匹配；场站许可还须绑定同一 boxId。failed permit 使用编造或语义不符的 evidenceId 时会明确缺少否定依据。
- `execution-cases.json` 是 `node --experimental-strip-types eval/gates.mjs` 的真实输出副本，和 `eval/gates-result.json` 字节一致。每行 `input.snapshot`/`input.request` 是完整输入，可直接调用 `reviewExecution`；`replay-check.mjs` 逐行重放并比较 allowed、reasons、missingEvidence、operationId、duplicate、checks。

## 实测命令

- 修复前原边界探针：`boundary-probe.before.json`，三个 blocking 输入均 allowed=true 或可跨版本写入第二张 receipt；合法 baseline allowed=true。
- 修复后原边界探针：`boundary-probe.after.json`，合法 baseline 仍 allowed=true；额外第四答案、重复证据、无关 E1/E2 均 allowed=false；跨版本同 key review 返回 duplicate=true、operationId=OP-V1，record 抛 `BAD_INPUT: execution event 重复幂等键`；execution-scope prepare allowed=false；fabricated failed permit evidence 明确缺少 `场站许可否定依据`。
- `npm test`：exit 0，99/99 通过；见 `npm-test.txt` / `npm-test.exit`。
- `npm run build`：exit 0；见 `npm-build.txt` / `npm-build.exit`。
- `python3 test/policy.py`：exit 0，输出 `31 tables, 124 simulated tests, incomplete, invalid ZIP, digest, A5 and baseline OK`；见 `policy.txt`。
- `node --experimental-strip-types eval/gates.mjs`：exit 0，输出 `04 | false allows 0/9 | valid allows 3/3`；见 `gates.txt`。
- `python3 test/view.py <scratch>/view-1440.png <scratch>/view-390.png <scratch>/browser-export.json`：exit 0，输出 1440/1024/390 OK；导出复制到 `artifacts/browser-export.json`，实测 manual=2、receipts=4、末次 path=[false,true]、result=04。
- `node test/screen.mjs`：exit 0，输出 `Screen logic OK, simulated DOM`；见 `screen.txt`。
- `node tools/review.mjs`：exit 0，输出 `本轮仅允许 TASK-003`；见 `task-gate.txt`。
- `node --experimental-strip-types research/runs/T003-R04/replay-check.mjs`：exit 0，12/12 直接重放一致；见 `replay-check.txt`。
- 原 `research/runs/T003-R03/logic-probe.mjs`：exit 0，6/6；见 `logic-probe.txt`。
- 原 `research/runs/T003-R03/independent-probe.mjs`：exit 1，6/7；见 `independent-probe.txt`。唯一失败项是旧断言「receipt for a different plan version cannot satisfy idempotency」，它与 FND-007 新验收直接冲突；本包不重写 R03 历史探针，改用 `test/execution.test.mjs` 中跨版本同 key 固定回归和边界探针 after 输出证明新语义。
- 本包新增 `independent-probe-r2.mjs`（不改写 R03 原文件）：exit 0，8/8，显式覆盖跨版本同 key 返回首次 operationId/拒绝第二张 receipt，以及不同 requestKey 不误幂等；见 `independent-probe-r2.txt`。

## artifact 与限制

`manifest.json` 记录本包关键 artifact 的 SHA-256 与字节数。`probe-sha256.txt` 记录原 Keeper 边界探针文件哈希；探针源文件未被修改。本包仍是纯函数、固定输入和本地页面证据；并发在途提交、数据库事务、真实业务回执、真实账号与人工计时实验不在本阶段。当前实现未把报价、舱位、客户授权原文和外部执行回执统一纳入 evidenceStore；这些维度仍按原 TASK-003 快照字段校验，属于本包未扩展边界。
