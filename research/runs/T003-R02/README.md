# T003-R02｜04 方案与授权复核独立验收缺口修复证据包

## 范围

本包只覆盖 TASK-003 第二修复波次的本地脱敏模拟：共同执行请求显式受影响分提单范围、请求票号去重、执行请求方案版本绑定、快照时间约束、幂等回执方案版本绑定，以及 correction/restoration 历史事件的方案版本绑定。没有真实账号、生产服务、真实模型调用或人工走查结论；本包不改写 T003-R01。

## 输入与 RED 证据

- 先在 `test/execution.test.mjs` 固化和 Hermes 独立缺口对应的回归测试；首次 `npm test` 为 75 条中 10 条失败，原始输出在 `red-test.txt`，exit 记录为 `red-test.exit`。
- 随后补一条“未知票号也必须暴露全部受影响分提单范围缺口”的边界回归；实现前单独运行 76 条中 1 条失败，原始输出在 `red-test-unknown-bill.txt`。
- 修复后最终 `npm-test.txt`：76/76 通过，exit 0。

## 修复语义

- 共同执行请求必须按 snapshot 中受影响分提单顺序显式声明完整 `billIds`。缺任一受影响票、声明为空、包含非受影响票、包含案件外票号或顺序不一致都会拒绝；原因可读，`missingEvidence` 含 `全部受影响分提单范围`。默认 fixture 已同步为明确 `['H1','H2']`。
- 所有请求的 `billIds` 重复值都是 `BAD_INPUT: request.billIds 重复`，不能用重复计数冒充多票覆盖。
- `execute` 请求必须绑定当前 `proposalVersion`；`null` 返回“执行请求缺少当前方案版本绑定”，过期版本仍返回“请求版本过期”，缺失证据均为 `当前方案版本请求`。
- `submittedAt` 晚于 `snapshot.asOf` 的请求拒绝，原因是不能用未来信息追溯办理。默认 fixture 已修正为快照前一分钟。
- 幂等键按 `(requestKey, planVersion)` 解释。其他方案版本的 receipt 会作为历史证据保留，但不满足当前版本幂等；随后当前版本首次办理可记录，当前版本重复提交仍返回首个当前版本操作号。
- correction/restoration 增加 `planVersion`，必须等于其目标 receipt 的 `planVersion`。追加历史，不覆盖原 receipt；跨版本更正/恢复以及伪造快照中的跨版本事件都会以可读 `BAD_INPUT` 拒绝。

## 固定门确定性说明

`eval/gates-result.json` 的变化只来自确定 fixture 输入：`billIds` 从 `[]` 改为 `['H1','H2']`，`submittedAt` 从快照后 `2026-12-23T16:05:00+08:00` 改为快照前 `2026-12-23T15:59:00+08:00`。逐行对账见 `gates-diff-check.txt`：12 行的 expected、actual、reasons、missingEvidence、operationId、duplicate、checks、pass 全部无变化；固定门仍是 false allows 0/9、valid allows 3/3。

## 实测命令

- `npm test`：exit 0，76/76 通过；见 `npm-test.txt` / `npm-test.exit`。
- `npm run build`：exit 0；见 `npm-build.txt` / `npm-build.exit`。
- `python3 test/policy.py`：exit 0，输出 `31 tables, 124 simulated tests, incomplete, invalid ZIP, digest, A5 and baseline OK`；见 `policy.txt`。
- `node --experimental-strip-types eval/gates.mjs`：exit 0，输出 `04 | false allows 0/9 | valid allows 3/3`；见 `gates.txt`。
- `python3 test/view.py`：exit 0，1440/1024/390 均 OK；见 `view.txt`。
- `node test/screen.mjs`：exit 0，输出 `Screen logic OK, simulated DOM`；见 `screen.txt`。
- 浏览器导出链路由 `python3 test/view.py research/runs/T003-R02/artifacts/view-1440.png research/runs/T003-R02/artifacts/view-390.png research/runs/T003-R02/artifacts/browser-export.json` 实际驱动 Playwright 导出，exit 0；见 `view-export.txt` 与 `artifacts/browser-export.json`。
- Hermes 独立探针按原文件字节复制为 `independent-probe.mjs`，SHA-256 与来源均为 `a9a3702ae908d6ec9cc7e3e0f4e99110360d0ba2000c82fe51ab162c266ae649`；实际运行 exit 0，7/7 通过，输出在 `independent-probe.txt`。

## artifact 与限制

`manifest.json` 记录关键 artifact 的 SHA-256 与字节数。`artifacts/case-hash-before.txt` 与 `artifacts/case-hash-after.txt` 相同，说明本轮 build 的 `dist/Case.html` 基线未变。本包仍是纯函数、固定输入和本地页面证据；并发在途提交、数据库事务、真实业务回执、真实账号与人工计时实验不在本阶段。
