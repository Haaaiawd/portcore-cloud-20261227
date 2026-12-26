# T003-R01｜04 方案与授权复核证据包

## 范围

本包只覆盖 TASK-003 的本地脱敏模拟：`reviewExecution(snapshot, request)`、逐票授权、报价/舱位/许可/人工分流分列复核、幂等重复提交、补证后恢复，以及既有案件页浏览器导出链路。没有真实账号、生产服务、真实模型调用或人工走查结论。

## 输入

- 逐票执行复核输入由 `test/execution-fixture.mjs` 生成：案件与箱况候选来自 `fixtures/replay-seed.json` 经 `replay`，人工路径来自 `reviewRoute`；授权、报价、许可和办理回执均为脱敏模拟。
- 固定 12 行输入、预期、实际、拒绝原因和缺失证据完整保存于 `execution-cases.json`；摘要为 `expected-actual.csv`。
- 浏览器导出输入为现有 `dist/Case.html` 与 `fixtures/cases.json`，由 `python3 test/view.py` 在 1440、1024、390 宽度驱动 Chromium。

## 预期与实际

- 先写 `test/execution.test.mjs` 后首次运行失败，失败原因是 `src/core.ts` 尚未导出 `reviewExecution` / `recordExecution`；原始输出在 `red-test.txt`。
- 实现后 `npm-test.txt`：64/64 通过，exit 0。新增 33 条执行复核断言覆盖同箱两票仅一票同意、只同意船期、费用待定、改价/方案/承担方/币种/范围/交期变化、许可缺失、查验、放行、候补、重复提交、补证恢复、人工未确认、候选误当确认、否定结论缺证据、超时/含糊/拒绝、报价币种缺失、拒绝/部分回复缺原文、错误票号、伪造分流证据及客户端计数字段拒绝。
- `gates.txt`：`04 | false allows 0/9 | valid allows 3/3`，exit 0。`execution-cases.json` 中每行含 `input.snapshot`、`input.request`、`expected`、`actual`、`reasons`、`missingEvidence`、`operationId` 和分列 `checks`。
- `policy.txt`：`31 tables, 124 simulated tests, incomplete, invalid ZIP, digest, A5 and baseline OK`，exit 0。
- `view.txt` 与 `view-export.txt`：1440/1024/390 均 OK，exit 0。导出证据不是由 `npm test` 代替；它来自 `python3 test/view.py` 内 Playwright 的 `page.expect_download()` 浏览器导出路径。`view-export` 额外将 1440 宽度导出的 JSON 保存为 `artifacts/browser-export.json`，其中 `manual=2`、`receipts=4`，末次人工路径为 `[false,true]` / `04`。
- `screen.txt`：`Screen logic OK, simulated DOM`，exit 0。
- `npm-build.txt`：exit 0。`artifacts/case-hash-before.txt` 与 `artifacts/case-hash-after.txt` 的 SHA-256 均为 `e0177350fca7558e1fa73b84514f4889950235d935895d3146584bbce8ddf433`，说明本次源码变更未改变 `dist/Case.html` 的确定性产物。

## 文件

- `manifest.json`：命令退出码和 artifacts 哈希。
- `npm-test.txt`、`npm-build.txt`、`policy.txt`、`gates.txt`、`view.txt`、`screen.txt`、`view-export.txt`：对应命令原始输出。
- `execution-cases.json`：固定门输入、预期、实际和分列检查。
- `expected-actual.csv`：12 行验收摘要。
- `artifacts/browser-export.json`：浏览器真实下载内容；其中 `elapsedMs` 是自动化浏览器界面计时，不是人工绩效数据。
- `artifacts/view-1440.png`、`artifacts/view-390.png`：同一浏览器路径的参考截图。
- `red-test.txt`：实现前失败回归输出。

## 已知边界

- `reviewExecution` 是纯函数，不分配操作号；首个操作号来自实际办理回执，`recordExecution` 只追加模拟办理回执，不调用外部业务系统。并发在途重复提交、多人并发、事务数据库和真实账号不在本阶段。
- 报价到期不使用当前时间自动推断；只处理输入中明确标记的过期状态，符合 `docs/Paper-Plan.md` 对论文扩展边界的说明。
- 客户预算是独立输入。即使用户授权金额等于当前报价，只要当前方案超出快照中的预算仍会暂停；预算调整须由服务端快照显式更新。
- 人工分流证据编号必须存在于 `replay.evidenceIds`；报价、许可、客户原文等商业证据编号在原型中按非空标识检查，是否对应有效业务回执须由上游快照的事件登记保证，本函数不验证外部世界真实性。
- 独立询价准备只允许不覆盖执行范围的动作；真正办理仍要求 H01–H03 人工确认、逐票完整授权、报价/舱位/许可分别通过。
