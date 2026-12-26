# 案件详情与回执核查

- Kind: experience
- Status: ready

## Experience intent
接手后先判断货在哪、有什么待办，再查看依据。阶段 01 只做回放与核查。

## Users and contexts
桌面客服同时看事件与回执，评委可离线复现，手机只做核对。

## Applied capabilities
case-ui#C1 控制选择，ocean#C1 控制货况。两者各自维护状态。

## Alternatives considered
单一聊天流无法比较回执时间。采用案件索引、运输进程、事件表与证据栏。后续办理复用此结构。

## Journey and information architecture
按订舱号选案 → 查看起讫港和箱况 → 拖动接收游标 → 选择一条消息核对原文。

## Interaction states and transitions
游标按 receivedAt 前进，投影按 occurredAt 判断。副本保留接收痕迹，冲突案保留双原文。切案默认最新。

## Content, visual, and accessibility direction
固定使用 skills/portcore-mira/SKILL.md。Basecoat Mira、Lucide、Geist 按 package-lock.json 锁版本。图用等距的接收记录，纵轴以分钟计，零值标记为 0。点阵高度按刻度四舍五入，精确时间查原文。数据少时仍保持窄柱，首次与重复分两色。摘要只计当前时间可见的事实。组件包在 build.mjs 内联。当前业务界面首选中文系统字体，拉丁与数字用 Geist。
## Errors, empty states, and recovery
无可用证据返回待核查。冲突时摘要改为待核查，列出两条来源。拖回冲突前可复现当时所知。

## How this could look done yet fail
选择旧消息若改变实际货况、显示未来装船时间、把重复计成两份事实，均退回修改。

## Usability verification
npm run build 后执行 python test/view.py。另请未参与开发的队友看 12 点画面，记下能否独自说出箱况、依据和下一动作。

## Related documents
replay.md、model.md、src/case.html。

## 12 月 24 日人工分流修订
以 docs/Human-Checks.md 为准。replay.stage 和 route 只给出候选。客服从 H01 开始，确认是则进入对应页，确认否才继续下一判断。H03 否进 02。未决或新证据冲突先补查。签认需绑定当时的证据、箱票范围、操作人及时间，另存确认事件，模型工具禁止写入。查看历史不能形成确认。

## 箱况表单
顶部区分回执与人工分流。只显示经过的节点，预填后显式提交。待核或人工改判需写补充，原文不变。导出同时含 receipts 和 manual。业务员为固定角色。未提交的输入在回放切换后重置。

## R04 首屏顺序

海运工作台 → 案件详情。运输节点、冲突证据、下一步、回执核查、时间线、统计。发生时刻标在运输节点，接收时刻标在回执。实心勾代表有凭证的历史节点，空心表示暂无记录，菱形叹号用于未解冲突和已证实失约。未核实用琥珀色边线，人工确认后收起冲突对照，原文留在核查区。待办与历史原文分开。后续方案用同一日期轴对齐交期，费用用同币种差额横条，未知金额留空。客户授权用每票一行、船期与费用分列的矩阵。后三项为后续设计。
