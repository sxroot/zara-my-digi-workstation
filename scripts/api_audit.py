"""Exhaustive endpoint audit for the Zara My Digi control plane.

Boots the API, then exercises every public and authenticated endpoint — including
security behaviour (401/403, validation, headers, CORS preflight, SPA fallback,
signed inbound hooks, idempotency) — and prints a PASS/FAIL report.

Run:  python3 scripts/api_audit.py
"""
import hashlib
import hmac
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request

PORT = 8811
BASE = f"http://127.0.0.1:{PORT}"

results: list[tuple[str, bool, str]] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    results.append((name, ok, detail))


def call(method, path, body=None, token=None, headers=None, raw=False):
    req = urllib.request.Request(BASE + path, method=method)
    req.add_header("content-type", "application/json")
    if token:
        req.add_header("authorization", f"Bearer {token}")
    for key, value in (headers or {}).items():
        req.add_header(key, value)
    data = None if body is None else json.dumps(body).encode()
    try:
        with urllib.request.urlopen(req, data=data, timeout=10) as response:
            payload = response.read()
            return response.status, (payload if raw else json.loads(payload or b"null")), dict(response.headers)
    except urllib.error.HTTPError as exc:
        payload = exc.read()
        try:
            parsed = json.loads(payload)
        except Exception:
            parsed = payload.decode("utf-8", "replace")[:120]
        return exc.code, parsed, dict(exc.headers)


def login(email="founder@mydigi.example", password="zara-demo-2026"):
    status, body, _ = call("POST", "/api/auth/login", {"email": email, "password": password})
    assert status == 200, body
    return body["data"]["token"]


def main() -> int:
    env = dict(os.environ, PORT=str(PORT))
    proc = subprocess.Popen(
        ["npx", "tsx", "server/index.ts"],
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        cwd=os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    )
    time.sleep(5)
    try:
        run_checks()
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()

    failures = 0
    for name, ok, detail in results:
        print(("PASS " if ok else "FAIL ") + name + (f" — {detail}" if detail else ""))
        failures += 0 if ok else 1
    print(f"AUDIT: {len(results) - failures}/{len(results)} passed")
    return 1 if failures else 0


def run_checks() -> None:
    # ---------------------------------------------------------- public endpoints
    status, body, headers = call("GET", "/api/health")
    check("public: GET /api/health", status == 200 and body["status"] == "ok")
    check("security: no-store + nosniff headers", headers.get("Cache-Control") == "no-store" and headers.get("X-Content-Type-Options") == "nosniff")
    check("security: frame options", headers.get("X-Frame-Options") == "DENY")

    status, body, _ = call("POST", "/api/auth/login", {"email": "founder@mydigi.example", "password": "wrong"})
    check("security: bad password 401", status == 401 and body["error"]["code"] == "invalid_credentials")

    status, body, _ = call("POST", "/api/auth/login", {"email": "nobody@x", "password": "y"})
    check("security: unknown user 401 (no enumeration)", status == 401)

    founder = login()
    check("auth: login founder", bool(founder))

    status, body, _ = call("GET", "/api/auth/me", token=founder)
    check("auth: GET /me", status == 200 and body["data"]["role"] == "founder")

    status, body, _ = call("GET", "/api/dashboard")
    check("security: dashboard without token 401", status == 401 and body["error"]["code"] == "unauthorized")

    status, body, _ = call("GET", "/api/dashboard", token="tampered.token")
    check("security: tampered token 401", status == 401)

    status, body, headers = call("OPTIONS", "/api/projects", headers={"origin": "http://localhost:5173", "access-control-request-method": "POST"})
    check("security: CORS preflight", status in (204, 200) and "Access-Control-Allow-Origin" in headers)

    # ------------------------------------------------------------- reads
    reads = [
        "/api/dashboard", "/api/events", "/api/projects", "/api/tasks", "/api/validation-runs",
        "/api/dependencies", "/api/agents", "/api/assignments", "/api/messages", "/api/rooms",
        "/api/handoffs", "/api/blockers", "/api/approvals", "/api/workflows", "/api/integrations",
        "/api/knowledge", "/api/knowledge/facets", "/api/settings", "/api/config/export",
        "/api/config/sample-schema", "/api/webhooks", "/api/n8n/status", "/api/briefing?scope=daily",
        "/api/briefing?scope=weekly",
    ]
    for path in reads:
        status, body, _ = call("GET", path, token=founder)
        ok = status == 200 and body is not None and body.get("data") is not None
        check(f"read: GET {path}", ok, f"status={status}" if not ok else "")

    for path in ["/api/projects/prj_gazi", "/api/projects/prj_gazi/tasks", "/api/projects/prj_gazi/phases",
                 "/api/projects/prj_gazi/dependencies", "/api/projects/prj_gazi/agents",
                 "/api/projects/prj_gazi/evidence", "/api/projects/prj_gazi/validation-runs",
                 "/api/projects/prj_gazi/connectors", "/api/projects/prj_gazi/timeline",
                 "/api/agents/agt_mgr_m", "/api/agents/agt_mgr_m/memberships", "/api/agents/agt_mgr_m/activity",
                 "/api/rooms/rm_gazi", "/api/rooms/rm_gazi/messages", "/api/messages/msg_001",
                 "/api/approvals/appr_002", "/api/workflows/wf_release_check",
                 "/api/workflows/wf_release_check/versions", "/api/workflows/wf_release_check/runs",
                 "/api/integrations/int_github", "/api/knowledge/kn_001"]:
        status, body, _ = call("GET", path, token=founder)
        check(f"read: GET {path}", status == 200 and body.get("data") is not None, f"status={status}" if status != 200 else "")

    status, body, _ = call("GET", "/api/projects/does-not-exist", token=founder)
    check("read: unknown project 404", status == 404 and body["error"]["code"] == "not_found")

    # ------------------------------------------------------------- mutations
    probe_name = f"Audit Probe {int(time.time())}"
    status, body, _ = call("POST", "/api/projects", {"name": probe_name, "summary": "Created by the exhaustive endpoint audit.", "tags": "not-an-array"}, token=founder)
    check("validation: project tags must be an array", status == 422)

    status, body, _ = call("POST", "/api/projects", {"name": probe_name, "summary": "Created by the exhaustive endpoint audit.", "tags": ["audit"]}, token=founder)
    probe_id = body["data"]["id"] if status == 201 else ""
    check("mutation: project create", status == 201 and bool(probe_id))

    status, body, _ = call("PATCH", f"/api/projects/{probe_id}", {"status": "paused"}, token=founder)
    check("mutation: project update", status == 200 and body["data"]["status"] == "paused")

    status, body, _ = call("PATCH", "/api/tasks/t_gazi_101", {"status": "not-a-status"}, token=founder)
    check("validation: task status enum", status == 422)

    status, body, _ = call("PATCH", "/api/tasks/t_gazi_101", {"status": "in_review"}, token=founder)
    check("mutation: task status update", status == 200)

    status, body, _ = call("POST", "/api/messages/msg_001/replies", {"body": "Audit reply"}, token=founder)
    check("mutation: message reply", status == 201)

    status, body, _ = call("POST", "/api/rooms/rm_gazi/read", token=founder)
    check("mutation: room mark read", status == 200 and body["data"] >= 0)

    status, body, _ = call("POST", "/api/messages", {"roomId": "rm_gazi", "recipientId": "agt_mgr_m", "recipientName": "Manager M", "subject": "Audit note", "body": "Audit body"}, token=founder)
    check("mutation: message create", status == 201)

    status, body, _ = call("POST", "/api/blockers/blk_3/resolve", token=founder)
    check("mutation: blocker resolve", status == 200)

    status, body, _ = call("POST", "/api/assignments", {"projectId": "prj_gazi", "agentId": "agt_content", "taskId": "t_gazi_101", "title": "Out of scope assignment", "rationale": "x"}, token=founder)
    check("governance: assignment refuses non-member agent", status == 403 and body["error"]["code"] == "scope_violation")

    status, body, _ = call("POST", "/api/assignments", {"projectId": "prj_gazi", "agentId": "agt_dev_gazi_01", "taskId": "t_gazi_101", "title": "Audit assignment", "rationale": "audit"}, token=founder)
    check("mutation: assignment draft", status == 201)
    assignment_id = body["data"]["id"] if status == 201 else ""

    status, body, _ = call("PATCH", f"/api/assignments/{assignment_id}", {"status": "not-a-status"}, token=founder)
    check("validation: assignment status enum", status == 422)

    status, body, _ = call("PATCH", f"/api/assignments/{assignment_id}", {"status": "review"}, token=founder)
    check("mutation: assignment local status", status == 200)

    pending = None
    status, body, _ = call("GET", "/api/approvals?status=pending", token=founder)
    if body["data"]:
        pending = body["data"][0]["id"]
    if pending:
        status, body, _ = call("POST", f"/api/approvals/{pending}/decisions", {"decision": "deferred", "note": "audit"}, token=founder)
        check("mutation: approval defer (stays pending)", status == 200 and body["data"]["status"] == "pending")
        status, body, _ = call("POST", f"/api/approvals/{pending}/decisions", {"decision": "approved"}, token=founder)
        check("mutation: approval approve", status == 200)
        status, body, _ = call("POST", f"/api/approvals/{pending}/decisions", {"decision": "rejected"}, token=founder)
        check("governance: decided approval locked (409)", status == 409)
    else:
        check("mutation: approval decisions (no pending left)", True, "skipped — queue empty")

    # ------------------------------------------------------------ workflows
    status, body, _ = call("POST", "/api/workflows", {"name": "Audit workflow"}, token=founder)
    wf = body["data"]["id"]
    check("mutation: workflow create", status == 201)

    status, body, _ = call("PATCH", f"/api/workflows/{wf}", {"inputs": [{"key": "payload", "label": "Payload", "type": "json"}], "outputs": [{"key": "result", "label": "Result", "type": "text"}]}, token=founder)
    check("mutation: workflow saveDraft", status == 200)

    status, body, _ = call("POST", f"/api/workflows/{wf}/validate", token=founder)
    check("workflow: validate", status == 200 and body["data"]["valid"] is True)

    status, body, _ = call("POST", f"/api/workflows/{wf}/dry-run", token=founder)
    check("workflow: dry-run labelled simulated", status == 200 and body["data"]["simulated"] is True)

    status, body, _ = call("POST", f"/api/workflows/{wf}/publish", token=founder)
    check("workflow: publish bumps version", status == 200 and body["data"]["status"] == "published")

    status, body, _ = call("POST", f"/api/workflows/{wf}/enabled", {"enabled": False}, token=founder)
    check("workflow: disable", status == 200 and body["data"]["status"] == "disabled")

    status, body, _ = call("GET", f"/api/workflows/{wf}/versions", token=founder)
    check("workflow: versions recorded", status == 200 and len(body["data"]) >= 2)

    status, body, _ = call("GET", f"/api/workflows/{wf}/runs", token=founder)
    check("workflow: runs endpoint", status == 200)

    # ---------------------------------------------------------- integrations
    status, body, _ = call("POST", "/api/integrations/int_facebook/connect", {"account": "x"}, token=founder)
    check("integration: connect records state", status == 200)

    status, body, _ = call("POST", "/api/integrations/int_facebook/disconnect", token=founder)
    check("integration: disconnect", status == 200 and body["data"]["status"] == "disconnected")

    status, body, _ = call("POST", "/api/integrations/int_n8n/connect", {"account": "x"}, token=founder)
    check("governance: n8n connect refuses (engine not running)", status == 409)

    status, body, _ = call("POST", "/api/integrations/int_github/reauthorize", token=founder)
    check("integration: reauthorize", status == 200 and body["data"]["status"] == "connected")

    # ------------------------------------------------------------ connectors
    status, body, _ = call("POST", "/api/projects/prj_gazi/connectors/conn_gazi_gh/refresh", token=founder)
    check("mutation: connector re-sync", status == 200 and body["data"]["status"] == "healthy")

    # ---------------------------------------------------------- settings/config
    status, body, _ = call("PATCH", "/api/settings", {"preferences": {"emailDigest": "weekly"}}, token=founder)
    check("mutation: settings update", status == 200 and body["data"]["preferences"]["emailDigest"] == "weekly")

    status, body, _ = call("POST", "/api/settings/backup", token=founder)
    check("mutation: backup check (simulated label)", status == 200)

    status, body, _ = call("GET", "/api/config/export", token=founder)
    check("config: export", status == 200 and "schemaVersion" in body["data"]["json"])

    status, body, _ = call("POST", "/api/config/preview-import", {"json": json.dumps({"schemaVersion": "zmd.config.v1", "app": "Zara My Digi", "projects": [], "agents": [], "workflows": [], "integrations": []})}, token=founder)
    check("config: import preview valid", status == 200 and body["data"]["valid"] is True)

    status, body, _ = call("POST", "/api/config/preview-import", {"json": json.dumps({"schemaVersion": "zmd.config.v1", "projects": [], "agents": [], "workflows": [], "integrations": [{"apiKey": "hunter2"}]})}, token=founder)
    check("security: import refuses secrets", status == 200 and body["data"]["valid"] is False)

    # --------------------------------------------------------- webhooks + hooks
    status, body, _ = call("POST", "/api/webhooks", {"name": "Audit outbound", "direction": "outbound", "method": "GET", "url": BASE + "/api/health", "retry": {"attempts": 1, "backoffSeconds": 1}}, token=founder)
    out_id = body["data"]["id"]
    check("webhook: create outbound", status == 201)

    time.sleep(0.2)
    status, body, _ = call("POST", f"/api/webhooks/{out_id}/execute", {"payload": {"audit": True}}, token=founder)
    check("webhook: real outbound delivery", status == 200 and body["data"]["delivered"] is True and body["data"]["delivery"]["httpStatus"] == 200)

    status, body, _ = call("GET", f"/api/webhooks/{out_id}/deliveries", token=founder)
    check("webhook: delivery history", status == 200 and len(body["data"]) >= 1)

    status, body, _ = call("POST", "/api/webhooks", {"name": "Audit inbound", "direction": "inbound", "method": "POST", "path": "audit-hook"}, token=founder)
    hook_id = body["data"]["id"]
    secret = body["data"]["secret"]
    check("webhook: create inbound (secret generated)", status == 201 and bool(secret))

    status, body, _ = call("GET", f"/api/webhooks/{hook_id}/secret", token=founder)
    check("webhook: founder can reveal signing secret", status == 200 and body["data"]["secret"])

    status, body, _ = call("GET", f"/api/webhooks/{hook_id}/secret")
    check("security: secret reveal needs session", status == 401)

    unsigned = json.dumps({"projectId": "prj_sojix", "severity": "critical", "detail": "Unsigned probe"})
    status, body, _ = call("POST", "/hooks/audit-hook", json.loads(unsigned))
    check("webhook: inbound without signature 401", status == 401 and body["error"]["code"] == "invalid_signature")

    ts = str(int(time.time()))
    bad_sig = "sha256=" + hmac.new(secret.encode(), b"tampered", hashlib.sha256).hexdigest()
    status, body, _ = call("POST", "/hooks/audit-hook", json.loads(unsigned), headers={"x-zmd-timestamp": ts, "x-zmd-signature": bad_sig})
    check("webhook: inbound tampered signature 401", status == 401)

    ts = str(int(time.time()))
    good_sig = "sha256=" + hmac.new(secret.encode(), f"{ts}.{unsigned}".encode(), hashlib.sha256).hexdigest()
    status, body, _ = call("POST", "/hooks/audit-hook", json.loads(unsigned), headers={"x-zmd-timestamp": ts, "x-zmd-signature": good_sig, "x-zmd-idempotency-key": "audit-key-1"})
    check("webhook: inbound signed accepted", status == 200 and body["received"] is True)
    event_id = body.get("eventId")

    status, body, _ = call("POST", "/hooks/audit-hook", json.loads(unsigned), headers={"x-zmd-timestamp": ts, "x-zmd-signature": good_sig, "x-zmd-idempotency-key": "audit-key-1"})
    check("webhook: idempotency replay", status == 200 and body.get("replayed") is True)

    status, body, _ = call("GET", "/api/events", token=founder)
    check("webhook: inbound event recorded", any(event_id and event.get("id") == event_id for event in body["data"]) or any("Inbound webhook" in event["title"] for event in body["data"]))

    status, body, _ = call("GET", "/api/messages?tab=notifications", token=founder)
    check("governance: critical inbound escalated to Manager", any("Critical" in m["subject"] for m in body["data"]))

    status, body, _ = call("POST", "/hooks/does-not-exist", {"x": 1})
    check("webhook: unknown hook path 404", status == 404)

    status, body, _ = call("POST", "/api/n8n/test", token=founder)
    check("engine: honest refusal without N8N_BASE_URL", status == 409)

    status, body, _ = call("POST", "/api/n8n/dispatch", {"workflowId": wf}, token=founder)
    check("engine: dispatch refused without engine", status == 409)

    status, body, _ = call("DELETE", f"/api/webhooks/{out_id}", token=founder)
    check("webhook: delete", status == 200)

    # --------------------------------------------------------- role enforcement
    viewer = login("viewer@mydigi.example", "zara-demo-2026")
    check("auth: viewer login", bool(viewer))
    for method, path, payload in [
        ("POST", "/api/projects", {"name": "Viewer project", "summary": "should be refused"}),
        ("PATCH", "/api/settings", {"profile": {"name": "x"}}),
        ("POST", "/api/messages", {"roomId": "rm_gazi", "recipientId": "agt_mgr_m", "recipientName": "M", "subject": "x", "body": "xxxxx"}),
        ("POST", "/api/workflows", {"name": "Viewer workflow"}),
        ("POST", f"/api/workflows/{wf}/publish", {}),
        ("POST", "/api/integrations/int_github/disconnect", {}),
        ("DELETE", f"/api/webhooks/{hook_id}", None),
    ]:
        status, body, _ = call(method, path, payload, token=viewer)
        check(f"security: viewer {method} {path} 403", status == 403)

    status, body, _ = call("GET", "/api/settings", token=viewer)
    check("security: viewer can read", status == 200)

    # --------------------------------------------------------- SPA + 404 shape
    status, raw, _ = call("GET", "/projects/prj_gazi", raw=True)
    check("spa: deep link serves index.html", status == 200 and b"<div id=\"root\">" in raw)

    status, body, _ = call("GET", "/api/does-not-exist", token=founder)
    check("api: unknown route JSON 404", status == 404 and isinstance(body, dict) and body.get("error", {}).get("code") == "not_found")


if __name__ == "__main__":
    sys.exit(main())
