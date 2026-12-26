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

## 12 月 26 日执行边界修订

requestKey 表示同一逻辑办理请求，幂等约束跨 planVersion 生效。方案改价、改期或换版本后必须重新取得本版授权，但重新授权不重置 requestKey：同一 key 且 operation、scope、billIds 相同，重复提交只返回首次 operationId，不再产生第二张外部办理 receipt；同一 key 绑定不同业务 payload 时按幂等键冲突明确拒绝。不同 requestKey 是不同逻辑请求，不得被永久误判为重复，但仍须通过当前版本、授权、资源和范围校验。新 receipt 必须保存 operation、scope、billIds payload 供冲突判断；缺失 payload 的旧 receipt 无法证明同一逻辑请求，按显式幂等键冲突拒绝，避免把不同业务请求静默误幂等。

prepare 不是执行通道。现阶段仅 `QUOTE_INQUIRY` 且 scope 正好为 `['QUOTE']` 是合法独立询价准备；不得携带 `CUSTOMS_CANCEL`、`MOVE_BOX` 等执行范围，也不得用任意 operation 字符串或当前执行操作名绕过执行核验。

人工分流确认必须分别绑定 H01–H03 的独立语义证据。合法确认路径只有 05 `[true]`、04 `[false,true]`、03 `[false,false,true]`、02 `[false,false,false]`；额外、缺失或越过终止条件的答案都不是确认。否定结论需对应方明确反馈，肯定结论可绑定相同阶段的实际回执或对应方明确反馈；无论实际回执还是 REPLY，H01 来源必须是船公司/船司，H02 必须是码头/场站，H03 必须是车队/堆场。同一证据不得重复充任多个位置；证据 receivedAt 不得晚于 confirmedAt 和 asOf；箱级快照中证据必须绑定同一 boxId。许可的 verified/failed 结论必须绑定快照证据库中同许可项、同结论方向且时间不晚于 asOf 的记录；场站许可还必须绑定同一箱。

人工签认只对签认时的箱况证据集有效。receivedAt 不晚于 confirmedAt 的证据属于当时依据；confirmedAt 之后到达的同一回执重送不触发重签，但同号异文更正、撤销性更正、权威来源相反回复，或会改变 BOOKED/PICKED/GATED/LOADED/DELIVERED 投影及 H01–H03 候选路径的新实际证据，都使旧签认失效并要求重审受影响路径。迟到但只补入既有历史、支持原路径的同阶段证据，以及与 H01–H03 箱况无关的业务证据不误阻塞。等时边界沿用现有设计：receivedAt 等于 confirmedAt 且支持该次结论的证据可参与签认；同一接收时刻出现的相反结论或异文更正因先后顺序不可证明，按同一时刻矛盾先核实处理，receivedAt 晚于 confirmedAt 才属于后验新证据。恢复办理不能沿用被否定的旧签认，必须由客服在重审后形成新的显式确认；历史回放仍保留旧依据。

receipt 写入端必须为新 receipt 保存 operation、scope、billIds 请求 payload；缺失 payload 的新写入拒绝。历史快照中已存在的 legacy receipt 不强制重写，但因无法证明同一逻辑请求，在 review 中按显式幂等键冲突降级，不得静默视为重复成功。
