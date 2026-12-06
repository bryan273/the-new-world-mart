#!/usr/bin/env python3
r"""
Unified Gate 1 + Gate 2 Runner for PENGUIN MART · 企鹅便利店
(`C:\Users\bryan\Documents\WebGames\the-new-world-mart`).
1. Runs `npm.cmd run build` (`tsc --noEmit && vite build`)
2. Enforces `craft.qq.com` compliance:
   - `dist/` total size <= 32.0 MB
   - 0 em-dashes (`\u2014`) in `src/`
   - 0 external `http(s)://` URLs in `src/` & `index.html` (except standard SVG `w3.org` namespace)
3. Runs Playwright E2E suite (`npm.cmd run test:e2e`, unless `--skip-e2e` passed)
4. Serves `dist/` on local port 4178 and runs `penguin_blind_user_video_qa.mjs`
"""

from __future__ import annotations

import argparse
import functools
import http.server
import json
import re
import socketserver
import subprocess
import sys
import threading
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
QA_DIR = Path(__file__).resolve().parent
OUT_DIR = QA_DIR / "out"

EXT_URL_RE = re.compile(r"https?://(?!www\.w3\.org/2000/svg)[^\s\"')`>]+")


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args) -> None:
        pass


def check_craft_hygiene() -> list[dict]:
    issues: list[dict] = []
    dist_dir = REPO_ROOT / "dist"
    total_bytes = sum(p.stat().st_size for p in dist_dir.rglob("*") if p.is_file()) if dist_dir.exists() else 0
    dist_mb = round(total_bytes / (1024 * 1024), 2)
    if dist_mb <= 0 or dist_mb > 32.0:
        issues.append(
            {
                "severity": "BLOCKER",
                "rule": "CRAFT_DIST_SIZE_CAP",
                "message": f"dist/ size is {dist_mb} MB (must be > 0 and <= 32.0 MB for craft.qq.com).",
            }
        )

    scan_targets = list((REPO_ROOT / "src").rglob("*.ts")) + list((REPO_ROOT / "src").rglob("*.css")) + [REPO_ROOT / "index.html"]
    for fp in scan_targets:
        if not fp.exists():
            continue
        txt = fp.read_text(encoding="utf-8", errors="replace")
        rel = fp.relative_to(REPO_ROOT).as_posix()
        if "\u2014" in txt:
            issues.append({"severity": "BLOCKER", "rule": "NO_EM_DASH", "message": f"Em-dash found in {rel}."})
        for m in EXT_URL_RE.finditer(txt):
            issues.append(
                {
                    "severity": "BLOCKER",
                    "rule": "NO_EXTERNAL_URL",
                    "message": f"External URL `{m.group(0)}` found in {rel} (breaks offline craft.qq sandbox).",
                }
            )
    return issues, dist_mb


def main() -> int:
    parser = argparse.ArgumentParser(description="Run Penguin Mart Gate 1 + Gate 2")
    parser.add_argument("--skip-e2e", action="store_true", help="Skip full_qa.spec.ts and run build + hygiene + blind video QA only")
    args = parser.parse_args()

    OUT_DIR.mkdir(parents=True, exist_ok=True)

    print(">>> [GATE 1A] Running npm.cmd run build ...")
    b_proc = subprocess.run(["npm.cmd", "run", "build"], cwd=str(REPO_ROOT))
    if b_proc.returncode != 0:
        return 1

    print(">>> [GATE 1B] Auditing craft.qq.com bundle size & zero-external-URL hygiene ...")
    hygiene_issues, dist_mb = check_craft_hygiene()
    hygiene_report = {
        "dist_mb": dist_mb,
        "issue_count": len(hygiene_issues),
        "passed": len(hygiene_issues) == 0,
        "issues": hygiene_issues,
    }
    (OUT_DIR / "hygiene_report.json").write_text(json.dumps(hygiene_report, indent=2), encoding="utf-8")
    print(f"    dist/ = {dist_mb} MB | Hygiene issues = {len(hygiene_issues)}")
    for iss in hygiene_issues:
        print(f"    [{iss['severity']}][{iss['rule']}] {iss['message']}")

    e2e_rc = 0
    if not args.skip_e2e:
        print(">>> [GATE 1C] Running Playwright E2E suite (npm.cmd run test:e2e) ...")
        e2e_rc = subprocess.run(["npm.cmd", "run", "test:e2e"], cwd=str(REPO_ROOT)).returncode

    print(">>> [GATE 2] Running Zero-Teleport Blind Player Video + HUD Overlap Audit ...")
    handler = functools.partial(QuietHandler, directory=str(REPO_ROOT / "dist"))
    try:
        srv = http.server.ThreadingHTTPServer(("127.0.0.1", 4178), handler)
        port = 4178
    except OSError:
        srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        port = srv.server_address[1]

    with srv:
        t = threading.Thread(target=srv.serve_forever, daemon=True)
        t.start()
        try:
            blind_rc = subprocess.run(
                ["node", str(QA_DIR / "penguin_blind_user_video_qa.mjs"), f"http://127.0.0.1:{port}/"],
                cwd=str(REPO_ROOT),
            ).returncode
        finally:
            srv.shutdown()

    failed = (len(hygiene_issues) > 0) or (e2e_rc != 0) or (blind_rc != 0)
    print("\n=== PENGUIN MART UNIFIED GATE SUMMARY ===")
    print(f"dist/ Size:          {dist_mb} MB (<= 32.0 MB)")
    print(f"Hygiene Gate:        {'FAIL' if hygiene_issues else 'PASS'}")
    if not args.skip_e2e:
        print(f"Playwright 4-Gate:   {'FAIL' if e2e_rc != 0 else 'PASS'}")
    print(f"Blind Video QA Gate: {'FAIL' if blind_rc != 0 else 'PASS'}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
