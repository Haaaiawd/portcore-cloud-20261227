# T005-R01 案件时间线与双入口回放证据

## 范围

本目录记录 PortCore TASK-005 的本地脱敏模拟证据：同一案件时间线串联箱况确认、客户授权、TASK-003 执行复核/办理回执、05 接驳/到港/可提货/送达跟踪、暂停/恢复、失约重评与签收结案。未访问真实账号或生产服务；页面状态仍为浏览器内存演示，刷新后需重新操作。

## 原始输入

- `fixtures/cases.json`：三案模拟回执。BK-2418 覆盖 02→03→04→05 与重复回执；BK-2436 覆盖直接 04 的人工冲突核实；BK-2451 覆盖接驳计划、到期未回和确认失约。
- `fixtures/flow-seeds.json`：各案方案、受影响分提单和许可证据种子。
- `artifact/Case.html`：验收时构建出的单文件页面。

## 自动化核验

汇总日志：`logs/acceptance.log`。

| 命令 | 实测结果 |
|---|---|
| `node --experimental-strip-types --test test/flow.test.mjs` | 7/7 pass |
| `npm test` | 121/121 pass |
| `npm run build` | exit 0 |
| `python3 test/policy.py` | `31 tables, 124 simulated tests, incomplete, invalid ZIP, digest, A5 and baseline OK` |
| `node --experimental-strip-types eval/gates.mjs` | `04 \| false allows 0/9 \| valid allows 3/3` |
| `python3 test/view.py` | `1440 OK`、`1024 OK`、`390 OK` |
| `node test/screen.mjs` | `Screen logic OK, simulated DOM` |
| `node tools/review.mjs` | 输出 `本轮仅允许 TASK-003`；这是共享账本当前状态，本单未改 `.skeinn/` |

## 真实浏览器走查

服务：`node serve.mjs`，地址 `http://127.0.0.1:4173/`。操作脚本 `test/browser-flow.py` 使用 Playwright 控制真实 Chromium；不是纯函数 mock。汇总日志：`logs/browser-run.log`，结构化 DOM/事件序列记录：`browser/browser-log.json`。

实测：`browser flow OK 48 assertions 23 snapshots research/runs/T005-R01/browser`。

已走通并留截图/记录：

1. BK-2418 从 02→03→04→05 回放，旧时点不显示后续事件。
2. BK-2436 直接进入 04：冲突原件保留、人工 H01/H02 确认、未齐授权先阻断、两票授权后复核允许、登记办理回执、补正式装船回执进入 05；切到 BK-2451 再切回后仍保留本案独立时间线，不串案。
3. BK-2451 接驳到期无回执只显示待查证，不新增失约；补到按时接驳回执后继续跟踪。
4. 重新载入 BK-2451：明确失约回执保留为原案异常，重评后阻断解除；暂停、恢复均入时间线，回退游标不显示暂停/恢复。
5. BK-2418 结案先因缺签收凭证/费用授权被拒；补齐客户授权、接驳、到港、可提货、送达、签收凭证后结案。结案后回退游标仍是未结案，导出与最终 DOM 一致。
6. 桌面 1440 与手机 390 均验证 `document.documentElement.scrollWidth <= innerWidth`；手机关键按钮可见，暂停表单可打开。

主要截图：`browser/progress-05-desktop.png`、`browser/direct04-confirmed-desktop.png`、`browser/direct04-enter05-desktop.png`、`browser/connection-overdue-unverified-desktop.png`、`browser/connection-ontime-late-evidence-desktop.png`、`browser/connection-missed-reassessed-desktop.png`、`browser/tracking-resumed-desktop.png`、`browser/closure-complete-desktop.png`、`browser/mobile-390-flow-mobile.png`。

导出样例：`browser/export-BK-2418.json`，保留 `version`、`observations`、`receipts`、`manual`，新增 `flowVersion` 与 `flow` 时间线状态。

## 未执行事项

真人走查和 18 次人工计时未执行，本证据不包含人工耗时；自动化浏览器耗时未冒充人工工时。Hermes/独立 Keeper 尚未复验。
