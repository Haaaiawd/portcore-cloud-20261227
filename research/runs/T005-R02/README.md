# T005-R02 失约重评、签认时效与动作顺序修复证据

## 范围

本目录只记录 PortCore TASK-005 R2 在 `/home/haa/sites/portcore-task005-r2` 的本地脱敏模拟证据。修复对象是 Keeper R1 的 TASK005-B01/B02/B03/A01/A02；未访问真实账号、生产服务或凭证，未改 `.skeinn/`、Cron/systemd/Caddy/DNS，未合 main，未关闭任务。页面状态仍为浏览器内存演示，刷新后需重新操作。

## 修复点

- B01：实际 `MISSED` 一旦可见，`CONNECT` 或替代 `CONNECT_PLAN` 只更新接驳事实，不清除 `reassessmentRequired`；只有时间不早于该失约的人工 `reassess` 才清除。原失约回执保留，旧游标仍无未来动作。
- B02：`projectFlow` 输出 `manual.current/stale/reviewRequired` 与 `manualStatus`；阶段证据变化后页面、blockers、nextOwner、导出同步显示签认需重审。执行回执补登记和结案在 stale manual 下拒绝，新的显式有效确认后恢复。旧游标仍显示当时有效签认。
- B03：同一游标时间的人工动作用真实追加顺序作为稳定 tie-break；回执与动作同时间仍先回执后动作；DOM 与导出顺序一致。
- A01：`confirmRoute` 复用 core 证据语义校验，空、伪造、重复、错角色、错箱、错问题/答案、确认后才收到的证据均拒绝且不落账；合法冲突证据和四条人工路径仍通过。
- A02：`CONNECT_PLAN` 必须带显式有效带时区 `payload.dueAt`，缺失/非法返回 `BAD_INPUT`，不再回退到 `occurredAt/receivedAt`；收到时已过期仍可正当投影为 `overdue-unverified`。

## 修复前基线与红测

- 基线 `node --experimental-strip-types --test test/flow.test.mjs`：7/7 pass，见 `baseline/flow-test.txt`。
- 基线 `npm test`：126/126 pass，见 `baseline/npm-test.txt`。
- 基线 Keeper 主探针：23 项中 21 pass、2 fail，失败项为“失约后 CONNECT 仍需重评”和“签认后阶段变化需重审”，见 `baseline/keeper-probes.json`。
- 新增 5 条 R2 行为测试修复前为红：总 13 项中 8 pass、5 fail，见 `logs/red-flow-test.txt`。

## 修复后自动化门禁

原始输出均在 `logs/`。

| 命令 | 实测结果 |
|---|---|
| `node --experimental-strip-types --test test/flow.test.mjs` | 13/13 pass, exit 0 |
| `npm test` | 132/132 pass, exit 0 |
| `npm run build` | exit 0；`dist/Case.html` SHA-256 `e91ef766de39672c99d91896f67a4350d20c6423738fe290262a40276c2e4b69` |
| `python3 test/policy.py` | `31 tables, 124 simulated tests, incomplete, invalid ZIP, digest, A5 and baseline OK`, exit 0 |
| `node --experimental-strip-types eval/gates.mjs` | `04 \| false allows 0/9 \| valid allows 3/3`, exit 0 |
| `python3 test/view.py` | `1440 OK`、`1024 OK`、`390 OK`, exit 0 |
| `node test/screen.mjs` | `Screen logic OK, simulated DOM`, exit 0 |
| `node tools/review.mjs` | exit 0，但输出 `本轮仅允许 TASK-003`；这是共享账本当前状态，本单未改 `.skeinn/` |

## Keeper 探针复跑

Keeper 原始脚本未改；复跑副本在 `/home/haa/.hermes/profiles/worker/cache/scratch/portcore-task005-r2-probes/`，只把 import 路径改到本 worktree。副本哈希见 `probes/probe-sha256.txt`。

结果汇总见 `probes/comparison.json`：

- 主探针：修复前 21/23，修复后 23/23。
- 空 `evidenceIds`：修复前 accepted=true；修复后 accepted=false 且未保存 manual action。
- 伪造 evidence id：修复前 accepted=true；修复后 accepted=false 且未保存 manual action。
- `CONNECT_PLAN` 缺 `dueAt`：修复前静默用接收时间投影；修复后 `BAD_INPUT: CONNECT_PLAN dueAt`。
- `MISSED` 后补 `CONNECT`：修复前 `exception=null/reassessmentRequired=false`；修复后 `exception.eventId=M1/reassessmentRequired=true/missedRows=1`。
- stale manual 结案：修复前 close allowed 且 CLOSED；修复后 close denied、仍为 05，原因含“需重审”。
- 继承 R4：shipper 冒充船公司证据仍拒绝；重审期间安全 `QUOTE_INQUIRY` prepare allowed；execute 仍因人工重审阻断，见 `probes/inherited-detail.json`。

## 真实浏览器验证

4173 未触碰。R2 使用独立临时静态服务 `127.0.0.1:4187`，root 内容为本树 `dist/Case.html`；PID、端口、响应体哈希见 `logs/static-server.pid`、`logs/served-curl.txt`、`logs/served-sha256.txt`。响应体 SHA-256 与 `dist/Case.html` 相同：`e91ef766de39672c99d91896f67a4350d20c6423738fe290262a40276c2e4b69`。验证后已停止该服务，见 `logs/static-server-stop.txt`。

Playwright 真实 Chromium 记录：`browser/browser-log.json`；最终输出 `browser flow OK 58 assertions 27 snapshots research/runs/T005-R02/browser`，见 `logs/browser-flow-final.out`。58/58 断言通过，27 个快照全部 `scrollWidth <= innerWidth`。

覆盖路径：

1. BK-2418 02→03→04→05 回放与旧游标隔离。
2. BK-2436 direct 04：冲突原件保留，人工确认、授权、复核、办理回执同游标顺序为 `manual-route → execution-review → manual-authorization → manual-authorization → execution-review → execution-receipt`；DOM 与 `browser/export-BK-2436.json` 一致。
3. 补正式装船回执后进入 05，同时 manual 04 显示 `需重审`；`browser/export-BK-2436-stale.json` 中 `manual.current=false`、`manual.stale=true`、`manualStatus.reviewRequired=true`，blockers/nextOwner 与页面一致。
4. stale manual 下结案被拒绝；显式重审确认后 manual 恢复当前，签收与费用授权齐全时结案成功。
5. BK-2451 到期无回执只待查证，不新增失约；迟到按时证据继续跟踪。
6. 明确失约后补 `CONNECT` 与替代 `CONNECT_PLAN` 均不清除重评义务；人工重评后清除且原失约仍在时间线。
7. 暂停/恢复入时间线，旧游标不泄露；签收结案先缺证拒绝、补齐后结案，导出 `browser/export-BK-2418.json` 与最终 DOM 一致。
8. 桌面 1440 与手机 390 无横向溢出，手机关键按钮可见且暂停表单可打开。

首轮浏览器脚本曾按旧默认路径重写部分 R01 快照；新产物已备份到 `/home/haa/.hermes/profiles/worker/cache/scratch/portcore-task005-r2-browser-first-pass/`，R01 文件已从原暂存内容恢复，最终 `git status` 中 R01 不再存在 unstaged diff。

## 主要文件

- `artifact/Case.html`：本轮最终单文件产物，哈希同 `dist/Case.html`。
- `baseline/`：修复前测试和 Keeper 探针。
- `probes/`：修复后探针与 before/after 对照。
- `browser/`：最终浏览器 DOM 记录、截图和导出。
- `logs/`：门禁、服务、红测和浏览器原始输出。
- `manifest.json`：本目录最终交付文件哈希清单。

## 未执行/未验证

真人走查和 18 次人工计时未执行，本证据不包含人工耗时；自动化浏览器耗时未冒充人工工时。独立 Keeper/Hermes 复验尚未执行。`node tools/review.mjs` 虽 exit 0，但共享账本仍输出“本轮仅允许 TASK-003”，本单按约束未修改 `.skeinn/`。
