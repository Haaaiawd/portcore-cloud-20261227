# Shadcn UI 组件清单与实际使用核验

本目录依据官方 `shadcn@3.8.5` CLI（`new-york` 风格、Tailwind CSS v4、`cssVariables: true`、Lucide 图标、`components.json`）生成 `src/components/ui/` 组件源码，原始 CLI 日志见 [shadcn-cli.log](./shadcn-cli.log)。

## 组件使用矩阵

| 组件文件 | 导出符号 | 产品实际 import 位置 | 实际业务用途 | 状态 |
|---|---|---|---|---|
| `src/components/ui/button.tsx` | `Button` | `App.tsx`, `ProcessPage.tsx`, `EvidencePage.tsx`, `RecordsPage.tsx`, `FlowDialog.tsx`, `dialog.tsx` | 主操作按钮、导出、回放控制、筛选切换、弹窗提交/取消 | 已使用 |
| `src/components/ui/card.tsx` | `Card` | `ProcessPage.tsx`, `EvidencePage.tsx`, `RecordsPage.tsx` | 顶部指标聚合条、运输进程、箱况确认/冲突卡、办理与跟踪卡、证据图/原文卡、时间线与明细表容器 | 已使用 |
| `src/components/ui/tabs.tsx` | `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent` | `App.tsx` | 当前案件「处理 / 证据 / 记录」三级子页面切换（`variant="line"`） | 已使用 |
| `src/components/ui/badge.tsx` | `Badge` | `App.tsx`, `ProcessPage.tsx`, `EvidencePage.tsx`, `RecordsPage.tsx` | 案件头状态、流程状态、许可/授权/复核语义标签、回执状态与人工详情标记 | 已使用 |
| `src/components/ui/table.tsx` | `Table`, `TableHeader`, `TableBody`, `TableRow`, `TableHead`, `TableCell` | `RecordsPage.tsx` | 回执明细表（支持排序、筛选结果联动与点击跳转原文） | 已使用 |
| `src/components/ui/select.tsx` | `Select`, `SelectTrigger`, `SelectValue`, `SelectContent`, `SelectItem` | `ProcessPage.tsx`, `FlowDialog.tsx` | 箱况三问分流选择、A5 追加策略事实选择、补证回执类型与受影响分提单选择 | 已使用 |
| `src/components/ui/input.tsx` | `Input` | `EvidencePage.tsx`, `FlowDialog.tsx` | 证据搜索框（编号/来源/原文）与业务发生/计划截止时间输入 | 已使用 |
| `src/components/ui/textarea.tsx` | `Textarea` | `ProcessPage.tsx`, `FlowDialog.tsx` | 人工分流核实依据、流程操作/授权/暂停/重评/结案说明 | 已使用 |
| `src/components/ui/checkbox.tsx` | `Checkbox` | `FlowDialog.tsx` | 人工核对声明强制勾选 | 已使用 |
| `src/components/ui/alert.tsx` | `Alert`, `AlertTitle`, `AlertDescription` | `ProcessPage.tsx`, `FlowDialog.tsx` | 办理与跟踪「可继续与阻断」语义告警卡、流程弹窗阻断/校验错误提示 | 已使用 |
| `src/components/ui/separator.tsx` | `Separator` | `App.tsx` | 侧栏底部角色区分隔线 | 已使用 |
| `src/components/ui/dialog.tsx` | `Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogDescription`, `DialogFooter` | `FlowDialog.tsx` | 授权、复核、办理回执、补证、暂停/恢复、失约重评、结案核对统一弹窗 | 已使用 |
| `src/components/ui/dropdown-menu.tsx` | `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem` | `ProcessPage.tsx` | 「更多操作」菜单，收纳当前状态非主操作动作，保证每状态突出单一主操作 | 已使用 |
| `src/components/ui/sheet.tsx` | `Sheet` 等 | 未直接 import | 与 `Dialog` 同属 `Dialog-or-Sheet` 类别，由 CLI 一并生成保留；当前产品使用 `Dialog` 作为统一操作弹窗，移动端案件切换保留直接可见横条以确保单手切换与自动化可达性 | CLI 生成保留 |

## 运行时依赖核验
- 已移除 Basecoat 运行时（构建产物 `dist/Case.html` 中 0 处 `basecoat` 引用）。
- 运行时依赖仅包含：React 19、Radix UI、Lucide React、class-variance-authority、cn、`@fontsource-variable/geist`（全量 woff2 内联）。
- 无任何外部 `<script src>`、`<link rel="stylesheet">` 或 CDN 字体外链。
