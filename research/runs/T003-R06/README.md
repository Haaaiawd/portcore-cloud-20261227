# T003-R06｜04 执行复核 Keeper R3 残余发现修复证据包

## 范围

本包只覆盖 TASK-003 在 `feat/task-003-execution-review` 上的本地脱敏模拟修复：FND-012 人工分流来源角色边界、FND-013 重审/未决期间安全独立询价恢复。未合入 main、未关闭 TASK-003、未改 TASK-004/005 工作树；没有真实账号、生产服务、真实业务回执、真实模型调用或人工计时实验。T003-R01/R02/R03/R04/R05 均未改写。

## 修复语义

- H01/H02/H03 来源匹配从无边界子串正则改为**规范化后的完整来源标签精确别名匹配**：NFKC 规范化、去首尾空白、英文小写、标点/符号折叠为单个空白后，必须完整等于该确认项的责任方别名。这样不是针对 `shipper` 打特例；否定、复合、跨角色或无关文本因为不再是完整责任方标签而统一拒绝。
- H01 当前接受的别名为 `船公司`、`船司`、`carrier`、`shipping company`、`shipping line`、`ocean carrier`；H02 为 `码头`、`场站`、`terminal`、`container terminal`、`port terminal`、`terminal operator`、`yard`、`container yard`；H03 为 `车队`、`堆场`、`trucking company`、`trucker`、`haulier`、`haulage company`、`depot`、`container depot`。
- `shipper`、`consignor`、`托运人`、`发货人`、`非船公司`、`not carrier`、`shipping agent`、`船代`、`carrier shipper`、`terminal carrier`、`码头船公司` 等不能取得 H01 证据资格；同类否定/复合形状也不能取得 H02/H03 证据资格。
- 受影响 execute 的人工签认当前性检查保持开启：确认后箱况变化、矛盾权威回复、同号异文更正仍要求重审，重审后的新显式确认才可恢复执行。
- `type='prepare'` 且严格为 `operation='QUOTE_INQUIRY'`、`scope=['QUOTE']` 的独立询价不依赖人工分流签认；这符合 docs/Human-Checks.md 的“待核实/手续待核时可继续查单和询价”和 ocean capability 的“事实冲突时暂停受影响操作，独立询价继续”。prepare 的 `checks.manual` 因此为 `not-required`。白名单未扩大：近似 operation、空 scope、携带执行 scope 或当前执行 operation 仍拒绝；execute 未放开。

## TDD 红绿记录

- 修复前 `node --experimental-strip-types --test test/execution.test.mjs`：`red-execution.txt`，exit 1，88 例中 84 过、4 失败。失败项为 carrier 来源边界、H02/H03 同类边界、重审期间 QUOTE prepare、人工未决期间 QUOTE prepare。
- 修复前原 Keeper R3 探针：`red-keeper-r3-boundary-probe.json`，9/11，exit 1；失败项与 CHK-008 一致。
- 修复后同一执行测试文件 88/88，见 `green-execution.txt`；完整 `npm-test.txt` 为 119/119。修复后原 Keeper R3 探针 `keeper-r3-boundary-probe.json` 为 11/11，exit 0。

## 实测命令与结果

命令原文见 `commands.txt`，对应 exit 文件与输出均在本目录。

- `npm test`：exit 0，119/119；见 `npm-test.txt` / `npm-test.exit`。
- `npm run build`：exit 0；见 `npm-build.txt` / `npm-build.exit`。
- `python3 test/policy.py`：exit 0，输出 `31 tables, 124 simulated tests, incomplete, invalid ZIP, digest, A5 and baseline OK`；见 `policy.txt`。
- `node --experimental-strip-types eval/gates.mjs`：exit 0，输出 `04 | false allows 0/9 | valid allows 3/3`；见 `gates.txt`。`execution-cases.json` 是该命令真实生成的 `eval/gates-result.json` 副本，二者 SHA-256 均为 `aabd6eff43611251e702fdbcab4df69b4e3d3c259142af523ab9ab267690a7ab`；逐案 expected/actual 摘录见 `expected-actual.csv`。
- `python3 test/view.py research/runs/T003-R06/artifacts/view-1440.png research/runs/T003-R06/artifacts/view-390.png research/runs/T003-R06/artifacts/browser-export.json`：exit 0，输出 1440/1024/390 OK；导出实测 manual=2、receipts=4、末次 path=[false,true]、result=04。截图在 `artifacts/`。
- `node test/screen.mjs`：exit 0，输出 `Screen logic OK, simulated DOM`；见 `screen.txt`。
- `node tools/review.mjs`：exit 0，输出 `本轮仅允许 TASK-003`；见 `task-gate.txt`。
- 原 Keeper R3 11 例探针原样复跑：exit 0，11/11；探针副本 `keeper-r3-boundary-probe.mjs` 与外部源文件哈希一致，见 `probe-sha256.txt`。
- R05 `regression-probe.mjs`：exit 0，14/14；见 `r05-regression-probe.json`。
- R04 `replay-check.mjs`：exit 0，12/12；见 `r04-replay-check.json`。
- R04 `independent-probe-r2.mjs`：exit 0，8/8；见 `r04-independent-probe-r2.json`。
- R03 `logic-probe.mjs`：exit 0，6/6；见 `r03-logic-probe.json`。

## 旧探针冲突的真实复跑结果

- Keeper R2 旧 40 例 `independent-boundary-probe.mjs` 原样复跑：exit 1，39/40；见 `r02-independent-boundary-probe.json`。唯一失败仍是 `legacy receipt missing payload degrades to explicit conflict`，错误为 `BAD_INPUT: execution event 缺少请求 payload，不能写入新 receipt`。该探针用 `recordExecution` 新写无 payload receipt，与 FND-011 的写入端拒绝要求直接冲突；未放宽写入门凑 40/40。
- R03 旧 `independent-probe.mjs` 原样复跑：exit 1，5/7；见 `r03-independent-probe.json`。两个失败均先在 `recordExecution` 新写无 payload receipt 时被正确拒绝；其中跨版本用例还保留 Keeper 已判定过时的旧幂等预期。当前语义由 R04 independent 8/8、R05 regression 14/14、Keeper R3 11/11 与 npm test 固定回归覆盖。

## artifact 与限制

- `manifest.json` 记录本包关键 artifact 的 SHA-256 与字节数；`probe-sha256.txt` 记录外部 Keeper 探针源文件与本包副本哈希；`verification-environment.txt` 记录分支、HEAD、运行时版本和备份哈希；`source-test.diff` 是本轮源码/测试差异。
- `.skeinn/state.json` 未手工改写，SHA-256 为 `344c4ca2f9f65d278e52d5ec026eef314243fe5a8430c563944c39dd17171193`，与 R4 物理备份一致；其中 CHK-008 checkpoint 原样保留并随修复提交。
- 未验边界：并发在途提交、数据库事务、真实业务回执来源认证、真实账号、生产服务、真实模型、人工计时实验、真实企业来源命名全集。别名表是当前本地模拟合同中的显式责任方词表，不声称覆盖全部现实业务命名。本 README 是实现者自述，不是 Keeper 最终验收。
