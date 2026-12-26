# 事件归并与逐票授权

- Kind: contract
- Status: ready

## Consumers and purpose

单案、全程回放和模型工具共用同一事件视图。交付对象是客服与评委，软硬边界见 docs/PortCore-Flow.drawio。

## Applied capabilities

ocean#C1 约束时序，ocean#C2 约束授权。AWS 建议以幂等标识关联重试。参考 https://docs.aws.amazon.com/wellarchitected/2024-06-27/framework/rel_prevent_interaction_failure_idempotent.html 。船运事件时间字段参考 https://github.com/Cellpap/maersk_client ，receivedAt 为本地采集字段。

## Alternatives considered

覆盖当前行读取简单，但丢失改价前后依据。选追加事件 + 确定性重放。初赛以小样本内存运行，导出 JSON 快照。多人并发写入再切换事务库。Design delta: 单行订单改为同案多次异常，逐箱分流、逐票授权。

## Schema or command surface

规划接口 replay(events, asOf) → {stage, revision, incidents, pending, evidenceIds}。每条事件包含 caseId、source、eventId、occurredAt、receivedAt、kind、payload，可选 boxId、billId。时间含时区，金额按分。当前 04 演示的整数元在适配层乘 100 一次。

## Invariants and permissions

只读取 receivedAt ≤ asOf。以 caseId+source+eventId 去重，同号同业务载荷忽略，异文保留两份并进入 VERIFY。更新以可信实际发生时间为准，同一时刻矛盾先核实。计划与实际分开。无箱号且确认未提为 02，已提未进 03，已进未装 04，实际装船 05，证据不足 VERIFY。交付后归 01 核验。

## Errors and compatibility

校验异常返回 BAD_INPUT；旧版本 STALE；缺许可 NEED_EVIDENCE；同票重复提交返回首次操作号。金额、币种、承担方或范围变化则重新取得本版授权。共同操作检查全部受影响分提单，独立询价可继续。

## Examples and fixtures

BK-2418：09:00 已提、10:00 已进、11:00 已装。12:00 收到 09:00 的旧提箱事件，仍在 05。13:00 重发装船回执，仍有五条唯一记录。另案 BK-2451 由船公司确认接驳失败。输入样例见 fixtures/replay-seed.json。

## Contract tests

以 Handoff-Plan.md 01–12 为预期。先验证 02→03→04→05，再插重复、乱序、冲突。旧授权与全拒绝两种错误都要检测。测试命令见 START.md。

## Related documents

START.md、Handoff-Plan.md、ocean.md、evaluation.md。

## Seed semantics
fixtures/replay-seed.json 的 BOOKED 表示已核实尚未提箱，PICKED、GATED、LOADED 表示本箱在该时间点经核实的实际阶段，缺少相应证据的普通订舱记录不推断箱况。使用 events 作为输入，expectedStages 仅用于断言。

## 01 实现约定
replay(events, asOf, {caseId,boxId}) 仅接受本次演练的带时区回执。多案、多箱须指定范围。无箱号的 BOOKED 表示全案订舱。records 保留不同版本，conflicts 供人工双读。bills 按票保留 REPLY 原文。revision 是本次可见的唯一记录数，仅用于追加回放。actual=true 的 MISSED 与 ROLLED 追加到 incidents。初赛这一步不处理撤销和纠错销案。下一关执行校验需在服务端比对当时快照，不能信任客户端计数。

## 12 月 24 日人工分流修订
以 docs/Human-Checks.md 为准。replay.stage 和 route 只给出候选。客服从 H01 开始，确认是则进入对应页，确认否才继续下一判断。H03 否进 02。未决或新证据冲突先补查。签认需绑定当时的证据、箱票范围、操作人及时间，另存确认事件，模型工具禁止写入。查看历史不能形成确认。
