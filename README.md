# 港序 PortCore｜原型开发与业务交接

**先直接打开 [案件详情](dist/Case.html)**。无需安装即可演示。只使用模拟数据，当前角色固定为业务员。手工记录保存在本次页面内，刷新或关闭前点击“导出当前记录”。

## 两分钟验收

1. 选 BK-2436，查看船公司对同一箱的两份相反回执。打开“核对箱况”，填“向船公司追查更正回执”，保存待核实。
2. 再次打开，首程已装船选否，已还重箱进场选是。填写“船公司核实未装，场站确认已进场”，确认分流。应看到 04 和后续核实手续的提示。原始回执仍保留争议。
3. 展开人工处理记录，导出 JSON。receipts 是原始回执，manual 是业务员记录。切到 BK-2418 或 BK-2451，验证不会带入刚才的处理结果。

## 交给谁

| 目标 | 入口 |
|---|---|
| 业务规则共创 | [统一任务页](rules/PortCore-Tasks.html)、[整包交付](docs/Team.md)、[开发收件步骤](rules/README.md) |
| 查真实业务与分工边界 | [五页原型流程图](docs/PortCore-Flow.drawio)、[人工确认清单](docs/Human-Checks.md)、[31 项业务稿映射](docs/Workflow-Audit.md) |
| 开发和测试 | [实施手册](START.md)、[业务验收脚本](Handoff-Plan.md)、[现有能力](docs/stage01.md) |
| 论文与阶段证据 | [研究设计](docs/Paper-Plan.md)、[实验记录页](eval/Review.html)、research/runs/S01-R04/ |

图中包含后续设计。已做三案回放、搜索、证据核对、手动补充、分流、查看记录与导出。04 的费用和授权已有独立规则样例，尚未接入完整办理页。没有接入真实模型、船公司或外部消息系统。图中的操作方是业务参与人，无需为其分别建账号。

## 开发环境

完整解压，保留 PortCore 与 references 的相对位置。从 PortCore 目录用 Node.js 22.18+ 的 22.x 版本执行。首次安装需要 npm 源或缓存。

```sh
npm ci --ignore-scripts
npm test
npm run build
npm start
```

浏览器打开 http://127.0.0.1:4173 ，按 Ctrl+C 停止。浏览器测试另需 Python、Playwright 和 Chrome 或 Chromium。阶段进度用 node tools/review.mjs 查看。当前停在 01 复核，下一阶段需项目负责人明确确认。

## 海运工作台 · 案件详情

默认打开 BK-2436。点击运输节点或两份相反回执追溯原文，核实后选择“首程未装船、重箱已进场”并补录依据。红色提醒消退，进场节点显示人工确认。选择 BK-2451 看接驳失约，选择 BK-2418 看正常回放。

交付同学只发 rules/PortCore-Tasks.html。整套任务可在页内下载。研究材料见 docs/Fit.md 与 research/runs/S01-R04。执行 node test/screen.mjs 可独立测试页面逻辑。

## 02、03 更新

按 docs/Flow-1224.md 和 docs/PortCore-Flow.drawio 复核。31 项统一交付，规则任务以 R05 为准。页面实验仍用 R04。阶段 01 待讨论。
