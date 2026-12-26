# 港序｜开工与评审手册
离线查看直接打开 dist/Case.html，重新构建先执行 npm ci --ignore-scripts。界面读取 skills/portcore-mira/SKILL.md。

**阶段 01 等待讨论。** 先看 dist/Case.html 和 [人工确认清单](docs/Human-Checks.md)，再运行 node tools/review.mjs。文档修订不代表阶段获批。评估草案位于 eval/Review.html。

## 为什么做
客服收到甩柜通知后，需要知道涉及哪票、哪条路可走、应向谁补问什么。成功意味着能正确推进可办案件，拦住条件不足的案件，并能测出 AI 阅读和整理带来的额外价值。最新图 docs/PortCore-Flow.drawio 定义责任。图中 01 为总流程，02–05 共用案件时间线。下文阶段号对应开发顺序，场景号沿用老师的流程图。

## 逐关交接
1. 执行 node tools/review.mjs 和 node ../references/skeinn-master/cli/bin/skeinn.js context --full。以下 SK 均代指第二条命令中截至 skeinn.js 的完整部分。每次先跑 git status --short，保留用户改动。若首次解压到独立目录且没有 Git 仓库，先在 PortCore 内执行 git init、git add . 和 git commit -m "Review baseline"。
2. 每阶段结束先展示真实界面或可打开的对照表、一个成功例和一个失败例、测试输出、当前取舍和一个需要用户决定的问题。只发计划截图不能代替实际作品。用户要求修改时只修本轮，再次展示。
3. 用户确认后在 .skeinn/reviews.json 对应行填写 artifact、evidence、discussion、userQuote、time，状态改为 approved。只记录真实原话，未回复、自动化测试通过、Keeper 通过均不越关。00 确认仅放行 002，01 放行 003，依此类推。若下个任务已被阻塞，确认后再执行 SK task reopen 对应编号并附 --reason 说明。
4. 再运行 node tools/review.mjs，检查上一任务已完成，执行 SK task focus TASK-00N。按任务 reads 和 locks 开发。验收时用 SK task close TASK-00N --evidence "实际命令、结果和证据路径"。只关闭本任务，更新下一评审行为 discuss 后停下。SK check 有错误先修复。需要独立复核时按 AGENTS.md 调用新 Keeper。最终 05 讨论后再定稿。
5. 每次只交接一个任务，报告已验证、未验证、阻碍和下一步。技术障碍允许在同一阶段换实现。越出审批范围时停止并讨论。

## 技术取舍
| 决定 | 本轮怎么做 | 何时调整 |
|---|---|---|
| TypeScript + Node 22.23.5 | 复用 src/core.ts 与 Node 测试。去类型构建不等同静态检查 | 出现多服务接口再补完整类型构建 |
| 事件与 UI | 单一事件归并器，复用 case.html 和原生浏览器；新增模块须在 build.mjs 接线 | 多人写入后再评估 PostgreSQL；四个阶段不各建服务 |
| 工具与模型 | 一个服务端适配器，优先使用可用的结构化工具调用接口。Node fetch 是最小路径，若选定供应商兼容且能装包，可用 AI SDK。避免第二个编排器 | 阶段 03 开发前确认模型供应商及授权；缺凭据时只验离线，模型项留空 |
| 框架 | Skeinn 管计划与证据。初赛不引入 Rust、ZEN、XState 或 Next.js 迁移 | 以实测性能或维护问题决定是否切换 |

## 每一关怎么做
**00 目标与验证。** 从 PortCore 目录执行 npm test 和 npm run build。现有 31 个测试。node --experimental-strip-types eval/gates.mjs 与 node eval/render.mjs 用于生成独立的实验记录页。固定规则预期误放 0/9、正确放行 3/3。

**01 / TASK-002 已交付。** 运行 python test/view.py。按 docs/stage01.md 验证四条路径、待核实、人工改判和导出。请队友先走 B02。

**02 / TASK-003 仅在评审通过后开始。** test/core.test.mjs 先写同箱两票、许可缺失、部分同意、增费变化及重复提交。实现 src/core.ts 的 reviewExecution(snapshot,request)，返回 allowed、reasons 和 missingEvidence；复用当前人工分流结果，不能以候选代替。npm test、npm run build，重跑规则脚本。展示两条价格线与授权差异。

**03 / TASK-004 接模型。** 先写 test/agent.test.mjs 的假适配器，验证三工具白名单、越案、过量调用、无新增信息、超时降级和未授权写入。再接 src/agent/ 与 serve.mjs 的 POST /api/assist。返回原文片段、候选、缺项与调用记录，前端只接收结果。敏感配置从服务端环境读取。运行 node --experimental-strip-types --test test/agent.test.mjs，并入 npm test。真实模型开独立上下文跑 M01–08 两轮。展示原文、工具和实际变更并排视图，讨论错误与补问边界。

**04 / TASK-005 串联页面。** 先验证 test/flow.test.mjs 中 02→03→04→05、直接进入 04、接驳到期缺回执和失约两条分支，复用现有业务员签认与补证，保留原始回执。再接 src/case.html、build.mjs。执行 npm test、npm run build、npm start。用浏览器在本机 4173 端口复现两入口、暂停、恢复和结案。展示可点击时间线与下一责任人，讨论接手是否顺手。

**05 / TASK-006 做实验。** 由业务组先审定 Handoff-Plan.md 的 12 条业务用例，再跑，保存输入、期望、实际与回放证据。核验 38 个接入点的图意，不把它们计为 38 项已实现功能。打开 eval/Review.html按预排表做 18 次计时，导出数据，与原始记录逐行对照。展示成功和失败样本再讨论论文、演示和答辩表述。

## PPT 三张证据图
| 要回答的问题 | 图和分母 | 暂定成功线 |
|---|---|---|
| 能否办对 | 两行计数条。应拦 9 例，应办 3 例 | 误放 0，正确放行 3。仅验证固定输入的办理门槛 |
| AI 能否读对 | 8 行 2 列矩阵，错格旁放原话与错误动作 | 至少 15/16 且重大错误 0。8 条原文各跑两次 |
| AI 能否额外省时 | 同人 A/B/C 点线图，旁列各组首答正确数 | 配对降幅中位数 ≥20%，C 首答正确数不低于 A 和 B，C 误放 0 |

A 人工，B 同一套规则，C 规则加真实模型。每人完成三个等难度变体，六种顺序各一人。对每个人算 (B秒数−C秒数)/B秒数，再取六人的中位数。例如某人 100 秒降到 75 秒，该人降幅 25%。A 与 C 衡量整体变化，B 与 C 衡量模型增量。时间记录到正确提交，含人工修订；失败按 300 秒。计时、首答与误放分别留痕。规则 12 例、业务 12 例、模型 16 次与人工 18 次分开写。阈值为团队建议，在看结果前确认。

## 各阶段结束前
先读 docs/Workflow-Audit.md 与 docs/Paper-Plan.md。以 docs/Team.md 中的 Q1–Q5 为准。复跑规则后执行 node --experimental-strip-types research/snapshot.mjs 新批次号（如 S01-R06）。运行 node --test research/recorder.test.mjs。将当次输入、结果、失败原因、人工走查记录、前后图和明确决定放到该批次目录，逐关讨论。不要覆盖 S01-R01。

## 业务规则交接

统一任务见 rules/PortCore-Tasks.html。只收包含全部 31 项的一个 ZIP。按 rules/README.md 执行 receive.py，以 src/policy.ts 回放每项 READY、STOP、CHECK。对照来源和独立反例，记录人工决定，再以同一摘要发布。仅 A5 接入案件页，保留默认版本。执行 python test/policy.py，继续停在 01 复核。

## 02、03 更新

按 docs/Flow-1224.md 和 docs/PortCore-Flow.drawio 复核。31 项统一交付，规则任务以 R05 为准。页面实验仍用 R04。阶段 01 待讨论。
