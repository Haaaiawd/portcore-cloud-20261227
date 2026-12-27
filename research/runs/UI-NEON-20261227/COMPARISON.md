# PortCore UI/UX 改动前后对比（UI-NEON-20261227）

- 基线提交：`6d54c05a3a0a0d3b78833fe9b1d7cb274d3e9175`
- 目标分支：`feat/portcore-ui-neon`
- 覆盖视口：`1440×940`、`1024×940`、`390×844`

---

## 一、主工作台 `dist/Case.html`（源码 `src/case.html`）

| 维度 | 改动前（Before） | 改动后（After） | 对应截图 |
|---|---|---|---|
| **首屏优先级与指标位置** | 4 项核心摘要卡（`#stats`）沉底在页面最下方约 2000px 处；首屏无法直接看到 `#state` 汇总与延迟/来源概览 | 精简为高密度单行遥测条置顶于页头下方（窄屏 2×2），并配状态色强调（阻断砖红/正常深绿），与运输进程、箱况确认、办理跟踪形成连续首屏 | `before/case-1440x940-viewport.png` vs `after/case-1440x940-viewport.png` |
| **导航与分区连续性** | 侧栏把「回执筛选」排在「案件列表」之前；无页内分区跳转；390px 窄屏直接隐藏导出与筛选入口 | 「案件列表」置顶并显示目的港与语义状态点；新增「工作台分区」锚点（配合 `scroll-margin-top` 平滑定位）；390px 窄屏新增紧凑快捷条（办理跟踪 / 回执原文 / 导出记录 `#mobileExport`） | `before/case-390x844.png` vs `after/case-390x844.png` |
| **按钮层级与动态主次** | 页头「从头回放」使用实心主按钮喧宾夺主；`#flowCard` 中「签收结案核对」始终实心黑底，即使处于 BK-2451 接驳失约待重评或 BK-2436 缺授权状态；禁用按钮无视觉降权 | 「从头回放」退为次级描边控制；`#editRoute` 与 `.flowActions` 按当前真实业务状态动态切换主次（冲突/失约重评用砖红主按钮、待补授权/复核用深色主按钮、齐备结案用深绿主按钮、已确认后退为描边）；补齐 `button:disabled` 禁用降权态与上下文「下一步建议」 | `before/case-BK2451-1440x940.png` vs `after/case-BK2451-1440x940.png`、`browser/direct04-confirmed-desktop.png` |
| **办理与跟踪信息可读性** | `#execGrid` 为分号拼接长句，直接混杂 `confirmed`/`schedule` 等英文枚举；`#blockerText` 将可继续项与阻断项混为一色 | `#execGrid` 结构化为四项许可状态徽章、报价/预算比对行、舱位中文徽章与逐票授权卡片；`#ownerBox` 与 `#blockerBox` 按阻断/正常分色并将「阻断：…」以砖红加粗突出 | `before/case-1440x940.png` vs `after/case-1440x940.png`、`browser/closure-complete-desktop.png` |
| **表单反馈与历史回放态** | `#routeForm` 错误与有效预览同色；`#flowForm` 缺少动作后果说明；拖回游标回放历史时页顶无提示；表单控件缺少统一焦点环 | `#routeForm` 加入 H01–H03 序号卡片与分态结果徽章（红/琥珀/绿）；`#flowForm` 增加每类动作的业务后果说明与内联错误横幅；历史游标时顶栏弹出「历史回放态 · 回到最新」快捷条；所有交互元素具备 2px 高对比 `:focus-visible` 焦点环 | `after/case-BK2436-routeform-1440x940.png`、`after/case-BK2418-replay-1440x940.png` |
| **视觉对比度与细节** | 次级文字 `--dim: #71716d` 在暖灰底约 4.3:1；`<details>原始数据</details>` 缺少折叠框与箭头 | `--dim` 深化至 `#595853`，10 项关键文本/按钮实测对比度 10/10 满足 WCAG AA（最低 5.93:1）；原文块加左侧引用条与可折叠 JSON 框；明确区分「案件处理时间线（合并）」与「案件时间线（回执明细）」 | `browser-summary.json`、`after/case-1024x940.png` |

---

## 二、配套页面

| 页面 | 改动前（Before） | 改动后（After） | 对应截图 |
|---|---|---|---|
| **实验验收台 `eval/Review.html`**（模板 `eval/score.template`） | 独立青绿 + Consolas 样式，与主工作台脱节；`button:first-child` 硬编码按钮色；宽表无统一滚动框；`output` 恒绿 | 统一至港序暖灰单色与语义体系；规则结果用「允许/暂停」语义徽章；`output` 按待测/达标/未达标分色；表格包入 `.table-wrap` 保障 390px 零横向溢出；100% 保留计分与 JSON 导出/恢复契约 | `before/review-1440x940.png` vs `after/review-1440x940.png`、`after/review-390x844.png` |
| **业务规则任务页 `rules/PortCore-Tasks.html`**（模板 `rules/page.html`） | 色值与卡片层级略松散，折叠项内无子卡片界限 | 对齐主工作台色彩变量、圆角、卡片阴影、主次按钮层级、顶部绿条步骤卡与高对比焦点环；严格保留 6 个 `<details>` 与 31 个 `details div` 契约及字节级一致导出 | `before/tasks-1440x940.png` vs `after/tasks-1440x940.png`、`after/tasks-390x844.png` |

---

## 三、核心实测指标摘要

- **单元与规则测试**：`npm test` 136/136 pass；`eval/gates.mjs` 0/9 误放、3/3 正确放行；`test/policy.py` 31 表 + 124 模拟测试 + A5 接入全部通过；`test/flow.py` 5 页图与 31 任务映射通过；`test/screen.mjs` 模拟 DOM 回归通过。
- **浏览器自动化**：
  - `test/view.py`：1440 / 1024 / 390 全部 OK，零 pageerror。
  - `test/browser-flow.py`：58 assertions、27 snapshots 全部 OK，零控制台/页面错误。
  - 多视口 UI/UX QA（`browser-summary.json`）：Case / Review / Tasks × 3 视口（1440×940、1024×940、390×844）全部 `scrollWidth <= innerWidth`、零按钮遮挡、零控制台异常、10/10 对比度 ≥ 4.5:1（最低 5.93:1）、键盘焦点与 Tab 2px 实线外框验证通过。
- **共享账本提示**：`node tools/review.mjs` 输出 `本轮仅允许 TASK-003`（按任务约束仅如实记录，未修改 `.skeinn/` 状态）。
