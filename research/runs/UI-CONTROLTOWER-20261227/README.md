# PortCore UI R5 控制塔重组验证证据（UI-CONTROLTOWER-20261227）

验证日期：2026-12-27  
分支：`feat/portcore-shadcn-controltower`  
离线产物：`dist/Case.html`（`693,285` bytes，`677.0 KB`，零外部运行时脚本/样式/CDN，内联 5 份 Geist Variable WOFF2 字体）

## 1. 自动化测试与契约验证
- `npm run typecheck` (`tsc --noEmit`)：通过
- `npm test`：136 / 136 通过（后端业务内核零改动）
- `npm run build`：通过
- `node test/screen.mjs`：通过（DOM-independent controller）
- `python3 test/view.py`：1440 / 1024 / 390 全通过
- `python3 test/policy.py`：31 tables, 124 simulated tests, incomplete, invalid ZIP, digest, A5 and baseline 全通过
- `python3 test/browser-flow.py http://127.0.0.1:4173/ research/runs/UI-CONTROLTOWER-20261227/browser-flow`：59 项断言、27 组快照全通过，日志见 [browser-flow/browser-log.json](./browser-flow/browser-log.json)

## 2. 构建确定性验证
详见 [repro-build-report.json](./repro-build-report.json)：
- 空 `dist` 首建：`dd5907ba7f5ec84651d28d6ae95a66e9927a49314191700250e8397134ec3101`（693,285 bytes）
- 保留产物再建：`dd5907ba7f5ec84651d28d6ae95a66e9927a49314191700250e8397134ec3101`（693,285 bytes）
- 完整工作树再建：`dd5907ba7f5ec84651d28d6ae95a66e9927a49314191700250e8397134ec3101`（693,285 bytes）

## 3. 多视口实测与交互审计
结构化报告见 [viewport-report.json](./viewport-report.json)：
- **1440×940**：BK-2436 / BK-2418 / BK-2451 与证据/记录页全部无横向溢出；状态、下一责任人、主操作与 `#legs`（底边 609–635px）全部位于首屏；每态主按钮数为 1；最小字号 12px。
- **1024×940**：BK-2436 / BK-2418 / BK-2451 与证据/记录页全部无横向溢出；`#legs` 完整在首屏内（底边 628–655px <= 940px）；状态、下一责任人与主操作均在首屏内；每态主按钮数为 1；最小字号 12px。
- **390×844**：BK-2436 / BK-2418 / BK-2451 与证据/记录页全部无横向溢出；状态、下一责任人与唯一主操作（底边 640–660px <= 844px）全部位于首屏；最小字号 12px。
- **交互校验**：时间线航段详情展开、展开后 `#legs button` 保持 5 个、`#routeForm` 展开与缺依据禁用、`#moreActions` 打开弹窗与校验报错、`Escape` 关闭弹窗、键盘焦点管理全部通过；全程 `pageerror` 与 `console.error` 均为 0。

## 4. 关键截图清单
- 桌面 1440×940：`viewport-1440-process-bk-2436-viewport.png`、`viewport-1440-process-bk-2418-viewport.png`、`viewport-1440-process-bk-2451-viewport.png`、`viewport-1440-bk2436-routeform-expanded.png`、`viewport-1440-evidence.png`、`viewport-1440-records.png`
- 中屏 1024×940：`viewport-1024-process-bk-2436-viewport.png`、`viewport-1024-process-bk-2418-viewport.png`、`viewport-1024-process-bk-2451-viewport.png`、`viewport-1024-evidence.png`、`viewport-1024-records.png`
- 移动 390×844：`viewport-390-process-bk-2436-viewport.png`、`viewport-390-process-bk-2418-viewport.png`、`viewport-390-process-bk-2451-viewport.png`、`viewport-390-evidence.png`、`viewport-390-records.png`
