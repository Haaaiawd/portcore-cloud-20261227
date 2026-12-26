# T005-R04 确认后同号异文首达失效修复证据

## 范围

本目录只记录 PortCore TASK-005 R4 在 `/home/haa/sites/portcore-task005-r2` 的本地脱敏模拟证据。修复对象是 Keeper R3 / CHK-010 / FND-015 实证的“04 已签认后，同一权威回执号的第一版和异文版本才首次到达，却不使旧签认失效”的 blocking 缺陷。未访问真实账号、生产服务或凭证；未改其他 worktree、main、`.skeinn/`、Cron/systemd/Caddy/DNS；未 push。修改前源码与测试已物理备份到 `/home/haa/.hermes/profiles/worker/cache/scratch/portcore-task005-r4-backup-20261226/`。

产品改动最小范围为 `src/core.ts`；回归测试在 `test/flow.test.mjs`；`src/flow.ts`、`src/case.html`、`build.mjs` 无产品代码改动。`dist/Case.html` 是由原有 `npm run build` 重新生成的单文件产物。工作树中预先存在的 `.skeinn/state.json` Keeper checkpoint 修改未纳入本证据，也不得纳入提交。

## 〔实测〕Keeper R3 原始失败证据原样保存

修复前先把 Keeper R3 的失败探针、stdout、stderr、exit 原样复制到 `keeper-r3-original/`；复制件哈希见 `keeper-r3-original/SHA256SUMS` 与本目录 `manifest.json`。

- 原 Keeper R3 加强矩阵 exit 1，`observedGap=true`：`divergentVersionsFirstArriveAfterConfirmation` 与 `divergentCorrectionArrivingStrictlyLaterAfterConfirmation` 均为 `current=true/stale=false/reviewRequired=false/blockers=[]`，且在两票授权下 `executionReview.allowed=true`；见 `keeper-r3-original/keeper-r3-n5-exploit-matrix.stdout`。
- 原 Keeper R3 独立 7 项探针为 6/7，唯一失败是 `R3-N5 same-id divergent authoritative reply versions first arriving after confirmation require review`；见 `keeper-r3-original/keeper-r3-novel.stdout`。
- 原矩阵中的 `identicalPostConfirmationRetransmission` 控制例为 `current=true/stale=false`；其 `executionReview.allowed=false` 是该探针未建立 H1/H2 客户授权的既有基线，manual 检查为 pass，不是 R4 回归。

## 〔实测〕修复机制与四对照回归

契约依据是 `.skeinn/design/replay.md:59`：确认后到达的同一回执重送不触发重签，但同号异文更正使旧签认失效并要求重审受影响路径。

旧实现只在 `manualConfirmationStale` 中把确认后的记录同“确认前依据/等时参与依据”的同号正文集合比较；若某回执号在确认前完全不存在，就没有 basis 可比，因此该号确认后首次到达的多个异文版本彼此之间的分歧被漏掉。R4 在 `src/core.ts:457-469` 增加 `postConfirmationBodies`：对等时/更晚到达且与人工路径相关的证据，按同一证据键收集确认后正文版本；若该号确认前已存在，则任何确认后新版本只要不在确认前版本集合内即 stale；若该号确认前不存在，则确认后同号出现两个及以上不同正文版本即 stale。完全相同重送只产生一个正文版本，不 stale。无法证明完全相同的更正按保守拒绝进入人工重审。

新增回归测试 `test/flow.test.mjs:493-570` 一条测试内固化四个对照，并验证恢复路径：

| 对照场景 | R4 实测 |
|---|---|
| 确认后同刻同号异文首达 | `stale=true/reviewRequired=true/current=false`，conflicts>=2，blocker 含“重审”，执行审核 `allowed=false/checks.manual=fail`；在签收凭证与费用授权齐备时结案仍 `allowed=false` 且原因含“重审” |
| 确认后严格更晚同号异文首达 | 同上 |
| 确认前已有同号版本，确认后异文更正 | 同上；该行为在 R3 已正确，R4 保持 |
| 确认后同号完全相同重送 | `stale=false/reviewRequired=false/current=true/conflicts=0`；在两票授权下执行审核 `allowed=true` |
| 异文后恢复办理 | 必须形成新的显式 `MANUAL-04-AFTER-DIVERGENT` 签认；新签认后 `state=current` 且执行审核允许 |

## 〔实测〕红绿对照

原始输出未改断言、未改探针，仅重定向到本目录。

| 项 | 旧实现红证据 | R4 绿证据 |
|---|---:|---:|
| scratch Git archive 重建 `b1ef816`，overlay 当前最终回归测试文件 | exit 1，17 项中 16 pass/1 fail，唯一失败为新增同号异文回归；archive/current 源与测试 SHA 对照见 `red/archive-sha256.txt`，输出见 `red/flow-regression-old-b1ef816.*` | 同一最终测试文件在 R4 工作树 exit 0，17/17 pass；见 `green/flow-regression-green.*` |

红对照失败点是新增测试内的第一组“确认后同刻异文首达”：`manualStatus.stale` 实际 false、预期 true，见 `red/flow-regression-old-b1ef816.stdout`。

## 〔实测〕自动化门禁

| 命令 | 实测结果 | 原始输出 |
|---|---|---|
| `npm test` | 136/136 pass, exit 0 | `logs/npm-test.*` |
| `node --experimental-strip-types --test test/flow.test.mjs` | 17/17 pass, exit 0 | `logs/flow-test.*` |
| `npm run build` | exit 0；`dist/Case.html` 512494 bytes，SHA-256 `a5df214f1f93523d5df80f09d402b1c76e36f8e135fd5c436d5c79c9a07f73b7` | `logs/npm-run-build.*`、`logs/dist-case.sha256`、`logs/dist-case.bytes` |
| `python3 test/flow.py` | `OK 5 pages...` / `OK one agent...`，exit 0 | `logs/python-flow.*` |
| `python3 test/policy.py` | `31 tables, 124 simulated tests... OK`，exit 0 | `logs/policy.*` |
| `node --experimental-strip-types eval/gates.mjs` | `04 | false allows 0/9 | valid allows 3/3`，exit 0 | `logs/gates.*` |
| `python3 test/view.py` | 1440/1024/390 均 OK，exit 0 | `logs/view.*` |
| `node test/screen.mjs` | `Screen logic OK, simulated DOM`，exit 0 | `logs/screen.*` |
| `node tools/review.mjs` | exit 0，但仍输出 `本轮仅允许 TASK-003`；这是共享账本现状，本单未改 `.skeinn/` | `logs/review.*` |

最终产物复制为 `artifact/Case.html`。

## 〔实测〕Keeper/父级探针原样复跑

探针文件哈希见 `probe-sha256.txt`。全部原样执行，未改断言。

- Keeper R3 加强矩阵：exit 0，`observedGap=false`；见 `probes/keeper-r3-n5-exploit-matrix.stdout`。
  - `divergentVersionsFirstArriveAfterConfirmation`：`stale=true/reviewRequired=true/current=false`，conflicts 2，blocker 含“箱况回执冲突”和“需重审”，执行审核 `allowed=false/checks.manual=fail`。
  - `divergentCorrectionArrivingStrictlyLaterAfterConfirmation`：同上。
  - `divergentCorrectionOfPreConfirmationVersion`：仍 stale/reviewRequired，保持 R3 正确行为；该探针未建授权，因此执行审核同时有 authorization fail。
  - `identicalPostConfirmationRetransmission`：仍 `current=true/stale=false/reviewRequired=false/conflicts=[]/blockers=[]`；其 `allowed=false` 仅因该控制例未建 H1/H2 客户授权，`checks.manual=pass`。
- Keeper R3 独立 7 项探针：7/7 pass、0 fail，N5 已 pass；见 `probes/keeper-r3-novel.stdout`。
- Keeper R1 主探针：23/23 pass；见 `probes/keeper-r1-main.stdout`。
- Keeper R1 round2：exit 0；见 `probes/keeper-r1-round2.*`。
- Keeper R1 stale-close：exit 0，失稳签认仍阻断结案；见 `probes/keeper-r1-stale-close.*`。
- Keeper R1 inherited detail：exit 0；见 `probes/keeper-r1-inherited-detail.*`。
- Keeper R2 negative probes：26/26 pass；见 `probes/keeper-r2-negative.stdout`。
- R3 stale matrix：13/13 pass；见 `probes/r3-stale-matrix.stdout`。
- R3 close matrix：5/5 pass；见 `probes/r3-close-matrix.stdout`。

## 〔实测〕真实浏览器、HTTP 与同号异文可见/阻断

浏览器验证只使用独立 `127.0.0.1:4199`，未触碰 4198/4173；`browser/ports-before.txt` 与 `browser/ports-after.txt` 均为空。服务脚本 `browser/serve4199.mjs` 从最终 `dist/Case.html` 读字节并返回；验证后服务已停止。

HTTP 响应体与最终 dist 完全一致：

- dist：512494 bytes，SHA-256 `a5df214f1f93523d5df80f09d402b1c76e36f8e135fd5c436d5c79c9a07f73b7`
- HTTP body：512494 bytes，SHA-256 `a5df214f1f93523d5df80f09d402b1c76e36f8e135fd5c436d5c79c9a07f73b7`
- `cmp` exit 0；见 `browser/served-sha256.txt`、`browser/served-bytes.txt`、`browser/served-cmp.exit`、`browser/http-body.html`

真实 Chromium/Playwright 三组结果：

1. 原项目回归浏览器脚本：exit 0，58/58 assertions，27 snapshots，`overflowBad=[]`；覆盖 04→05、确认失约→重评→签收→结案、stale 导出、移动 390 宽度。见 `browser/regression-browser.*`、`browser/regression/browser-log.json`、`browser/regression/browser-summary.json`、截图与三个 export JSON。
2. Keeper R3 独立浏览器探针原样复跑：exit 0，31/31 assertions，13 snapshots，`overflowBad=[]`；直接覆盖 evidenced 04→05 和 missed→reassess→sign→close 链路。脚本复制为 `browser/independent-browser.py`，输出在 `browser/independent/`。
3. 本单新增同号异文浏览器探针：exit 0，17/17 assertions，2 snapshots，`overflowBad=[]`；见 `browser/sameid-browser.*`、`browser/sameid-divergent-browser.py`、`browser/sameid/sameid-browser-log.json`、`browser/sameid/export-BK-2436-sameid-divergent.json`、两张截图。

同号异文浏览器探针先在 UI 完成 BK-2436 04 签认与两票授权，再注入确认后同号 `H01-POST-DIVERGENT-UI` 的两个异文权威版本。实测断言包括：核心投影 stale；两个版本均进入 conflicts；页面显示签认失效与“需重审”阻断；执行动作在需重审时隐藏；next owner 指向人工重审；回执表两行同号版本均可见并标记 conflict；时间线同时展示两段异文；导出 JSON 暴露 stale manual status、重审 blocker，并保留两个异文版本；无横向溢出；无浏览器页面错误。

## 〔代码核过〕

- `src/core.ts` 只扩大同号正文版本检测：确认前已有版本仍按原保守规则比较；确认前不存在的同号版本集合只在出现真正正文分歧时 stale。未把所有确认后证据一律 stale，未禁止新回执，未关闭正常执行能力。
- 完全相同重送仍由 replay 幂等/去重逻辑处理，并继续沿用 R3 对合法同阶段迟到支持证据、等时支持证据、无关业务证据的豁免；这些行为由 flow 17/17、stale matrix 13/13、Keeper R2 26/26、R3 novel 7/7 实测保持。
- stale 后执行审核拒绝；恢复办理必须产生新的显式人工确认，而不是旧签认自动复活。该路径已在新回归最后一段实测。
- `src/flow.ts` 未改动；close/reassessment 前置沿用 R3 实现，由 close matrix 5/5、浏览器独立链路和 npm/flow 全套保持。
- 未修改 `.skeinn/`；工作树中预先存在的 `.skeinn/state.json` Keeper checkpoint 修改未纳入提交。

## 〔未验〕与残余边界

- 真人走查未执行；18 次人工计时未执行。本目录所有浏览器与自动化耗时均不是人工耗时，也未冒充真人走查。
- 真实模型仍为既有真实模型 0/16 `OPENAI_HTTP_402` 边界，未在 R4 重新发起真实模型调用，也未验证真实外部业务系统、生产服务、远程账号或凭证。
- 独立 Keeper/Hermes 对 R4 的最终复审尚未执行；这里只按授权原样复跑旧探针，不能替代全新 Keeper 验收。
- 自由文本内容的语义矛盾不做 NLP 判定；机器只识别同号异文、同刻异类冲突、权威相反答案和阶段投影变化。
- `node tools/review.mjs` exit 0 但输出仍为 `本轮仅允许 TASK-003`；这不是 R4 产品测试失败，而是共享阶段账本未授权/未更新。
