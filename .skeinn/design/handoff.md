# 案件、证据与人机交接

- Kind: system
- Status: ready

## Responsibility in the whole

一个案件承载多次异常。左侧保留原始节点 ID 和连线，按原型范围调整文案，右侧 38 个接入点中 13 个为程序主责，其余按调查、比选、沟通、跟进区分。混合节点按框内分工处理。17 个白框是实际经办方。

## Applied capabilities

ocean.md 的四条红线转成规则测试。将缺失、冲突、已核实分开，交付证据按委托范围检查。每条业务结论关联来源。

## Alternatives considered

方案 A 按运输阶段建四个独立服务，便于独立发布但会重复授权和时间线。方案 B 同一事件归并器按箱况选择规则，共享工具。选择 B。仅在多个团队需要隔离租户或部署权限时重新评估 A。图上采用无箭头实线圆点，避免虚线与原回查混同。

## Inputs, outputs, and boundaries

输入为脱敏模拟邮件、船期报价、外部回执、客户回复，输出为候选、补查、待确认项、通知草稿和时间线。模型不能写客户授权或办理事件。

## Components and control flow

getCase 查询受限案件快照，compare 以同一交付地点筛选并核算，appendEvent 仅追加内部草稿和提醒。先查重与证据冲突，后按 02–05 分流。AI 读原文并调用工具，程序算时效费用并校验，业务员核对后模拟办理。

## Data and state

Case → incidentId → 分提单与箱号 → proposalVersion → consent(scope,amount,currency,payer,source)。按 source+eventId 去重，occurredAt 与 receivedAt 分离。重报与回退只追加更正。每条待办记录责任人与到期时间。

## Interfaces and dependencies

模型通过服务端适配器返回字段、证据片段与置信缺口。白名单工具限本案，最多六次调用；无新增信息停止。离线模式展示固定样例，禁止前端密钥。模拟确认入口独立于模型工具。

## Failure, safety, and recovery

费用未定、未知许可、部分同意和错误票号均锁定相关操作。更新报价或操作范围后撤销旧授权效力。等待超时先查证，确认新异常保留既有历史，暂停相关办理，回到 01。未解决由业务员自行沟通并手填。

## How this could look done yet fail

只演成功路径会漏掉旧授权和沉默误放行。回放必须含一条部分同意、一条改价、一条到期无回执后恢复和一条确认失约；日志中须可看到暂停原因。

## Implementation constraints

3–4 天内完成小样，不接真实业务。02/03 基础分流、04 深度可操作、05 接驳场景；使用现有页面与 TypeScript。按 Handoff-Plan.md 优先级裁切。

## Verification strategy

npm test 与 npm run build 验证旧基线。按 Handoff-Plan.md 的逐项用例验收增量。人工、仅规则、加模型三组对照，同难度交替顺序；外部等待时间单列，错误不能删样。

## Related documents

Handoff-Plan.md、docs/PortCore-Flow.drawio、test/core.test.mjs、.skeinn/capabilities/ocean.md。Design delta: Before 仅按订单登记同意 -> After 同箱多票按分提单登记，按操作影响范围复核每票版本，参见 07。

## 12 月 24 日人工分流修订
以 docs/Human-Checks.md 为准。replay.stage 和 route 只给出候选。客服从 H01 开始，确认是则进入对应页，确认否才继续下一判断。H03 否进 02。未决或新证据冲突先补查。签认需绑定当时的证据、箱票范围、操作人及时间，另存确认事件，模型工具禁止写入。查看历史不能形成确认。

## 业务规则交接

统一任务见 rules/PortCore-Tasks.html。只收包含全部 31 项的一个 ZIP。按 rules/README.md 执行 receive.py，以 src/policy.ts 回放每项 READY、STOP、CHECK。对照来源和独立反例，记录人工决定，再以同一摘要发布。仅 A5 接入案件页，保留默认版本。执行 python test/policy.py，继续停在 01 复核。

## 12 月 24 日修订 · 起运端

02 客户需求明确后，按客户意向查原船顺延、改订其他船公司或两者。03 顺延核实原箱和舱位后直接核算，改订另查空重箱。两页均列进场安排、截关变动、交付偏差、费用及承担方。超出交期或预算先说明差异，客户决定是否调整要求。不可满足的作业条件仍须补查或另找方案。

未回复催复，部分同意或拒绝后核实异议。找到新方案重问需求，没方案则暂停并协调。客户同意本版安排与费用后进入办理，在办理内部检查授权与资源。主管联系在线下，报价到期留作论文讨论。

## R06 图例

右栏统一为业务分工。一个 AI 智能体内含调查、分析、沟通、跟进四类能力。程序与人工分别独立。13 个混合节点上列程序产出，下列智能体产出。R05 左侧业务图与 38 条引线保持不变。
