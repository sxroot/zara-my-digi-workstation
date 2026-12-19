"""QA harness for the Zara My Digi UI-only build.

Serves the production build from ./dist by intercepting browser requests (no
TCP server required), drives the app in headless Chromium, collects console and
page errors, and captures screenshots into ./qa/screens.

Run with: python3 scripts/qa_run.py
"""
from __future__ import annotations

import mimetypes
import os
import time

from playwright.sync_api import sync_playwright

ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "dist")
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "qa", "screens")
ORIGIN = "http://zmd.test"


def shot(page, name: str) -> None:
    os.makedirs(OUT, exist_ok=True)
    page.screenshot(path=os.path.join(OUT, f"{name}.png"), full_page=False)


ROUTES = [
    ("/", "command-center"),
    ("/briefing", "briefing"),
    ("/projects", "projects"),
    ("/projects/prj_gazi", "project-overview"),
    ("/agents", "agents"),
    ("/agents/agt_mgr_m", "agent-detail"),
    ("/manager", "manager-hub"),
    ("/inbox", "inbox"),
    ("/approvals", "approvals"),
    ("/approvals/appr_001", "approval-detail"),
    ("/workflows", "workflow-studio"),
    ("/workflows/wf_release_check", "workflow-editor"),
    ("/integrations", "integrations"),
    ("/knowledge", "knowledge"),
    ("/settings", "settings"),
]

MOBILE_ROUTES = [("/", "mobile-command-center"), ("/projects", "mobile-projects"), ("/inbox", "mobile-inbox"), ("/approvals", "mobile-approvals")]


def serve(context) -> None:
    """Fulfil requests from ./dist with an SPA fallback to index.html."""
    def handler(route):
        url = route.request.url
        if not url.startswith(ORIGIN):
            route.continue_()
            return
        path = url.split(ORIGIN, 1)[1].split("?")[0]
        if path in ("", "/"):
            path = "/index.html"
        candidate = os.path.join(ROOT, path.lstrip("/"))
        if not os.path.isfile(candidate):
            candidate = os.path.join(ROOT, "index.html")
        ctype = mimetypes.guess_type(candidate)[0] or "application/octet-stream"
        with open(candidate, "rb") as handle:
            route.fulfill(status=200, content_type=ctype, body=handle.read())
    context.route("**/*", handler)


def main() -> int:
    errors: list[str] = []
    warnings: list[str] = []
    base = ORIGIN

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            context = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
            serve(context)
            page = context.new_page()
            page.on("console", lambda msg: errors.append(f"console.{msg.type}: {msg.text}") if msg.type == "error" else None)
            page.on("pageerror", lambda exc: errors.append(f"pageerror: {exc}"))

            for path, name in ROUTES:
                page.goto(base + path, wait_until="domcontentloaded")
                page.wait_for_timeout(1100)
                heading = page.locator("h1").first
                if heading.count() == 0:
                    errors.append(f"{path}: no <h1> found")
                shot(page, name)

            # Tab interactions on the project workspace
            page.goto(base + "/projects/prj_gazi", wait_until="domcontentloaded")
            page.get_by_role("tab", name="Tasks").click()
            page.wait_for_timeout(400)
            shot(page, "project-tasks")
            page.get_by_role("tab", name="Connectors").click()
            page.wait_for_timeout(400)
            shot(page, "project-connectors")
            page.get_by_role("tab", name="Dependencies").click()
            page.wait_for_timeout(400)
            shot(page, "project-dependencies")

            # Manager Hub dispatch tab
            page.goto(base + "/manager", wait_until="domcontentloaded")
            page.get_by_role("tab", name="Agent Dispatch").click()
            page.wait_for_timeout(400)
            shot(page, "manager-dispatch")
            page.get_by_role("tab", name="Plans & drafts").click()
            page.wait_for_timeout(400)
            shot(page, "manager-plans")

            # Workflow editor: select a node and open the workflow panel
            page.goto(base + "/workflows/wf_release_check", wait_until="domcontentloaded")
            page.get_by_text("Webhook: release push").first.click()
            page.wait_for_timeout(300)
            shot(page, "workflow-node-selected")
            page.get_by_role("tab", name="Runs").click()
            page.wait_for_timeout(300)
            shot(page, "workflow-runs")

            # Approval detail with the decision drawer
            page.goto(base + "/approvals/appr_001", wait_until="domcontentloaded")
            page.get_by_role("button", name="Approve").first.click()
            page.wait_for_timeout(300)
            shot(page, "approval-decision-dialog")
            page.get_by_role("button", name="Cancel").click()
            page.wait_for_timeout(200)

            # Command palette (global search)
            page.goto(base + "/", wait_until="domcontentloaded")
            page.wait_for_timeout(900)
            page.keyboard.press("ControlOrMeta+k")
            page.wait_for_timeout(600)
            page.keyboard.type("gazi")
            page.wait_for_timeout(400)
            shot(page, "command-palette")
            page.keyboard.press("Enter")
            page.wait_for_timeout(700)
            if "/projects/prj_" not in page.url:
                errors.append(f"command palette did not navigate (url={page.url})")

            # Dark theme on the Command Center
            page.goto(base + "/", wait_until="domcontentloaded")
            page.get_by_role("banner").get_by_label("Switch to dark theme").click()
            page.wait_for_timeout(400)
            shot(page, "command-center-dark")
            page.get_by_role("banner").get_by_label("Switch to light theme").click()

            # Offline + stale simulation banners
            page.wait_for_timeout(900)
            page.keyboard.press("ControlOrMeta+k")
            page.wait_for_timeout(400)
            page.get_by_label("Offline mode").click()
            page.keyboard.press("Escape")
            page.wait_for_timeout(600)
            shot(page, "offline-state")
            page.wait_for_timeout(900)
            page.keyboard.press("ControlOrMeta+k")
            page.wait_for_timeout(400)
            page.get_by_label("Offline mode").click()
            page.keyboard.press("Escape")

            # Create a project through the mock form
            page.goto(base + "/projects", wait_until="domcontentloaded")
            page.get_by_role("button", name="New project").click()
            page.wait_for_timeout(300)
            page.get_by_label("Project name").fill("Harbour Point")
            page.get_by_label("Summary").fill("Trial project created through the QA harness to verify the create form.")
            shot(page, "project-create-form")
            page.get_by_role("button", name="Create local project").click()
            page.wait_for_timeout(900)
            if "Harbour Point" not in page.content():
                errors.append("project create did not appear in the list")

            # Viewer role: permission-denied affordances
            page.goto(base + "/approvals/appr_001", wait_until="domcontentloaded")
            page.wait_for_timeout(1000)
            page.wait_for_timeout(900)
            page.keyboard.press("ControlOrMeta+k")
            page.wait_for_timeout(400)
            page.get_by_role("button", name="viewer").last.click()
            page.keyboard.press("Escape")
            page.wait_for_timeout(600)
            shot(page, "viewer-role-approvals")
            page.goto(base + "/manager", wait_until="domcontentloaded")
            page.get_by_role("tab", name="Agent Dispatch").click()
            page.wait_for_timeout(300)
            shot(page, "viewer-role-dispatch")
            page.wait_for_timeout(900)
            page.keyboard.press("ControlOrMeta+k")
            page.wait_for_timeout(400)
            page.get_by_role("button", name="founder").last.click()
            page.keyboard.press("Escape")

            # Simulated API failure state
            page.goto(base + "/projects", wait_until="domcontentloaded")
            page.wait_for_timeout(900)
            page.keyboard.press("ControlOrMeta+k")
            page.wait_for_timeout(400)
            page.get_by_label("Simulate API error").click()
            page.keyboard.press("Escape")
            page.wait_for_timeout(300)
            page.goto(base + "/projects", wait_until="domcontentloaded")
            page.wait_for_timeout(1200)
            shot(page, "error-state")
            page.wait_for_timeout(900)
            page.keyboard.press("ControlOrMeta+k")
            page.wait_for_timeout(400)
            page.get_by_label("Simulate API error").click()
            page.keyboard.press("Escape")
            page.wait_for_timeout(300)
            page.goto(base + "/projects", wait_until="domcontentloaded")
            page.wait_for_timeout(800)

            # Mobile pass
            mobile = context.new_page()
            mobile.set_viewport_size({"width": 390, "height": 844})
            mobile.on("console", lambda msg: errors.append(f"mobile console.{msg.type}: {msg.text}") if msg.type == "error" else None)
            for path, name in MOBILE_ROUTES:
                mobile.goto(base + path, wait_until="domcontentloaded")
                mobile.wait_for_timeout(600)
                shot(mobile, name)
            mobile.get_by_label("More navigation and demo controls").click()
            mobile.wait_for_timeout(500)
            shot(mobile, "mobile-more-sheet")
            mobile.get_by_label("Close dialog").click()
            mobile.wait_for_timeout(200)

            browser.close()
    finally:
        pass

    print("---- console/page errors ----")
    if errors:
        for message in errors:
            print("ERROR:", message)
    else:
        print("none")
    print("---- screenshots ----")
    for name in sorted(os.listdir(OUT)):
        print(" ", name)
    return 1 if errors else 0


if __name__ == "__main__":
    sys_exit = main()
    time.sleep(0.1)
    raise SystemExit(sys_exit)
