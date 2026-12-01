#!/usr/bin/env python3
"""Pair digest: Monday tickets and GitHub PRs for two people, as one short status list.

Read-only against Monday and GitHub. Prints to stdout; posts to Slack only with --post.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import subprocess
import sys
import urllib.request
from pathlib import Path

REPO = "implentio/stack"
REPO_DIR = Path(os.environ.get("PAIR_DIGEST_REPO_DIR", "~/Implentio/stack/main")).expanduser()
BOARD_ID = 18411813980
STATUS_COL = "status"
OWNER_COL = "person"
DEV_COL = "multiple_person_mm3hf5qt"
PROD_PIN_FILE = "environments/production/us-west-2/implentio_api/version.yaml"

# Monday display name -> (initial, GitHub login); the digest lists people in this order.
PEOPLE = {
    "Michael Kang": ("M", "mike-kang-implentio"),
    "Joseph Jun": ("J", "joseph-hc-jun"),
}
LOGIN_INITIAL = {login: initial for initial, login in PEOPLE.values()}
# Initials whose NOT STARTED section is left out: their Dev Ready backlog is not news for the channel.
HIDE_NOT_STARTED = {"M"}

# The board spells it "In Prodcution"; match the board, not the dictionary.
S_READY, S_PROGRESS, S_DONE, S_PROD = "Dev Ready", "Dev In Progress", "Dev Done", "In Prodcution"
NOT_STARTED = {S_READY}
ACTIVE_NO_PR = {S_PROGRESS, "QA/ Testing", "Blocked", "At Risk"}
FINISHED = {S_DONE, S_PROD}

CODE_RE = re.compile(r"\b([A-Z]{2,6}-[A-Z]?\d{1,3})\b")
MONDAY_URL_RE = re.compile(r"monday\.com/boards/\d+/(?:pulses|items)/(\d+)")
MONDAY_LINE_RE = re.compile(r"^\s*Monday:\s*#?(\d{8,})\s*$", re.M | re.I)
MERGED_WINDOW_DAYS = 30
STALE_DAYS = 7


def env_value(key: str, *files: str) -> str | None:
    if os.environ.get(key):
        return os.environ[key]
    for f in files:
        p = Path(f).expanduser()
        if not p.exists():
            continue
        for line in p.read_text().splitlines():
            m = re.match(rf"^\s*(?:export\s+)?{re.escape(key)}=(.*)$", line)
            if m:
                return m.group(1).strip().strip("'\"")
    return None


def monday(query: str, token: str) -> dict:
    req = urllib.request.Request(
        "https://api.monday.com/v2",
        data=json.dumps({"query": query}).encode(),
        headers={"Authorization": token, "Content-Type": "application/json", "API-Version": "2024-10"},
    )
    with urllib.request.urlopen(req, timeout=60) as r:
        body = json.load(r)
    if body.get("errors"):
        raise SystemExit(f"Monday API error: {body['errors']}")
    return body["data"]


def fetch_tickets(token: str) -> list[dict]:
    fields = (
        "cursor items { id name url group { title } "
        f'column_values(ids:["{STATUS_COL}","{OWNER_COL}","{DEV_COL}"]) {{ id text }} }}'
    )
    page = monday(f"{{ boards(ids:[{BOARD_ID}]) {{ items_page(limit:500) {{ {fields} }} }} }}", token)
    page = page["boards"][0]["items_page"]
    items = list(page["items"])
    while page.get("cursor"):
        page = monday(f'{{ next_items_page(limit:500, cursor:"{page["cursor"]}") {{ {fields} }} }}', token)
        page = page["next_items_page"]
        items += page["items"]

    tickets = []
    for it in items:
        cv = {c["id"]: (c["text"] or "") for c in it["column_values"]}
        names = cv[OWNER_COL] or cv[DEV_COL]
        owners = [PEOPLE[n][0] for n in PEOPLE if n in names]
        # Unowned tickets are kept so a PR can still link to one; it is then shown under the PR's author.
        tickets.append(
            {
                "id": it["id"],
                "name": it["name"],
                "url": it["url"],
                "status": cv[STATUS_COL],
                "owners": owners,
                "codes": CODE_RE.findall(it["name"]),
                "prs": [],
            }
        )
    return tickets


def status_changes_since(token: str, since: dt.datetime) -> dict[str, str]:
    """Item id -> the status it was last set to on the board since `since`."""
    frm = since.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    data = monday(
        f'{{ boards(ids:[{BOARD_ID}]) {{ activity_logs(from:"{frm}", column_ids:["{STATUS_COL}"], limit:500) '
        "{ event created_at data } } }",
        token,
    )
    changes: dict[str, tuple[int, str]] = {}
    for log in data["boards"][0]["activity_logs"]:
        d = json.loads(log["data"])
        label = ((d.get("value") or {}).get("label") or {}).get("text")
        item, at = str(d.get("pulse_id") or ""), int(log["created_at"])
        if item and label and (item not in changes or at > changes[item][0]):
            changes[item] = (at, label)
    return {k: v[1] for k, v in changes.items()}


def gh_prs(login: str, state: str, limit: int) -> list[dict]:
    fields = "number,title,isDraft,state,mergedAt,updatedAt,headRefName,body,url,mergeCommit"
    if state == "open":
        fields += ",statusCheckRollup"
    out = subprocess.run(
        ["gh", "pr", "list", "--repo", REPO, "--author", login, "--state", state, "--limit", str(limit), "--json", fields],
        capture_output=True, text=True, check=True,
    ).stdout
    prs = json.loads(out)
    for p in prs:
        p["who"] = LOGIN_INITIAL[login]
    return prs


def prod_pin() -> str | None:
    subprocess.run(["git", "-C", str(REPO_DIR), "fetch", "origin", "main", "--quiet"], capture_output=True)
    r = subprocess.run(
        ["git", "-C", str(REPO_DIR), "show", f"origin/main:{PROD_PIN_FILE}"], capture_output=True, text=True
    )
    m = re.search(r"version:\s*\"?([0-9a-f]{7,40})", r.stdout)
    return m.group(1) if m else None


def in_prod(sha: str | None, pin: str | None) -> bool | None:
    if not sha or not pin:
        return None
    r = subprocess.run(["git", "-C", str(REPO_DIR), "merge-base", "--is-ancestor", sha, pin], capture_output=True)
    return r.returncode == 0 if r.returncode in (0, 1) else None


def ci_failing(pr: dict) -> bool:
    return any(
        (c.get("conclusion") or c.get("state") or "").upper() in {"FAILURE", "ERROR", "TIMED_OUT"}
        for c in pr.get("statusCheckRollup") or []
    )


def days_since(iso: str, now: dt.datetime) -> int:
    return (now - dt.datetime.fromisoformat(iso.replace("Z", "+00:00"))).days


def link_prs(tickets: list[dict], prs: list[dict]) -> list[dict]:
    by_id = {t["id"]: t for t in tickets}
    code_owner: dict[str, list[dict]] = {}
    for t in tickets:
        for c in t["codes"]:
            code_owner.setdefault(c, []).append(t)
    # A code shared by two tickets cannot pick one, so it links nothing.
    unique = {c: ts[0] for c, ts in code_owner.items() if len(ts) == 1}
    patterns = {c: re.compile(rf"(?<![A-Za-z0-9]){re.escape(c)}(?![0-9])", re.I) for c in unique}

    orphans = []
    for pr in prs:
        body = pr.get("body") or ""
        ids = MONDAY_URL_RE.findall(body) + MONDAY_LINE_RE.findall(body)
        hit = {i for i in ids if i in by_id}
        if not hit:
            text = f'{pr["title"]} {pr["headRefName"]}'
            hit = {unique[c]["id"] for c, pat in patterns.items() if pat.search(text)}
        if hit:
            for i in hit:
                by_id[i]["prs"].append(pr)
        else:
            orphans.append(pr)
    return orphans


def pr_phase(pr: dict) -> str:
    if pr["state"] == "MERGED":
        return "prod" if pr["in_prod"] else "merged"
    return "draft" if pr["isDraft"] else "ready"


def pr_label(pr: dict, now: dt.datetime) -> str:
    phase = pr_phase(pr)
    bits = [f'<{pr["url"]}|#{pr["number"]}>']
    if phase == "draft":
        bits.append("draft")
    if phase in ("draft", "ready"):
        age = days_since(pr["updatedAt"], now)
        if age >= STALE_DAYS:
            bits.append(f"idle {age}d")
        if ci_failing(pr):
            bits.append("CI failing")
    return " ".join(bits)


def short_name(t: dict) -> str:
    name = t["name"]
    name = re.sub(r"^(Critical|Stretch)\s*[·-]?\s*", "", name)
    # Only leading codes are labels; a code later in the name is part of the sentence.
    name = re.sub(rf"^(?:{CODE_RE.pattern}[\s·—:-]*)+", "", name).strip()
    return name if len(name) <= 52 else name[:51].rstrip() + "…"


def ticket_bucket(t: dict) -> str | None:
    phases = {pr_phase(p) for p in t["prs"]}
    if "draft" in phases:
        return "progress"
    if "ready" in phases:
        return "ready"
    if "merged" in phases:
        return "merged"
    if phases:  # everything linked is in prod
        return None
    if t["status"] in NOT_STARTED:
        return "todo"
    if t["status"] in ACTIVE_NO_PR:
        return "progress"
    return None


def mismatch(t: dict, bucket: str) -> str:
    s = t["status"]
    wrong = (
        (bucket in ("progress", "ready") and t["prs"] and s in NOT_STARTED | FINISHED | {"Idea", ""})
        or (bucket == "merged" and s in NOT_STARTED | {"Idea", ""})
    )
    return f"  :warning: Monday: {s or 'no status'}" if wrong else ""


SECTIONS = (
    ("done", "DONE TODAY"),
    ("ready", "READY TO SHIP"),
    ("progress", "IN PROGRESS"),
    ("todo", "NOT STARTED"),
    ("merged", "MERGED, NOT IN PROD"),
    ("loose", "NO TICKET"),
)


def person_lines(who: str, tickets: list[dict], orphans: list[dict], done_today: dict[str, str], now: dt.datetime):
    order = {"draft": 0, "ready": 1, "merged": 2, "prod": 3}
    out: dict[str, list[str]] = {k: [] for k, _ in SECTIONS}
    for t in sorted(tickets, key=lambda t: (t["codes"][:1], t["name"])):
        authors = {p["who"] for p in t["prs"]}
        if who not in (t["owners"] or authors):
            continue
        label = f'<{t["url"]}|{t["codes"][0]}> {short_name(t)}' if t["codes"] else f'<{t["url"]}|{short_name(t)}>'
        if done_today.get(t["id"]) in FINISHED:
            out["done"].append(f"• {label} — {done_today[t['id']].replace(S_PROD, 'In Production')}")
            continue
        b = ticket_bucket(t)
        if not b:
            continue
        prs = sorted(t["prs"], key=lambda p: (order[pr_phase(p)], p["number"]))
        shown = [p for p in prs if pr_phase(p) != "prod"]
        tail = " — " + " · ".join(pr_label(p, now) for p in shown) if shown else ""
        if b in ("progress", "todo") and not t["prs"] and t["status"] not in NOT_STARTED:
            tail = f" — {t['status']}, no PR"
        flag = mismatch(t, b) or ("" if t["owners"] else "  :warning: Monday: no owner")
        out[b].append(f"• {label}{tail}{flag}")

    names = {"ready": "ready", "progress": "in progress", "merged": "merged, not in prod"}
    for p in sorted(orphans, key=lambda p: p["number"]):
        phase = pr_phase(p)
        if p["who"] != who or phase == "prod":
            continue
        key = {"draft": "progress", "ready": "ready", "merged": "merged"}[phase]
        title = p["title"] if len(p["title"]) <= 60 else p["title"][:59].rstrip() + "…"
        out["loose"].append(f"• {pr_label(p, now)} {title} — {names[key]}")
    return out


def build(tickets: list[dict], orphans: list[dict], done_today: dict[str, str], now: dt.datetime) -> str:
    out = [f'*{now.astimezone().strftime("%a %b %-d")}*']
    for full, (initial, _) in PEOPLE.items():
        lines = person_lines(initial, tickets, orphans, done_today, now)
        if initial in HIDE_NOT_STARTED:
            lines["todo"] = []
        n = {k: len(v) for k, v in lines.items()}
        waiting = sum(1 for t in tickets if t["status"] == S_DONE and initial in t["owners"])
        out += [
            "",
            f"*{full.split()[0].upper()}* — {n['done']} done today · {n['ready']} ready · "
            f"{n['progress']} in progress"
            + ("" if initial in HIDE_NOT_STARTED else f" · {n['todo']} not started")
            + f" · {n['merged']} merged, not in prod",
        ]
        for key, title in SECTIONS:
            if lines[key]:
                out += ["", f"_{title}_", *lines[key]]
        if waiting:
            out += ["", f"_{waiting} tickets are Dev Done on Monday, not yet marked In Production_"]
    return "\n".join(out)


def plain(text: str) -> str:
    text = re.sub(r"<[^|>]+\|([^>]+)>", r"\1", text)
    return text.replace(":warning:", "⚠").replace("*", "").replace("_", "")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--post", action="store_true", help="post to the Slack webhook instead of only printing")
    args = ap.parse_args()

    token = env_value("MONDAYCOM_API_TOKEN", str(REPO_DIR / ".env"), "~/.env")
    if not token:
        raise SystemExit("MONDAYCOM_API_TOKEN not found in the environment, the stack .env, or ~/.env")

    now = dt.datetime.now(dt.timezone.utc)
    tickets = fetch_tickets(token)
    pin = prod_pin()

    prs = []
    for _, login in PEOPLE.values():
        prs += gh_prs(login, "open", 100)
        merged = gh_prs(login, "merged", 100)
        prs += [p for p in merged if days_since(p["mergedAt"], now) <= MERGED_WINDOW_DAYS]
    # Prod bump PRs are deploys, not tasks.
    prs = [p for p in prs if not p["title"].startswith("chore(prod): bump")]
    for p in prs:
        sha = (p.get("mergeCommit") or {}).get("oid")
        p["in_prod"] = in_prod(sha, pin) if p["state"] == "MERGED" else False

    orphans = link_prs(tickets, prs)
    midnight = now.astimezone().replace(hour=0, minute=0, second=0, microsecond=0)
    text = build(tickets, orphans, status_changes_since(token, midnight), now)
    if pin is None:
        text += "\n_Prod pin unreadable: every merged PR is shown as not in prod._"

    print(plain(text))
    if args.post:
        url = env_value("PAIR_DIGEST_SLACK_WEBHOOK_URL", "~/.env")
        if not url:
            raise SystemExit("PAIR_DIGEST_SLACK_WEBHOOK_URL not found in the environment or ~/.env")
        req = urllib.request.Request(
            url, data=json.dumps({"text": text}).encode(), headers={"Content-Type": "application/json"}
        )
        with urllib.request.urlopen(req, timeout=30) as r:
            print(f"\nposted to Slack: HTTP {r.status}", file=sys.stderr)


if __name__ == "__main__":
    main()
