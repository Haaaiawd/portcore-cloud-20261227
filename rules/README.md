# 规则接入与复核

## 发出与收件

统一发 PortCore-Tasks.html。页面下载的 PortCore-Rulebook.md 与目录内同名文件一致。编辑 brief.md、tasks.json、prompt.mjs 或 page.html 后运行 node rules/render.mjs 同步输出。

从 PortCore 目录用 Python 3 和 Node 22.18+ 操作。先按根目录 README.md 安装依赖。每次收一份 ZIP，保存原件，候选文件名必须是新名字。

    python rules/receive.py candidate-01.json PortCore-Rules.zip

仅在内存读取根目录 rules.json、review.md。核对 31 个编号、字段、条件和用例，使用 src/policy.ts 重算预期。失败时按编号修订整包并重新提交。成功时生成候选文件并显示版本摘要。不要运行外部脚本。

## 核实与冻结

1. 查看 candidate-01.json 内的 note 和 doc。对照 docs/Workflow-Audit.md，逐项核实目标动作、来源与例外。特别检查同意增费、整箱多票与接驳回执。对假设、来源和代号进行人工核实，程序只核对结构和用例。
2. 在批次 decisions.csv 记下原包、摘要、确认人、时间、争议及结论。用独立反例验证业务含义。未确认时止于候选文件。
3. 下方“完整摘要”和“复核代号”替换为实际值。授权命令输出只读用途的版本文件，案件页构建命令使用同一份候选和摘要，重新核对后输出独立版本。摘要关联任务、规则、研究记录及内核源码。代号为人工登记。

    node --experimental-strip-types rules/activate.mjs candidate-01.json 完整摘要 复核代号
    node --experimental-strip-types build.mjs candidate-01.json 完整摘要 复核代号

## 调用与回退

dist/approved-摘要.json 中按编号取 rules[id]，对照 actions[id]，将条件名映射到实际证据，调用 decide(rules[id], facts)。all 全部满足，any 非空时至少满足一项。明确失败 STOP，缺失 CHECK，满足 READY。结果提供 failed、missing。仅使用 true、false、null，尚未对接的事实保留未知。可由业务员确认复杂条件。价格、期限和授权计算仍由原程序校验。

31 项都能独立求值。当前案件页使用 A5 追加证据条件。未满足时只能补录并保存待核实，保留原分流顺序。其他动作的数据映射与页面按阶段讨论。READY 不触发任何外部业务。

打开 dist/Case-摘要.html 试用。回退时打开上一个版本或原始 dist/Case.html。记录在页面会话内，切换前先导出。默认 node build.mjs 不读取候选文件。

## 复测

运行 npm test、python test/view.py、python test/policy.py。最后一项在临时目录模拟整包、缺件、测试矛盾、异常 ZIP、摘要变更与 A5。模拟样例用于验证工程链路，独立业务走查另行记录。
