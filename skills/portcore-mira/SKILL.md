---
name: portcore-mira
description: 港序案件详情、数据图和工作台统一使用的浅色高密度界面规则。
---
# 案件工作台
先读 skills/basecoat/SKILL.md 和 .skeinn/design/case-view.md。唯一组件基线为 Basecoat Mira。组件结构查 node_modules/basecoat-css/dist/components，按钮用 data-variant、data-size。仅构建时读取本地包。
1. 桌面侧栏约 17%，暖灰 #f6f5f3，激活项白底，功能分组细线。顶部 52px 面包屑和搜索。标题与一个主操作并排。
2. 正文 13–14px，标题 23px，数据 20px，Geist 搭配系统中文，数字等宽。图标只用 Lucide 15–17px 线条。同级间距 12px，薄线和 8px 圆角。黑白承担层级，绿、琥珀仅表达业务结果。
3. 首行四项一眼能读完。中部约 2:1 画时间与原文，底部通栏表格。点阵每格必须能解释业务量。没有数据就留空，不画假趋势、船形装饰或营销横幅。
4. 键盘可选行，历史行仅切换凭证。回放改变可见事实。冲突同屏双原文。窄屏摘要两列，主图与原文上下排列。
5. npm ci --ignore-scripts，npm test，npm run build，python test/view.py。人工检查 1440 和 390 像素截图，对照首屏表格露出、长编号、空搜索和冲突状态。