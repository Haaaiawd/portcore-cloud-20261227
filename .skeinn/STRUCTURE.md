# 工程导航
- src/events.ts 与 fixtures/cases.json 驱动 src/case.html。build.mjs 生成 dist/Case.html，serve.mjs 仅在本机提供此页。
- src/core.ts 与 test/core.test.mjs 是规则基础。docs/Human-Checks.md 是人工节点清单。eval/Review.html 是实验记录页。
- test/events.test.mjs 验证回放，test/view.py 验证交互。eval/ 保存实验材料。
- 当前业务图为 docs/PortCore-Flow.drawio。早期审计引用的 NVO-Handoff.drawio 属历史版本，交接包省略。
- 上级 references/skeinn-master 包含本项目所需 CLI 和许可证。保留相对路径。

- research/ 内含原型研究的独立记录器、版本快照和空白表。docs/Workflow-Audit.md 与 docs/Paper-Plan.md 分别用于业务讨论与论文。

- src/confirmation.ts 为业务员核对与路由；docs/Team.md 及 rules/PortCore-Tasks.html 是团队任务入口。

## 业务规则交接

统一任务见 rules/PortCore-Tasks.html。只收包含全部 31 项的一个 ZIP。按 rules/README.md 执行 receive.py，以 src/policy.ts 回放每项 READY、STOP、CHECK。对照来源和独立反例，记录人工决定，再以同一摘要发布。仅 A5 接入案件页，保留默认版本。执行 python test/policy.py，继续停在 01 复核。
