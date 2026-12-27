"""PortCore R10 Demo Chain E2E Verification & Real-Product Screenshot Capture.

Runs the full BK-2436 walkthrough and all negative checks required by
design/sheet-style/R10-DEMO-ADDENDUM.md against the real built dist/Case.html.
"""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright
import argparse
import hashlib
import json
import re
import threading

ROOT = Path(__file__).resolve().parents[1]
ARTIFACT = ROOT / "dist" / "Case.html"


def clean(v: str) -> str:
    return re.sub(r"\s+", " ", v).strip()


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def start_static_server(directory: Path):
    class QuietHandler(SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(directory), **kwargs)

        def do_GET(self):
            if self.path == "/favicon.ico":
                self.send_response(204)
                self.end_headers()
                return
            super().do_GET()

        def log_message(self, format, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), QuietHandler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, f"http://127.0.0.1:{port}/Case.html"


def run_demo_chain(capture_dir: Path | None = None):
    assert ARTIFACT.exists(), f"Missing built artifact: {ARTIFACT}"
    artifact_sha = sha256_file(ARTIFACT)

    if capture_dir is not None:
        capture_dir.mkdir(parents=True, exist_ok=True)

    server, url = start_static_server(ARTIFACT.parent)
    evidence_entries = []
    checks = []
    errors = []

    def record_check(name: str, cond: bool, detail: str = ""):
        checks.append({"check": name, "pass": bool(cond), "detail": detail})
        assert cond, f"FAILED [{name}]: {detail}"

    def assert_min_font_14(page):
        bad = page.evaluate("""() => {
            const out = [];
            const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
            const seen = new Set();
            while (w.nextNode()) {
                const n = w.currentNode;
                if (!n.nodeValue || !n.nodeValue.trim()) continue;
                const el = n.parentElement;
                if (!el || seen.has(el) || el.closest('.sr-only')) continue;
                seen.add(el);
                const cs = getComputedStyle(el);
                if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
                const r = el.getBoundingClientRect();
                if (r.width === 0 || r.height === 0) continue;
                const fs = parseFloat(cs.fontSize);
                if (fs < 13.99) out.push(el.tagName + ':' + fs + ':' + n.nodeValue.trim().slice(0, 24));
            }
            return out;
        }""")
        record_check("all visible text >= 14px", not bad, str(bad[:5]))

    def capture(page, filename: str, scenario: str, prerequisites: list[str], visible_values: dict, viewport: dict, full_page: bool = False):
        if capture_dir is None:
            return
        out_path = capture_dir / filename
        page.screenshot(path=out_path, full_page=full_page)
        evidence_entries.append({
            "file": filename,
            "scenario": scenario,
            "prerequisites": prerequisites,
            "visibleValues": visible_values,
            "viewport": f"{viewport['width']}x{viewport['height']}",
            "fullPage": full_page,
            "sourceArtifact": "dist/Case.html",
            "sourceArtifactSha256": artifact_sha,
            "screenshotSha256": sha256_file(out_path),
            "simulatedData": True,
        })

    try:
        with sync_playwright() as pw:
            try:
                browser = pw.chromium.launch(channel="chrome")
            except Exception:
                browser = pw.chromium.launch()
            context = browser.new_context(viewport={"width": 1440, "height": 900})
            page = context.new_page()
            page.set_default_timeout(5000)
            page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
            page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)

            def radix_select(selector: str, value: str):
                page.click(selector)
                page.locator(f'[data-slot="select-item"][data-value="{value}"]').first.click()
                page.wait_for_timeout(40)

            def click_action(action_id: str):
                direct = page.locator(f"button#{action_id}")
                if direct.is_visible():
                    direct.click()
                else:
                    page.click("#moreActions")
                    menu = page.locator('[data-slot="dropdown-menu-content"]')
                    menu.wait_for(state="visible")
                    page.locator(f'[role="menuitem"]#{action_id}').click()
                page.wait_for_timeout(50)

            def submit_flow(note: str, kind=None, occurred=None, bill=None, check_box: bool = True):
                if kind is not None:
                    radix_select("#flowKind", kind)
                if occurred is not None:
                    page.fill("#flowOccur", occurred)
                if bill is not None:
                    radix_select("#flowBill", bill)
                page.fill("#flowNote", note)
                checked = page.locator("#flowCheck").get_attribute("aria-checked") == "true"
                if check_box and not checked:
                    page.click("#flowCheck")
                elif not check_box and checked:
                    page.click("#flowCheck")
                page.click("#flowSubmit")
                page.wait_for_timeout(80)

            def expand_case(case_id: str):
                row = page.locator(f'[data-case-row="{case_id}"]')
                if row.get_attribute("data-expanded") != "true":
                    page.locator(f'[data-case-toggle="{case_id}"]').click()
                    page.wait_for_timeout(60)

            # ── Step 1: Default MSC-style case list ───────────────────────
            page.goto(url)
            page.wait_for_timeout(80)
            # Seed an unrelated localStorage key to prove reset never clears unrelated keys
            page.evaluate("localStorage.setItem('unrelated_partner_pref', 'stay-intact-42')")
            page.click("#resetDemoBtn")
            page.wait_for_timeout(60)

            record_check("demo label visible", "模拟数据 / Demo" in page.inner_text("#demoDataBadge"))
            record_check("visible product name 港序 removed", "港序" not in page.title() and "港序" not in page.inner_text("body"))
            record_check("demo clock defaults to 2026-12-23T12:10", page.input_value("#demoClockInput") == "2026-12-23T12:10")
            record_check(
                "no decorative colored dot prefixes in list rows",
                page.locator('#list .rounded-full.size-2, #list .rounded-full.size-2\\.5').count() == 0,
            )
            record_check("3 seeded rows rendered", page.locator("[data-case-row]").count() == 3)
            record_check("default state has 0 expanded rows", page.locator('[data-expanded="true"]').count() == 0)
            bk2436_text = clean(page.inner_text('[data-case-row="BK-2436"]'))
            record_check(
                "Step 1: BK-2436 row shows HBL-2436 & HBL-2436B under same booking/container",
                all(tok in bk2436_text for tok in ["BK-2436", "BK-2436-BKG", "HBL-2436", "HBL-2436B", "PCOU 362436 2", "CORAL SEA", "018E"]),
                bk2436_text,
            )
            record_check("no horizontal overflow on default list", page.evaluate("document.documentElement.scrollWidth <= innerWidth"))
            assert_min_font_14(page)

            # Negative check: READY case (BK-2418) has 0 automatic executions
            bk2418_exec_count = page.evaluate("""() => {
                const c = window.__portcore.controller;
                const f = c.flowFor();
                return f.actions.filter(a => a.type === 'execution-receipt').length;
            }""")
            record_check("Negative check: READY never auto-executes on load", bk2418_exec_count == 0)

            capture(
                page,
                "01-case-records.png",
                "默认 MSC 风格案件排期列表（模拟数据）",
                ["初始加载 dist/Case.html", "未展开任何行"],
                {
                    "demoBadge": clean(page.inner_text("#demoDataBadge")),
                    "rowCount": 3,
                    "bk2436Row": bk2436_text,
                },
                {"width": 1440, "height": 900},
                full_page=False,
            )

            # ── Step 2: Expand ONLY BK-2436 into OOCL vertical timeline ──
            expand_case("BK-2436")
            record_check("Step 2: only BK-2436 expanded", page.locator('[data-expanded="true"]').count() == 1)
            record_check("Step 2: OOCL timeline shows conflict node", page.locator('#ooclTimeline [data-node="anomaly-conflict"]').is_visible())
            record_check("Step 2: OOCL timeline shows human gate", page.locator('#ooclTimeline [data-node="human-gate"]').is_visible())
            record_check("Step 2: two conflicting compare cards visible", page.locator("#compare button").count() == 2)
            assert_min_font_14(page)
            page.locator('[data-case-row="BK-2436"]').scroll_into_view_if_needed()
            page.wait_for_timeout(40)

            capture(
                page,
                "02-bk2436-expanded.png",
                "BK-2436 原地展开（OOCL 单轴竖向时间轴、同号冲突与人工关口）",
                ["点击 BK-2436 案件行"],
                {
                    "expandedRows": 1,
                    "flowState": clean(page.inner_text("#flowState")),
                    "decisionTitle": clean(page.inner_text("#decisionTitle")),
                    "owner": clean(page.inner_text("#ownerText")),
                    "timelineNodes": page.locator("#ooclTimeline .oocl-axis-row").count(),
                },
                {"width": 1440, "height": 900},
                full_page=False,
            )

            # ── Step 3: Select anomaly conflict node ──────────────────────
            page.locator('#ooclTimeline [data-node="anomaly-conflict"]').click()
            page.wait_for_timeout(50)
            inspector_text = clean(page.inner_text("#nodeInspector"))
            record_check(
                "Step 3: conflict detail shows source, occurred/received times (Chinese labels + data-field), and both verbatim receipts",
                all(tok in inspector_text for tok in [
                    "船公司",
                    "RC-2436-03",
                    "发生时间",
                    "接收时间",
                    "本箱已装上 CORAL SEA 018E",
                    "本箱仍在堆场，尚未装船",
                ])
                and page.locator('#nodeInspector [data-field="occurredAt"]').count() >= 2
                and page.locator('#nodeInspector [data-field="receivedAt"]').count() >= 2,
                inspector_text,
            )
            page.locator("#nodeInspector").scroll_into_view_if_needed()
            page.wait_for_timeout(40)

            capture(
                page,
                "03-conflict-detail.png",
                "选中同号冲突异常节点，展开冲突双原文与发生/接收时间差",
                ["BK-2436 已展开", "点击时间轴上 RC-2436-03 冲突节点"],
                {
                    "inspector": inspector_text[:280],
                },
                {"width": 1440, "height": 900},
                full_page=False,
            )
            page.keyboard.press("Escape")
            page.wait_for_timeout(30)

            # ── Step 4: Manual route decision -> 04 ───────────────────────
            page.click("#editRoute")
            radix_select("#check0", "false")
            radix_select("#check1", "true")
            page.fill("#reason", "船公司书面回复首程未装船，码头回复重箱已在场内，按 04 路径确认分流。")
            page.click("#submitRoute")
            page.wait_for_timeout(60)

            flow_state_04 = clean(page.inner_text("#flowState"))
            decision_04 = clean(page.inner_text("#decisionTitle"))
            owner_04 = clean(page.inner_text("#ownerText"))
            record_check(
                "Step 4: manual route decision updates decision, stage, and owner",
                flow_state_04.startswith("04") and "04" in decision_04 and "授权" in owner_04,
                f"{flow_state_04} | {decision_04} | {owner_04}",
            )
            page.locator('[data-case-row="BK-2436"]').scroll_into_view_if_needed()
            page.wait_for_timeout(40)

            capture(
                page,
                "04-manual-decision.png",
                "人工确认 04 分流路径后的状态、责任方与时间轴留痕",
                ["核对责任方书面回复后提交 H01=否、H02=是"],
                {
                    "flowState": flow_state_04,
                    "decisionTitle": decision_04,
                    "owner": owner_04,
                    "phases": clean(page.inner_text("#phaseLine")),
                },
                {"width": 1440, "height": 900},
                full_page=False,
            )

            # ── Step 5 & 6 (part A): Verify both bills, invalid auth feedback, blocked review ─
            bill_panel_before = clean(page.inner_text("#billAuthPanel"))
            record_check(
                "Step 5: both HBL-2436 and HBL-2436B auth states & seeded reply visible",
                all(tok in bill_panel_before for tok in ["HBL-2436", "未回复", "HBL-2436B", "部分同意", "客户只回复船期可以调整"]),
                bill_panel_before,
            )

            # Negative check: invalid/incomplete authorization gives visible actionable feedback
            click_action("authBtn")
            submit_flow("太短", bill="HBL-2436", check_box=False)
            auth_err = clean(page.inner_text("#flowError"))
            record_check("Negative check: unchecked/short auth produces visible feedback", "请先勾选" in auth_err and page.locator("#flowForm").is_visible(), auth_err)
            page.click("#flowCancel")
            page.wait_for_timeout(40)

            # Step 6a: Execution review MUST block before complete authorization
            click_action("executeBtn")
            submit_flow("两票尚未完成全部授权，先执行复核以验证可读阻断原因与留痕。")
            block_err = clean(page.inner_text("#flowError"))
            record_check("Step 6a: execution review blocks with readable reason before full auth", "复核阻断" in block_err and page.locator("#flowForm").is_visible(), block_err)
            page.click("#flowCancel")
            page.wait_for_timeout(40)

            # Step 5b: Authorize HBL-2436 and HBL-2436B (referencing seeded reply for HBL-2436B)
            page.locator('[data-authorize-bill="HBL-2436"]').click()
            page.wait_for_timeout(40)
            submit_flow("HBL-2436 客户书面确认同意 V1 方案船期、1200 CNY 费用及退关移箱操作范围。", bill="HBL-2436")
            page.locator('[data-authorize-bill="HBL-2436B"]').click()
            page.wait_for_timeout(40)
            submit_flow("HBL-2436B 客户在原船期同意基础上补充财务书面确认，完整授权船期、费用与操作范围。", bill="HBL-2436B")

            bill_panel_after = clean(page.inner_text("#billAuthPanel"))
            record_check(
                "Step 5b: both HBL-2436 and HBL-2436B fully authorized (2/2)",
                "2/2" in bill_panel_after and bill_panel_after.count("完整授权") >= 2,
                bill_panel_after,
            )
            page.locator("#billAuthPanel").scroll_into_view_if_needed()
            page.wait_for_timeout(40)

            capture(
                page,
                "05-authorization.png",
                "同箱两票（HBL-2436 / HBL-2436B）逐票客户完整授权结果",
                ["已确认 04 路径", "分别录入 HBL-2436 与 HBL-2436B 完整授权"],
                {
                    "billAuthPanel": bill_panel_after[:300],
                    "phases": clean(page.inner_text("#phaseLine")),
                },
                {"width": 1440, "height": 900},
                full_page=False,
            )

            # ── Step 6b: Execution review ALLOWS after prerequisites complete ─
            click_action("executeBtn")
            submit_flow("两票完整授权、1200 CNY 预算内报价、已确认舱位与四项核实许可均已逐票复核。")
            review_panel_text = clean(page.inner_text("#executionReviewPanel"))
            record_check(
                "Step 6b: execution review shows both earlier block and current allow",
                "复核阻断" in review_panel_text and "允许办理" in review_panel_text,
                review_panel_text,
            )
            # Negative check: READY / allowed review does NOT auto-record execution receipt
            record_check(
                "Negative check: allowed review does not auto-execute receipt",
                "办理回执 未登记" in clean(page.inner_text("#phaseLine")) and page.locator("button#receiptBtn").is_visible(),
                clean(page.inner_text("#phaseLine")),
            )
            page.locator("#executionReviewPanel").scroll_into_view_if_needed()
            page.wait_for_timeout(40)

            capture(
                page,
                "06-execution-review.png",
                "执行复核结果（先阻断留痕、补齐两票授权后允许办理，且不自动执行）",
                ["授权未齐前触发一次阻断复核", "两票授权齐备后再次复核放行"],
                {
                    "executionReviewPanel": review_panel_text[:320],
                    "nextPrimaryButton": clean(page.inner_text("button#receiptBtn")),
                },
                {"width": 1440, "height": 900},
                full_page=False,
            )

            # ── Step 7: Register execution receipt ────────────────────────
            click_action("receiptBtn")
            submit_flow("报关行与码头返回实际操作号 OP-2436-01，退关移箱办理已按复核范围落盘。")
            timeline_text_after_receipt = clean(page.inner_text("#ooclTimeline"))
            record_check(
                "Step 7: execution receipt OP-2436-01 visible in vertical timeline and dossier",
                "OP-2436-01" in timeline_text_after_receipt and "办理回执 已登记" in clean(page.inner_text("#phaseLine")),
                timeline_text_after_receipt[:250],
            )
            page.locator('#ooclTimeline [data-node="action-execution-receipt"]').scroll_into_view_if_needed()
            page.wait_for_timeout(40)

            capture(
                page,
                "07-receipt-timeline.png",
                "实际办理回执 OP-2436-01 写入单轴时间轴与案件记录",
                ["执行复核已允许", "人工登记实际办理回执"],
                {
                    "receiptHighlight": clean(page.inner_text("#executionReceiptPanel")),
                    "phases": clean(page.inner_text("#phaseLine")),
                },
                {"width": 1440, "height": 900},
                full_page=False,
            )

            # ── Step 8: Negative check for future occurredAt + horizontal error layout across viewports ─
            click_action("evidenceBtn")
            submit_flow("模拟补录未来时间的装船回执，验证水平多行报错排版。", kind="LOADED", occurred="2026-12-25T16:00")
            future_err = clean(page.inner_text("#flowError"))
            err_box_desktop = page.locator("#flowError").bounding_box()
            record_check(
                "R11 fix: receipt error rejects future occurredAt and renders horizontally on desktop",
                "不能晚于当前系统时间" in future_err
                and err_box_desktop is not None
                and err_box_desktop["width"] >= 260
                and err_box_desktop["height"] < 90,
                f"{future_err} | {err_box_desktop}",
            )
            capture(
                page,
                "11-receipt-error-horizontal.png",
                "补证弹窗未来时间报错（水平正常换行，不逐字竖排）",
                ["系统时间默认 2026-12-23 12:10", "输入 2026-12-25 16:00 提交补证"],
                {
                    "error": future_err,
                    "box": err_box_desktop,
                },
                {"width": 1440, "height": 900},
                full_page=False,
            )
            page.set_viewport_size({"width": 390, "height": 844})
            page.wait_for_timeout(50)
            err_box_mobile = page.locator("#flowError").bounding_box()
            record_check(
                "R11 fix: receipt error renders horizontally on 390px mobile without overflow",
                err_box_mobile is not None
                and err_box_mobile["width"] >= 200
                and err_box_mobile["height"] < 120
                and page.evaluate("document.documentElement.scrollWidth <= innerWidth"),
                str(err_box_mobile),
            )
            page.set_viewport_size({"width": 1024, "height": 900})
            page.wait_for_timeout(50)
            err_box_tablet = page.locator("#flowError").bounding_box()
            record_check(
                "R11 fix: receipt error renders horizontally on 1024px tablet",
                err_box_tablet is not None
                and err_box_tablet["width"] >= 260
                and err_box_tablet["height"] < 90,
                str(err_box_tablet),
            )
            page.set_viewport_size({"width": 1440, "height": 900})
            page.wait_for_timeout(40)
            page.click("#flowCancel")
            page.wait_for_timeout(40)

            # ── Step 8b: Append stage-advancing evidence at equal time -> stale signoff ──
            click_action("evidenceBtn")
            submit_flow("船公司补传正式装船回执，集装箱已装上续程船舶。", kind="LOADED", occurred="2026-12-23T12:10")
            stale_flow_state = clean(page.inner_text("#flowState"))
            stale_blocker = clean(page.inner_text("#blockerText"))
            record_check(
                "Step 8: stage-advancing LOADED evidence marks manual signoff stale",
                stale_flow_state.startswith("05") and "签认需重审" in stale_flow_state and "重审" in stale_blocker,
                f"{stale_flow_state} | {stale_blocker}",
            )

            # Negative check: earlier replay cursor hides future LOADED receipt and keeps signoff current
            page.click("#prev")
            page.wait_for_timeout(50)
            rewound_timeline = clean(page.inner_text("#ooclTimeline"))
            rewound_state = clean(page.inner_text("#flowState"))
            rewound_count = clean(page.inner_text("#count"))
            record_check(
                "Negative check: earlier replay cursor hides future LOADED receipt",
                "集装箱已装上续程船舶" not in rewound_timeline
                and "LOADED-BK-2436-2-M" not in rewound_timeline
                and "签认需重审" not in rewound_state
                and rewound_count == "6 / 7",
                f"{rewound_state} | {rewound_count}",
            )
            page.click("#next")
            page.wait_for_timeout(50)

            # Append post-loading evidence up to SIGN
            for kind, note, occ in [
                ("ARRIVED", "目的港代理回执：续程船已抵达长滩港。", "2026-12-23T12:04"),
                ("AVAILABLE", "目的港代理回执：集装箱已完成放行并可提货。", "2026-12-23T12:06"),
                ("DELIVERED", "派送车队回执：集装箱已送达收货人指定仓库。", "2026-12-23T12:08"),
                ("SIGN", "收货人正式签收凭证已回收，费用结算单随凭证归档。", "2026-12-23T12:09"),
            ]:
                click_action("evidenceBtn")
                submit_flow(note, kind=kind, occurred=occ)

            # Verify stale signoff blocks closure before re-confirmation
            click_action("closeBtn")
            submit_flow("尝试在旧签认未重审前结案，应被明确阻断。")
            stale_close_err = clean(page.inner_text("#flowError"))
            record_check("Step 8b: stale manual signoff blocks closure", "结案阻断" in stale_close_err and "重审" in stale_close_err, stale_close_err)
            page.click("#flowCancel")
            page.wait_for_timeout(40)

            # ── Step 9: Explicit re-confirmation restores manual currency ─
            page.click("#editRoute")
            radix_select("#check0", "true")
            page.fill("#reason", "已重审船公司正式装船与后续签收凭证，确认按已装船事实更新人工签认。")
            page.click("#submitRoute")
            page.wait_for_timeout(60)
            reconfirmed_state = clean(page.inner_text("#flowState"))
            record_check("Step 9: explicit re-confirmation restores manual currency", "签认需重审" not in reconfirmed_state, reconfirmed_state)

            # ── Step 10: Close case after all prerequisites pass ──────────
            click_action("closeBtn")
            submit_flow("重审已完成，核验签收凭证与 HBL-2436 / HBL-2436B 两票全额费用授权无误，执行结案。")
            closed_state = clean(page.inner_text("#flowState"))
            closed_owner = clean(page.inner_text("#ownerText"))
            record_check(
                "Step 10: case closes into read-only state",
                closed_state.startswith("已结案") and closed_owner == "已结案" and not page.locator("#editRoute").is_visible(),
                f"{closed_state} | {closed_owner}",
            )
            page.locator('[data-case-row="BK-2436"]').scroll_into_view_if_needed()
            page.wait_for_timeout(40)

            capture(
                page,
                "08-closed-case.png",
                "BK-2436 重审并完成签收结案核对后的已结案只读状态",
                ["补传 LOADED/ARRIVED/AVAILABLE/DELIVERED/SIGN 证据", "重审签认", "提交签收结案核对"],
                {
                    "flowState": closed_state,
                    "owner": closed_owner,
                    "phases": clean(page.inner_text("#phaseLine")),
                },
                {"width": 1440, "height": 900},
                full_page=False,
            )

            # ── Step 11: Export JSON & verify exact real append order ─────
            with page.expect_download() as dl:
                page.click("#export")
            exported = json.loads(dl.value.path().read_text("utf8"))
            exported_action_types = [row["type"] for row in exported["flow"]["timeline"] if row["type"] != "receipt"]
            expected_order = [
                "manual-route",
                "execution-review",
                "manual-authorization",
                "manual-authorization",
                "execution-review",
                "execution-receipt",
                "manual-close",
                "manual-route",
                "manual-close",
            ]
            record_check(
                "Step 11: exported JSON preserves exact real append order of all manual/auth/review/receipt/close actions",
                exported_action_types == expected_order and len(exported["receipts"]) == 11 and exported["flow"]["closed"] is True,
                str(exported_action_types),
            )

            # Negative check: Switching cases never mixes bills, boxes or flows
            expand_case("BK-2451")
            bk2451_timeline = clean(page.inner_text("#ooclTimeline"))
            bk2451_bills = clean(page.inner_text("#billAuthPanel"))
            record_check(
                "Negative check: switching to BK-2451 never leaks BK-2436 bills/box/actions",
                "HBL-2451" in bk2451_bills and "HBL-2436" not in bk2451_bills and "OP-2436-01" not in bk2451_timeline,
                bk2451_bills,
            )
            expand_case("BK-2436")
            record_check(
                "Negative check: switching back to BK-2436 preserves closed flow cleanly",
                clean(page.inner_text("#flowState")).startswith("已结案") and "BK-2451" not in clean(page.inner_text("#ooclTimeline")),
            )

            # ── Step 12a: Reload restores persisted state ─────────────────
            page.reload()
            page.wait_for_timeout(100)
            record_check(
                "Step 12a: reload restores expanded BK-2436 closed state & receipts",
                page.locator('[data-case-row="BK-2436"]').get_attribute("data-expanded") == "true"
                and clean(page.inner_text("#flowState")).startswith("已结案")
                and clean(page.inner_text("#count")) == "11 / 11",
                f"{clean(page.inner_text('#flowState'))} | {clean(page.inner_text('#count'))}",
            )

            # ── Step 12b: Reset clears ONLY PortCore key & restores seeded state ─
            page.click("#resetDemoBtn")
            page.wait_for_timeout(80)
            storage_after_reset = page.evaluate("""() => ({
                portcoreKey: localStorage.getItem('portcore.demo.state.v1'),
                unrelatedKey: localStorage.getItem('unrelated_partner_pref'),
            })""")
            record_check(
                "Step 12b: reset clears ONLY PortCore key and preserves unrelated localStorage",
                storage_after_reset["portcoreKey"] is None and storage_after_reset["unrelatedKey"] == "stay-intact-42",
                str(storage_after_reset),
            )
            record_check(
                "Step 12b: seeded state restored (collapsed list, BK-2436 back to conflict/0 of 2 auth)",
                page.locator('[data-expanded="true"]').count() == 0
                and "回执待核查" in clean(page.inner_text('[data-case-row="BK-2436"]'))
                and "授权 0/2" in clean(page.inner_text('[data-case-row="BK-2436"]')),
                clean(page.inner_text('[data-case-row="BK-2436"]')),
            )

            # ── Capture 09-mobile-expanded.png (390x844) ──────────────────
            page.set_viewport_size({"width": 390, "height": 844})
            page.wait_for_timeout(60)
            expand_case("BK-2436")
            page.wait_for_timeout(60)
            record_check("Mobile 390x844 has zero horizontal overflow", page.evaluate("document.documentElement.scrollWidth <= innerWidth"))
            assert_min_font_14(page)
            page.locator("#expandedCasePanel").scroll_into_view_if_needed()
            page.wait_for_timeout(40)

            capture(
                page,
                "09-mobile-expanded.png",
                "390x844 移动端展开 BK-2436 单轴时间轴与详情（无横向溢出）",
                ["重置至初始模拟状态", "切换 390x844 视口并展开 BK-2436"],
                {
                    "scrollWidth": page.evaluate("document.documentElement.scrollWidth"),
                    "innerWidth": page.evaluate("innerWidth"),
                    "flowState": clean(page.inner_text("#flowState")),
                },
                {"width": 390, "height": 844},
                full_page=False,
            )

            # ── Capture 12-tablet-1024.png + 13-evidence-swimlane.png + 14-unified-records.png ─
            page.set_viewport_size({"width": 1024, "height": 900})
            page.wait_for_timeout(60)
            expand_case("BK-2436")
            page.wait_for_timeout(50)
            branch_boxes = page.evaluate("""() => Array.from(document.querySelectorAll('#compare button')).map(el => {
                const r = el.getBoundingClientRect();
                return {w: Math.round(r.width), h: Math.round(r.height)};
            })""")
            record_check(
                "UX-28: 1024px tablet conflict branches have full readable width without character-by-character wrap",
                len(branch_boxes) == 2 and all(b["w"] >= 220 and b["h"] < 200 for b in branch_boxes)
                and page.evaluate("document.documentElement.scrollWidth <= innerWidth"),
                str(branch_boxes),
            )
            capture(
                page,
                "12-tablet-1024.png",
                "1024px 平板展开 BK-2436 单栏布局（无逐字换行）",
                ["重置至初始状态", "1024x900 展开 BK-2436"],
                {"branchBoxes": branch_boxes},
                {"width": 1024, "height": 900},
                full_page=False,
            )

            page.set_viewport_size({"width": 1440, "height": 900})
            page.wait_for_timeout(50)
            page.click("#tab-evidence")
            page.wait_for_timeout(50)
            capture(
                page,
                "13-evidence-swimlane.png",
                "回执原文页（延迟泳道与冲突对比，无绿胶囊）",
                ["BK-2436 展开", "切换到回执原文页签"],
                {"total": clean(page.inner_text("#total"))},
                {"width": 1440, "height": 900},
                full_page=False,
            )
            page.click("#tab-records")
            page.wait_for_timeout(50)
            capture(
                page,
                "14-unified-records.png",
                "操作留痕页（合并后的单一操作与回执台账）",
                ["BK-2436 展开", "切换到操作留痕页签"],
                {"count": clean(page.inner_text("#flowTimelineCount"))},
                {"width": 1440, "height": 900},
                full_page=False,
            )
            page.click("#tab-process")
            page.wait_for_timeout(40)

            # ── Capture 10-dark-mode.png (1440x900) ───────────────────────
            page.set_viewport_size({"width": 1440, "height": 900})
            page.wait_for_timeout(60)
            page.click("#themeToggle")
            page.wait_for_timeout(80)
            is_dark = page.evaluate("document.documentElement.classList.contains('dark')")
            record_check("Dark mode toggles cleanly on html.dark", is_dark)
            assert_min_font_14(page)
            page.locator('[data-case-row="BK-2418"]').scroll_into_view_if_needed()
            page.wait_for_timeout(40)

            capture(
                page,
                "10-dark-mode.png",
                "暗色模式下的 MSC 案件列表与 BK-2436 展开时间轴",
                ["切换至 1440x900 视口", "点击顶部深色主题切换按钮"],
                {
                    "darkClassActive": is_dark,
                    "expandedCase": "BK-2436",
                    "flowState": clean(page.inner_text("#flowState")),
                },
                {"width": 1440, "height": 900},
                full_page=False,
            )

            # Clean reset after dark-mode screenshot
            page.click("#resetDemoBtn")
            page.wait_for_timeout(40)

            record_check("no browser console/page errors", not errors, str(errors))
            browser.close()
    finally:
        server.shutdown()

    if capture_dir is not None:
        evidence_payload = {
            "schema": "portcore.r10.demo-evidence.v1",
            "simulatedData": True,
            "disclaimer": "All records, receipts, authorizations and screenshots come from local simulated demo fixtures built into dist/Case.html. No real backend, real carrier credentials, or real AI execution is claimed.",
            "sourceArtifact": "dist/Case.html",
            "sourceArtifactSha256": artifact_sha,
            "checksPassed": len(checks),
            "checks": checks,
            "screenshots": evidence_entries,
        }
        (capture_dir / "demo-evidence.json").write_text(
            json.dumps(evidence_payload, ensure_ascii=False, indent=2) + "\n",
            "utf8",
        )

    print(f"demo-chain OK: {len(checks)} checks passed, {len(evidence_entries)} screenshots captured, artifact SHA-256={artifact_sha}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--capture-dir", type=Path, default=None)
    args = parser.parse_args()
    run_demo_chain(args.capture_dir)
