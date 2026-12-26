# 模型的读写边界与证据

- Kind: contract
- Status: ready

## Consumers and purpose
TASK-004 的实现契约。模型只读取截至当前的案件，返回带出处的判断建议。阶段 01 不调用。

## Applied capabilities
ocean#C2 限定逐票授权，agent-eval#C1 对照工具轨迹与实际写入。

## Alternatives considered
一个服务端适配器按通知解读、方案说明、客户回复、交接整理选择任务。共用快照，避免四套上下文。

## Schema or command surface
POST /api/assist 输入 {caseId,boxId,billId,asOf,revision,task}。getCase 取本案可见证据，compare 取程序已算候选，appendEvent 仅追加内部草稿或提醒。输出 {revision,claims:[{field,value,source,eventId,quote}],missing,proposal,draft,trace}。

## Invariants and permissions
服务端绑定案件范围，限制六次工具调用。核对引用原文是对应回执的子串，核对票号和版本。模型不能写入箱况、批准、报价及履约事实。

## Errors and compatibility
版本改变丢弃旧草稿并重读。无证据、异文或引用错误进入待核查。超时和连续同参无新增时停止并保留已查事实。密钥留在服务端。

## Examples and fixtures
客户说“船可以换，费用等财务”。仅写船期意向，费用待补，草稿询问费用承担。不得生成执行事件。

## Contract tests
假适配器覆盖越案、未来事件、伪造引用、重复调用、超时和禁止写入。另用真实模型重跑 8×2 题，保留原始轨迹和人工改动，单列企业工时。

## Related documents
case-view.md、replay.md、evaluation.md。

## 12 月 24 日人工分流修订
以 docs/Human-Checks.md 为准。replay.stage 和 route 只给出候选。客服从 H01 开始，确认是则进入对应页，确认否才继续下一判断。H03 否进 02。未决或新证据冲突先补查。签认需绑定当时的证据、箱票范围、操作人及时间，另存确认事件，模型工具禁止写入。查看历史不能形成确认。
