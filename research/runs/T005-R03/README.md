# T005-R03 stale 边界与失约重评结案前置修复证据

## 范围

本目录只记录 PortCore TASK-005 R3 在 `/home/haa/sites/portcore-task005-r2` 的本地脱敏模拟证据。修复对象是 Keeper R2 的 FND-014 / TASK005-R2-B02-EDGE，以及父级独立复现的“明确失约未重评却可结案”缺陷。未访问真实账号、生产服务或凭证；未改其他 worktree、main、`.skeinn/`、Cron/systemd/Caddy/DNS；未 push。修改前源码与测试已物理备份到 `/home/haa/.hermes/profiles/worker/cache/scratch/portcore-task005-r3-backup-20261226/`。

产品改动最小范围为 `src/core.ts`、`src/flow.ts`；回归测试在 `test/flow.test.mjs`。`src/case.html` 无需改动：结案表单已经展示 `closeCase` 返回的阻断原因，`build.mjs` 原有接线会把更新后的 core/flow 打入单文件产物。

## 〔实测〕红绿对照

原始输出未改断言、未改探针，仅重定向到本目录。

| 项 | R2/旧实现红证据 | R3/新实现绿证据 |
|---|---:|---:|
| Keeper R2 26 项负向边界探针 | 24/26 pass、2 fail；失败为“迟到首条同阶段支持实际证据”和“等时支持证据”，见 `red/keeper-r2-negative-red.*` | 26/26 pass、0 fail，见 `green/keeper-r2-negative-green.*` |
| 新增 flow 回归测试 | 16 项中 13 pass、3 fail；三个新测试全红，见 `red/flow-regression-red.*`；另用备份旧实现原样跑当前测试文件同样 13/16、目标 3 项全红，见 `red/flow-regression-current-tests-against-backup.*` | 16/16 pass，见 `green/flow-regression-green.*` |
| 父级 close probe | closeDecision `allowed=true`，未重评仍进入 `CLOSED`，见 `red/parent-close-red.*` | closeDecision `allowed=false`、原因含“确认失约后需重评后续方案”，仍 `stage=05/closed=false`，见 `green/parent-close-green.*` |

## 〔实测〕自动化门禁

| 命令 | 实测结果 | 原始输出 |
|---|---|---|
| `npm test` | 135/135 pass, exit 0 | `logs/npm-test.*` |
| `node --experimental-strip-types --test test/flow.test.mjs` | 16/16 pass, exit 0 | `logs/flow-test.*` |
| `npm run build` | exit 0；`dist/Case.html` 512147 bytes，SHA-256 `76cfdb2f96ae24c276428a43bb07021af3f37f0c9c9ddeecdea1575accd170a1` | `logs/npm-run-build.*`、`logs/dist-case.sha256` |
| `python3 test/flow.py` | `OK 5 pages...` / `OK one agent...`，exit 0 | `logs/python-flow.*` |
| `python3 test/policy.py` | `31 tables, 124 simulated tests... OK`，exit 0 | `logs/policy.*` |
| `node --experimental-strip-types eval/gates.mjs` | `04 \| false allows 0/9 \| valid allows 3/3`，exit 0 | `logs/gates.*` |
| `python3 test/view.py` | 1440/1024/390 均 OK，exit 0 | `logs/view.*` |
| `node test/screen.mjs` | `Screen logic OK, simulated DOM`，exit 0 | `logs/screen.*` |
| `node tools/review.mjs` | exit 0，但仍输出 `本轮仅允许 TASK-003`；这是共享账本现状，本单未改 `.skeinn/` | `logs/review.*` |

## 〔实测〕Keeper/父级探针复跑

探针文件哈希在 `probe-sha256.txt`。全部原样执行，未改断言。

- Keeper R1 主探针 `keeper-probes.mjs`：23/23 pass，见 `green/keeper-probes.*`。
- Keeper R1 round2：exit 0；空/伪造证据拒绝、dueAt 校验、失约后 CONNECT 仍重评等输出保持，见 `green/keeper-probes-round2.*`。
- Keeper R1 stale close：close 仍拒绝且原因含“需重审”，见 `green/keeper-probe-stale-close.*`。
- Keeper R1 inherited detail：shipper 冒充证据拒绝、prepare 允许、execute 因重审拒绝，见 `green/keeper-probe-inherited-detail.*`。
- Keeper R2 negative probes：26/26 pass，见 `green/keeper-r2-negative-green.*`。
- 父级 close probe：未重评 close 拒绝，见 `green/parent-close-green.*`。

## 〔实测〕真实浏览器、HTTP 与 DOM/export 一致性

使用本树 `node serve.mjs` 在 `127.0.0.1:4173` 提供最终 `dist/Case.html`。HTTP 响应体与文件 byte/SHA-256 完全一致：512147 bytes，SHA-256 `76cfdb2f96ae24c276428a43bb07021af3f37f0c9c9ddeecdea1575accd170a1`，见 `logs/served-sha256.txt`、`logs/served-bytes.txt`、`logs/served-cmp.exit`。验证后服务已停止，curl exit 7 且无监听，见 `logs/server-stop.txt`。

真实 Chromium/Playwright：`browser flow OK 58 assertions 27 snapshots`，见 `logs/browser-flow.stdout` 与 `browser/browser-log.json`。独立解析 `browser/browser-summary.json`：58/58 assertions pass、27 snapshots、`overflowBad=[]`。

DOM/export 一致性实测：

- `browser/export-BK-2436.json` 与 DOM 的非回执动作顺序均为 `manual-route → execution-review → manual-authorization → manual-authorization → execution-review → execution-receipt`。
- `browser/export-BK-2436-stale.json` 中 `manualState=stale`、`nextOwner=客服 · 重审 H01–H03 箱况签认`，blockers 含“需重审”，与页面 R2 行为保持一致。
- `browser/export-BK-2418.json` 最终 `stage=CLOSED/closed=true/nextOwner=已结案`。

## 〔实测〕stale 判定表

机器回放脚本与输出：`probes/stale-matrix.mjs`、`probes/stale-matrix.json`；13/13 pass。正例 6/6 不误置 stale，反例 7/7 仍 stale/reviewRequired。

| 类别 | 场景 | 实测 |
|---|---|---|
| 不误阻塞 | 迟到首条同阶段支持实际证据，`occurredAt` 早于签认 | `stale=false/reviewRequired=false/current=true` |
| 不误阻塞 | 迟到第二份同阶段支持实际证据 | 同上 |
| 不误阻塞 | 同号同文重复重送 | 同上；replay 仍去重 |
| 不误阻塞 | `receivedAt == confirmedAt` 且支持该次结论的 LOADED 参与签认 | 同上，不自我置 stale |
| 不误阻塞 | 迟到的同答案权威回复 | 同上 |
| 不误阻塞 | 与 H01–H03 箱况无关的接驳业务证据 | 同上 |
| 仍阻断 | 签认后改变阶段的 LOADED 新实际证据 | `stale=true/reviewRequired=true/current=false` |
| 仍阻断 | 同阶段但签认后新发生、不能证明是既有历史补证 | 同上 |
| 仍阻断 | 同号异文/更正 | 同上 |
| 仍阻断 | 迟到的权威相反回复 | 同上 |
| 仍阻断 | 等时权威相反结论 | 同上 |
| 仍阻断 | 改变投影的非支持 BOOKED 补证 | 同上 |
| 仍阻断 | 05 签认后改变投影的 DELIVERED 实际证据 | 同上 |

实现边界不是“同阶段一律豁免”或“等时一律豁免”：支持性实际证据必须实际、绑定同箱、来自对应权威角色，并语义支持人工路径中的肯定结论；迟收证据只有 `occurredAt < confirmedAt` 才视为历史补证，`receivedAt == confirmedAt` 的参与证据允许 `occurredAt <= confirmedAt`。若该证据引入同号异文或同时刻异类冲突，仍 stale。旧游标继续只按当时已收到证据判断；新游标按真实后验证据判断。stale 仍阻断执行回执和结案，新的显式有效签认后恢复（由既有 13 项 flow 测试与 Keeper 探针覆盖）。

## 〔实测〕close 状态机

机器回放脚本与输出：`probes/close-matrix.mjs`、`probes/close-matrix.json`；5/5 pass。

1. `05 + reassessmentRequired=true` 时，`closeCase` 必须 `allowed=false` 并返回原因“确认失约后需重评后续方案”；该次 close 只落为拒绝记录，不进入 CLOSED。
2. 被拒绝的 close 不会因为后来补 `reassess` 隐式生效；仍需重新发起 close。
3. 时间不早于失约 `receivedAt` 的显式 `reassess` 清除重评义务后，签收凭证与费用授权齐全时 close 才允许并进入 CLOSED。
4. 早于失约接收时间的 reassess 不清除该前置条件。
5. CLOSED 后的 reassess 不被解释为撤销结案；状态仍 CLOSED。若未来允许结案后补重评并改变状态，必须另设显式状态和原因，本单未引入该路径。

## 〔代码核过〕

- `src/core.ts`：stale 判定仍先检查同号异文、权威相反答案、等时相反结论和投影变化；新增的只是“可证明支持原签认的历史/等时证据”豁免，并保留冲突引入时 stale。未改证据绑定、角色、箱号、合法路径校验。
- `src/flow.ts`：`closeCase` 增加 `tracking.reassessmentRequired` 前置条件；结案仍只由 `allowed=true` 的 `manual-close` 动作形成，拒绝记录不会结案。
- `test/flow.test.mjs`：新增三条回归测试，覆盖上述两个 stale 正/反边界和失约重评结案前置。
- 未修改 `.skeinn/`；工作树中预先存在的 `.skeinn/state.json` Keeper checkpoint 修改未纳入提交。

## 〔未验〕

- 真人走查未执行；18 次人工计时未执行。本目录所有浏览器与自动化耗时均不是人工耗时，也未冒充真人走查。
- 独立 Keeper/Hermes 对 R3 的最终复审尚未执行；这里只原样复跑了 Keeper/父级探针。
- 真实模型、真实外部业务系统、生产服务、远程账号与凭证均未验证。
- 自由文本内容的语义矛盾不做 NLP 判定；机器只识别同号异文、同刻异类冲突、权威相反答案和阶段投影变化。
- `node tools/review.mjs` exit 0 但输出仍为 `本轮仅允许 TASK-003`；这不是 R3 产品测试失败，而是共享阶段账本未授权/未更新。
