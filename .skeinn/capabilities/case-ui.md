# 海运案件的时序交互与视觉
- Mode: codebase_grounded
- Authority: agent_provisional
- Scenario: BK-2418 的 09 点提箱回执在 12 点补到，11 点已经装船。交班时辨明两者。

## Field identity and boundary
企业应用信息设计。决定证据如何呈现和比较，事件有效性由 ocean#C1 决定。
## How real practitioners operate
- Practice / Case 1: 用户给出的 Spark Pixel Team 参考图采用暖灰侧栏、白工作区、右对齐数字与点阵。将它的列对齐用于对照发生和接收时间。 — Source: 会话中 UI 参考图
- Practice / Case 2: 原样例第 5 次接收早前的提箱记录，第 6 次收到重复的装船回执。按最后一行直接更新会显示错误状态。 — Source: fixtures/replay-seed.json 的 E5 与 E4
## Reflection for this project
- **What directly fits:** 左列选案，中部查看事实，右侧看来源。
- **What must be adapted or refused:** 将参考图的营收图换成实际运输节点，每个指标都从可见记录计算。
- **Where an ordinary AI would look done yet feel amateur:** 每行都有颜色，却分不清当前货况与历史选中项。
- **Non-obvious craft / leverage move:** 拖动接收时间改变已知事实，点击历史行只改变证据选择。
## Operational rules and Design delta

Design delta · 总览数字卡 -> 案件事件与双时间列并排，见 case-view.md。
- **Quality bar (90 vs 60):** 一眼找到货况，点一次看原文，能指出旧回执为何不改变货况。
- **Tradeoffs & flip conditions:** 宽屏并排，窄屏将证据移到记录前并在选择后定位。
- **Anti-patterns (do not do):** 禁止无动作菜单、只靠颜色传达冲突、用计划填充实际节点。
- **Verification probes:** 依次切到 11、12、13 点，检查状态与唯一回执数。切冲突案核对两份原话。
- **Design delta (Before -> After):** 去掉装饰船和绿色进度线。将延迟图和原文并排，时间线横跨下部。
### C1: 证据选择与运输进度
状态只读 replay 输出，选择事件只更新右栏，切案重置游标。试验宽度 1440、1024、390，检查无整页横滚，可用键盘切换。
### C2: 固定组件与数据视觉
用户参考图的四项摘要、双栏分析、通栏表格决定层级。组件以 Basecoat Mira 为准，见 skills/portcore-mira/SKILL.md 和 skills/basecoat/ORIGIN.md。使用 https://basecoatui.com/installation/ 与 https://ui.shadcn.com/blocks?category=dashboard 对照。上游风格参考 https://www.skills.sh/bergside/awesome-design-skills/shadcn 只用于排版。测试搜索无结果时仍可恢复，点击图柱后能核查原文。
