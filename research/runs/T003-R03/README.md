# T003-R03｜04 方案与授权复核第三轮逻辑收口证据包

## 范围

本包只覆盖 TASK-003 第三修复波次的本地脱敏模拟：受影响分提单完整集合的顺序无关声明、客户授权来源时间、人工确认时间、receipt/correction/restoration 办理事件时间与快照 `asOf` 的绝对时间边界。没有真实账号、生产服务、真实模型调用或人工走查结论；本包不改写 T003-R01/T003-R02。

## 输入与 RED 证据

- 先改 `test/execution.test.mjs` 固化第三轮缺口回归，并把第二轮“顺序错误拒绝”改成“完整集合任意顺序允许”的正例；缺票、空声明、非受影响票、案件外票和重复票号负例保留。
- 首次 `npm test` 为 82 条中 6 条失败，原始输出在 `red-test.txt`，exit 记录为 `red-test.exit`。失败项正是：顺序无关、未来客户授权、未来人工确认、未来事件写入、未来 receipt 读取、未来 correction/restoration 读取。
- 修复后最终 `npm-test.txt`：82/82 通过，exit 0。

## 修复语义

- 共同执行请求的 `billIds` 按集合语义覆盖全部受影响分提单；`['H2','H1']` 与 `['H1','H2']` 都允许。缺任一受影响票、空声明、包含非受影响票、包含案件外票号仍返回可读拒绝并暴露 `全部受影响分提单范围`；重复票号仍是 `BAD_INPUT`。
- `authorization.source.at` 晚于 `snapshot.asOf` 时拒绝，原因是未来回复不能授权过去快照；缺失证据为不晚于快照时间的当前方案版本授权原文。等于快照时间允许。
- `manual.confirmedAt` 晚于 `snapshot.asOf` 时拒绝，未来人工分流不能追溯使用；等于快照时间允许。
- `recordExecution` 对晚于 `snapshot.asOf` 的 receipt/correction/restoration 抛 `BAD_INPUT`；已经含有未来事件的快照不再追加写入。`reviewExecution` 读到未来事件时返回拒绝；未来 receipt 不参与幂等命中，因此不会把未来回执当已办理。等于快照时间允许。历史事件仍只追加、不覆盖。
- 所有时间边界都用 `Date.parse` 的绝对时间比较；测试覆盖同一瞬间的不同时区表示，也覆盖 UTC 文本字典序小于本地快照文本但实际更晚的未来时间。实现不读取当前墙钟。

## 固定门确定性说明

原 7 条独立探针按原字节使用 `2026-12-23T16:20:00+08:00` 的 receipt。第三轮规则要求可记录事件不得晚于快照 `asOf`，因此确定 fixture 的 `asOf` 从 `2026-12-23T16:00:00+08:00` 调整为 `2026-12-23T18:00:00+08:00`，让既有探针中的 16:20 回执成为合法历史；这不是放宽探针，探针文件未改一字。

`eval/gates-result.json` 的输入快照只随上述 fixture 时间变化。逐行对账见 `gates-diff-check.txt`：12 行的 expected、actual、reasons、missingEvidence、operationId、duplicate、checks、pass 全部无变化；固定门仍是 false allows 0/9、valid allows 3/3。

## 实测命令

- `npm test`：exit 0，82/82 通过；见 `npm-test.txt` / `npm-test.exit`。
- `npm run build`：exit 0；见 `npm-build.txt` / `npm-build.exit`。
- `python3 test/policy.py`：exit 0，输出 `31 tables, 124 simulated tests, incomplete, invalid ZIP, digest, A5 and baseline OK`；见 `policy.txt`。
- `node --experimental-strip-types eval/gates.mjs`：exit 0，输出 `04 | false allows 0/9 | valid allows 3/3`；见 `gates.txt`。
- `python3 test/view.py`：exit 0，1440/1024/390 均 OK；见 `view.txt`。
- `node test/screen.mjs`：exit 0，输出 `Screen logic OK, simulated DOM`；见 `screen.txt`。
- 浏览器导出链路由 `python3 test/view.py research/runs/T003-R03/artifacts/view-1440.png research/runs/T003-R03/artifacts/view-390.png research/runs/T003-R03/artifacts/browser-export.json` 实际驱动 Playwright 导出，exit 0；见 `view-export.txt` 与 `artifacts/browser-export.json`。
- Hermes 第三轮逻辑探针按原文件字节复制为 `logic-probe.mjs`，SHA-256 与来源均为 `5bc0a63e8d78b76274219a6fca831f3e9c664c7b20757df8da9582d443a3766a`；实际运行 exit 0，6/6 通过，输出在 `logic-probe.txt`。
- 原 7 条独立探针按原文件字节复制为 `independent-probe.mjs`，SHA-256 与来源均为 `a9a3702ae908d6ec9cc7e3e0f4e99110360d0ba2000c82fe51ab162c266ae649`；实际运行 exit 0，7/7 通过，输出在 `independent-probe.txt`。
- `semantic-spot-check.txt` 额外保存顺序无关、未来授权、未来人工、未来写入拒绝和未来读取拒绝的可读输出。

## artifact 与限制

`manifest.json` 记录关键 artifact 的 SHA-256 与字节数。`artifacts/case-hash-before.txt` 与 `artifacts/case-hash-after.txt` 相同，说明本轮 build 的 `dist/Case.html` 基线未变。`artifacts/browser-export.json` 中 `manual=2`、`receipts=4`，末次人工路径为 `[false,true]`。本包仍是纯函数、固定输入和本地页面证据；并发在途提交、数据库事务、真实业务回执、真实账号与人工计时实验不在本阶段。
