# PortCore Shadcn UI 改造与验收证据（UI-SHADCN-20261227）

## 1. 改造目标与设计说明
围绕用户本轮三项核心诉求完成前端升级与收尾，不改动只读业务内核（`src/events.ts`、`src/confirmation.ts`、`src/core.ts`、`src/flow.ts`、`src/policy.ts` 零行变更）：

1. **真实 Shadcn UI + 离线单文件产物**
   - 技术栈升级为 **React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + 官方 shadcn/ui（`new-york`）+ Lucide**，保留 `components.json` 与 `src/components/ui/` 生成源码，详见 [COMPONENTS.md](./COMPONENTS.md)。
   - `build.mjs` 使用 `vite-plugin-singlefile` 将全部 JS、CSS 与 5 份 `@fontsource-variable/geist` woff2 字体内联至单文件 `dist/Case.html`（实测 675.3 KB），无 Basecoat、无 CDN、无外链 script/style，直接 `file://` 打开可用；策略批准版本 `dist/Case-<hash>.html` 与基线字节一致性继续保持。
2. **信息架构：删小字、成块、三页分流**
   - 侧栏（240px）收敛为纯「案件列表」与角色底栏，取消原先重复的页内锚点与双份子导航；当前案件通过顶部唯一 Shadcn `Tabs`（「处理 / 证据 / 记录」）切换。
   - **默认「处理」页**：顶部 4 项指标收敛为一块四格聚合条；主区由「运输进程 + 箱况确认/冲突」与「办理与跟踪」两大完整业务块构成，不再展开回执延迟图、原文卡或回执明细表。
   - **办理与跟踪块**：顶部直接呈现「下一责任人 + 可继续与阻断（Shadcn `Alert`）+ 单一主操作按钮 + 更多操作（`DropdownMenu`）」，下方为 6 格结构化阶段条（替代多枚零散黄色胶囊）与折叠态「办理依据与规则映射」（保留 `H13–H20` 可访问与可验证，不占默认视觉空间）。
   - **小字与标签纪律**：经真实 Chromium 遍历全部可见文本节点核验，所有可见文字计算字号均 `>= 12px`（正文 13px，次级信息 12px），无 10–11px 说明文本，移除弹窗可见标题中的 `H16`/`H06` 编号与重复导航。
   - **移动端（390×844）**：案件条紧凑不换行（`BK-2418` / `BK-2436` / `BK-2451` 单行清晰），首屏 844px 内直接可见案件状态、下一责任人与当前主操作按钮（`#flowRouteBtn` / `#authBtn` / `#reassessBtn`）。
3. **TypeScript 严格类型边界**
   - 修正 `src/app/controller.ts` 中 `boxId: v.box ?? undefined` 严格类型错误。
   - 针对历史内核 `src/core.ts` 与 `src/flow.ts` 在无 `tsconfig` 时期遗留的 26 处 strict TS 标注问题，未修改业务内核代码，而是通过 Node `package.json#imports` + Vite alias + `tsconfig.json#paths` 建立 `#kernel/core` 与 `#kernel/flow` 精确 `.d.ts` 类型边界（`src/types/kernel/core.d.ts`、`src/types/kernel/flow.d.ts`）。`src/events.ts`、`src/confirmation.ts`、`src/policy.ts` 及全部新 UI 代码均在 `strict: true` 下直接通过 `tsc --noEmit`。
4. **后端目的性与契约核对**
   - 8 条业务动作的 UI 入口、前置条件、内核调用、状态变化、成功/阻断反馈与对应测试见 [docs/UI-Backend-Map.md](../../../docs/UI-Backend-Map.md)。

---

## 2. 自动化门禁与浏览器验收结果

完整原始执行日志见 [gates.log](./gates.log)，多视口与离线 `file://` 自动审计报告见 [walkthrough-report.json](./walkthrough-report.json)，端到端浏览器状态机报告见 [browser-flow/browser-log.json](./browser-flow/browser-log.json)。

| 检查项 | 命令 | 结果 | 关键数字 / 说明 |
|---|---|---|---|
| TypeScript 类型检查 | `npm run typecheck` | PASS (exit 0) | `strict: true` 覆盖全部 UI/控制器与 `events`/`confirmation`/`policy`，通过 `.d.ts` 边界对接 `core`/`flow` |
| 核心单元测试 | `npm test` | PASS (exit 0) | **136 / 136** 通过（0 失败） |
| 离线单文件构建 | `npm run build` | PASS (exit 0) | `dist/Case.html`（675.3 KB，5 个内联 woff2，0 外链，0 Basecoat） |
| 策略包与 A5 注入门禁 | `python3 test/policy.py` | PASS (exit 0) | 31 表、124 模拟测试、非法/残缺 ZIP 拦截、SHA-256 摘要、A5 注入与基线字节一致 |
| 无 DOM 业务控制器门禁 | `node test/screen.mjs` | PASS (exit 0) | 冲突核实、人工分流 04、历史游标、多案切换与观测记录全绿 |
| 三视口基础交互门禁 | `python3 test/view.py` | PASS (exit 0) | `file://` 下 1440 / 1024 / 390 全绿，0 pageerror |
| 本地静态服务 | `node serve.mjs` (4173) | PASS | `GET http://127.0.0.1:4173/` 返回 HTTP 200 |
| 全流程浏览器状态机 | `python3 test/browser-flow.py` | PASS (exit 0) | **59 assertions / 27 snapshots** 全绿（含 02→05、直进 04、复核阻断、多票授权、办理回执、签认失效重审、失约重评、暂停/恢复、结案阻断与签收结案、JSON 导出、390 移动端） |
| 多视口首屏与离线走查 | Chromium `file://` walkthrough | PASS (exit 0) | 1440×940、1024×940、390×844 均无横向溢出、无按钮遮挡、无 pageerror、最小计算字号 `>= 12px`、主操作首屏可见 |

---

## 3. 多视口截图索引

- **1440×940 桌面**
  - 处理页（BK-2436 冲突待核实）：[viewport-1440-process-bk2436.png](./viewport-1440-process-bk2436.png)
  - 处理页（BK-2418 已装船在途）：[viewport-1440-process-bk2418.png](./viewport-1440-process-bk2418.png)
  - 处理页（BK-2451 接驳失约需重评）：[viewport-1440-process-bk2451.png](./viewport-1440-process-bk2451.png)
  - 证据页（同号冲突 RC-2436-03 成对对比）：[viewport-1440-evidence-conflict.png](./viewport-1440-evidence-conflict.png)
  - 记录页（合并时间线 + 回执明细表）：[viewport-1440-records.png](./viewport-1440-records.png)
- **1024×940 紧凑桌面**
  - 处理页（BK-2436）：[viewport-1024-process-bk2436.png](./viewport-1024-process-bk2436.png)
- **390×844 手机**
  - 处理页（BK-2436 首屏状态+责任人+主操作）：[viewport-390-process-bk2436.png](./viewport-390-process-bk2436.png)
  - 处理页（BK-2418 首屏状态+责任人+主操作）：[viewport-390-process-bk2418.png](./viewport-390-process-bk2418.png)
  - 证据页（成对冲突对比）：[viewport-390-evidence-conflict.png](./viewport-390-evidence-conflict.png)
  - 记录页：[viewport-390-records.png](./viewport-390-records.png)
- **端到端流程截图与导出样本**：见 [browser-flow/](./browser-flow/)（含 27 阶段快照与 `export-BK-2436.json`、`export-BK-2436-stale.json`、`export-BK-2418.json`）。

---

## 4. 已知限制与待确认项
1. **旧 TS 内核未做源码级 strict 改造**：按本轮不可修改业务内核约束，`src/core.ts` 与 `src/flow.ts` 未做源码改动，当前通过 `#kernel/*` 精确 `.d.ts` 类型边界让 `tsc --noEmit` 严格校验 UI 层；若后续阶段允许给内核补充纯类型标注，可将两者直接纳入 `tsconfig.json` `include`。
2. **单文件体积**：因完整内联 React 19、Radix UI、Lucide 与 5 份 Geist Variable woff2 字体，`dist/Case.html` 约为 675.3 KB（纯离线零外链，加载瞬时完成）。
3. **测试选择器适配**：`test/view.py`、`test/policy.py`、`test/browser-flow.py` 针对 Radix `Select`、`DropdownMenu` 与「处理 / 证据 / 记录」三页结构调整了元素选择器，业务断言与负向阻断规则未删减、未放宽。
4. **配套静态页与业务数据范围**：`eval/Review.html`、`rules/PortCore-Tasks.html`、`fixtures/`、`rules/` 保持原样未改；真实模型接入与阶段评审推进仍按 `START.md` 后续阶段执行。

---

## 5. R3：1024×940 首屏布局修复与复验记录

### 5.1 根因与最小修复
- **问题定位**：R2 基线中「处理」页四格 KPI 条（`#stats`）与主区双列布局仅在 `xl`（`>=1280px`）生效，导致 `1024×940` 视口退化为 `2×2` 指标条与单列堆叠；当案件处于 `05` 阶段（`BK-2418` / `BK-2451` 展示 4 格里程碑 `#miles`）时，`#flowCard` 将左侧「运输进程」`#legs` 挤到 `940px` 首屏折线以下。
- **最小响应式改动（零业务内核、零测试断言、零字号缩水）**：
  - `src/app/App.tsx`：侧栏宽度在 `md/lg` 调整为 `md:w-52 xl:w-60`（1024px 为 208px，1440px 保持 240px），内容区边距同步为 `md:ml-52 xl:ml-60` 与 `md:px-4 xl:px-5`。
  - `src/app/ProcessPage.tsx`：将 `#stats` 四格横条与主区双列网格提前至 `lg`（1024px）断点生效（`lg:grid-cols-4`、`lg:grid-cols-[minmax(0,0.96fr)_minmax(380px,1.04fr)]`），保持 `xl`（1440px）与移动端（390px）既有布局不变；同步调整 1024px 下的 `#compare`（`lg:grid-cols-1 xl:grid-cols-2`）、`#choices`（`lg:grid-cols-2 xl:grid-cols-3`）、`#phaseLine`（`lg:grid-cols-3 xl:grid-cols-6`）、`#execGrid`（`lg:grid-cols-1 xl:grid-cols-2`）与 `#flowRouteBtn`（`lg:hidden`），避免紧凑列宽内截断或重复按钮。

### 5.2 R3 门禁与实测结果
| 检查项 | 命令 | 结果 | 实测摘要 |
|---|---|---|---|
| TypeScript 类型检查 | `npm run typecheck` | PASS (exit 0) | `tsc --noEmit` 0 错误 |
| 核心单元测试 | `npm test` | PASS (exit 0) | **136 / 136** 通过 |
| 离线单文件构建 | `npm run build` | PASS (exit 0) | `dist/Case.html` 重新生成，零外链 |
| 策略包与 A5 注入门禁 | `python3 test/policy.py` | PASS (exit 0) | 31 表、124 模拟测试、摘要、A5 与基线一致 |
| 三视口基础交互门禁 | `python3 test/view.py` | PASS (exit 0) | `1440 OK` / `1024 OK` / `390 OK`，0 pageerror |
| 无 DOM 业务控制器门禁 | `node test/screen.mjs` | PASS (exit 0) | DOM-independent business flow OK |
| 多视口首屏与三页复验 | Chromium `file://` 走查 | PASS (exit 0) | **54 / 54** 检查全绿，0 外部网络请求，0 pageerror，正文字号均 `>=12px`；1024×940 下 BK-2418 / BK-2436 / BK-2451 三案 `#legs` 均完整位于首屏 `y=326..401` 且无遮挡，`#state`（`y=209..237`）、`#ownerText`（`y=364..384`）与当前唯一主操作同屏可见；报告见 [r3/viewport-report.json](./r3/viewport-report.json) |
| 本地服务全流程状态机 | `node serve.mjs` + `python3 test/browser-flow.py http://127.0.0.1:4173/ research/runs/UI-SHADCN-20261227/browser-flow-r3` | PASS (exit 0) | **59 assertions / 27 snapshots** 全绿，证据见 [browser-flow-r3/browser-log.json](./browser-flow-r3/browser-log.json) |

### 5.3 R3 新增截图与报告索引
- 审计报告：[r3/viewport-report.json](./r3/viewport-report.json)
- **1024×940 视口首屏**：
  - 处理页 BK-2418（含 `#legs` 首屏验证）：[r3/viewport-1024-bk-2418-viewport.png](./r3/viewport-1024-bk-2418-viewport.png)
  - 处理页 BK-2436（冲突核实）：[r3/viewport-1024-bk-2436-viewport.png](./r3/viewport-1024-bk-2436-viewport.png)
  - 处理页 BK-2451（接驳失约）：[r3/viewport-1024-bk-2451-viewport.png](./r3/viewport-1024-bk-2451-viewport.png)
  - 处理页 BK-2436 核对箱况表单展开：[r3/viewport-1024-bk2436-routeform.png](./r3/viewport-1024-bk2436-routeform.png)
  - 证据页：[r3/viewport-1024-evidence.png](./r3/viewport-1024-evidence.png)
  - 记录页：[r3/viewport-1024-records.png](./r3/viewport-1024-records.png)
- **1440×940 与 390×844 回归对照**：
  - 1440×940：[r3/viewport-1440-bk-2418-viewport.png](./r3/viewport-1440-bk-2418-viewport.png)、[r3/viewport-1440-evidence.png](./r3/viewport-1440-evidence.png)、[r3/viewport-1440-records.png](./r3/viewport-1440-records.png)
  - 390×844：[r3/viewport-390-bk-2418-viewport.png](./r3/viewport-390-bk-2418-viewport.png)、[r3/viewport-390-bk-2436-viewport.png](./r3/viewport-390-bk-2436-viewport.png)、[r3/viewport-390-evidence.png](./r3/viewport-390-evidence.png)、[r3/viewport-390-records.png](./r3/viewport-390-records.png)
- **R3 端到端浏览器状态机**：[browser-flow-r3/](./browser-flow-r3/)

---

## 6. R4：修复构建产物反馈污染与可重复构建验证

### 6.1 根因分析与最小修复
- **根因**：`src/index.css` 第 1 行原使用默认 `@import "tailwindcss";`。在 Tailwind CSS v4（`@tailwindcss/vite@4.3.5`）下，未显式声明 `source(...)` 时扫描根默认回退为 Vite 项目根目录（`**/*`），将已提交的构建产物 `dist/Case.html` 以及 `research/`、`docs/` 等非源码目录一并纳入候选类扫描（在无 `.git` 的干净归档环境中还会进一步偏离）。因此上一次构建内联进 `dist/Case.html` 的 CSS 选择器（以及被转义拆分出的子串）会被下一轮构建反向吸纳，导致构建结果随历史产物和工作树非源码文件漂移。
- **最小修复**：仅修改 [src/index.css](../../../src/index.css) 第 1 行，将源码扫描边界显式锁定在 `src/` 目录：
  ```css
  @import "tailwindcss" source(".");
  ```
  验证 `@tailwindcss/oxide` 扫描文件集严格收敛为 `src/` 下 34 个真实源码文件，完全排除 `dist/`、`research/`、`docs/`、`test/`、`rules/` 等目录；对 R3 基线 CSS 差异比对确认：新增预期外选择器为 `0`，移除的 54 个选择器全部为历史反馈与非源码污染产物（例如 `md:ml-60`、`xl:grid-cols-4` 及转义拆分产生的裸 `.h-12`/`.bg-black`/`.size-3`），UI 真实样式零缺失，零外链单文件结构保持不变。

### 6.2 修复前后构建 SHA-256 对照

| 构建场景 | 字节数 | SHA-256 | 说明 |
|---|---:|---|---|
| 修复前：R3 提交态 `HEAD:dist/Case.html` | 693,129 | `ccc37793d854f9fa059968e94d550a10adbd667f229cd62b7f281f7ca156a410` | 含 R2 残留与历史反馈污染 |
| 修复前：干净 archive 空 `dist/` 首次构建（A） | 738,321 | `7e3ca3327ec4f5c9f3a1a7e313131041acc73d02d9867794576979e0fb387ebc` | 无 `.git` 归档下默认全目录扫描 |
| 修复前：干净 archive 放回产物后二次构建（A_FEEDBACK） | 739,709 | `628cc9e11424fa180800890c935466d4af3a853f1599b16941a3763c02a1f905` | 反馈污染导致字节与哈希漂移 |
| **修复后：干净 archive 空 `dist/` 构建 #1** | **685,479** | **`cc1bf939d2cebd461a69576cdc18070d2de1259347c0a0dc920300c255f44e16`** | 仅扫描 `src/`，0 外链 |
| **修复后：干净 archive 空 `dist/` 构建 #2** | **685,479** | **`cc1bf939d2cebd461a69576cdc18070d2de1259347c0a0dc920300c255f44e16`** | 与 #1 逐字节一致 |
| **修复后：干净 archive 放回 #1 产物后构建 #3（反馈测试）** | **685,479** | **`cc1bf939d2cebd461a69576cdc18070d2de1259347c0a0dc920300c255f44e16`** | 与 #1 逐字节一致，零反馈污染 |
| **修复后：含已提交 `dist/Case.html` 的完整工作树构建** | **685,479** | **`cc1bf939d2cebd461a69576cdc18070d2de1259347c0a0dc920300c255f44e16`** | 与干净 archive 构建逐字节一致 |

### 6.3 R4 回归门禁与三视口复验结果

| 检查项 | 命令 | 结果 | 实测摘要 |
|---|---|---|---|
| TypeScript 类型检查 | `npm run typecheck` | PASS (exit 0) | `tsc --noEmit` 0 错误 |
| 核心单元测试 | `npm test` | PASS (exit 0) | **136 / 136** 通过 |
| 离线单文件构建 | `npm run build` | PASS (exit 0) | `dist/Case.html`（685,479 bytes，0 外链） |
| 策略包与 A5 注入门禁 | `python3 test/policy.py` | PASS (exit 0) | 31 表、124 模拟测试、非法/残缺 ZIP 拦截、摘要、A5 与基线一致 |
| 三视口基础交互门禁 | `python3 test/view.py` | PASS (exit 0) | `1440 OK` / `1024 OK` / `390 OK`，0 pageerror |
| 无 DOM 业务控制器门禁 | `node test/screen.mjs` | PASS (exit 0) | `Screen controller OK, DOM-independent business flow` |
| 真实 Chromium 三视口复验 | Playwright `file://`（1440×940 / 1024×940 / 390×844） | PASS (exit 0) | **59 / 59** 全绿，0 pageerror，0 横向溢出，0 外部网络请求；三案 `#state`、`#ownerText`、唯一主操作首屏可见，1440/1024 桌面 `#legs` 首屏可见且无遮挡，正文字号 `>= 12px` |

### 6.4 R4 证据文件索引
- 构建可重复性报告：[r4/repro-build-report.json](./r4/repro-build-report.json)
- 三视口复验报告：[r4/viewport-report.json](./r4/viewport-report.json)
- 视口截图：
  - 1440×940：[r4/viewport-1440-bk2418.png](./r4/viewport-1440-bk2418.png)、[r4/viewport-1440-bk2436.png](./r4/viewport-1440-bk2436.png)
  - 1024×940：[r4/viewport-1024-bk2418.png](./r4/viewport-1024-bk2418.png)、[r4/viewport-1024-bk2436.png](./r4/viewport-1024-bk2436.png)
  - 390×844：[r4/viewport-390-bk2418.png](./r4/viewport-390-bk2418.png)、[r4/viewport-390-bk2436.png](./r4/viewport-390-bk2436.png)
