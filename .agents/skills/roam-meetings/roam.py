#!/usr/bin/env python3
import argparse
import datetime as dt
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

API = "https://api.ro.am/v1"
KST = dt.timezone(dt.timedelta(hours=9))


def token():
    t = os.environ.get("ROAM_API_TOKEN")
    if t:
        return t
    path = os.path.expanduser("~/.env")
    try:
        with open(path) as f:
            for line in f:
                if line.startswith("ROAM_API_TOKEN="):
                    t = line.split("=", 1)[1].strip().strip("'\"")
    except FileNotFoundError:
        pass
    if not t:
        sys.exit("ROAM_API_TOKEN is not set and not in ~/.env")
    return t


def get(path, params=None, accept="application/json"):
    url = f"{API}/{path}"
    if params:
        url += "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token()}", "Accept": accept})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.read().decode()
    except urllib.error.HTTPError as e:
        body = e.read().decode(errors="replace")
        try:
            err = json.loads(body).get("error", body)
        except ValueError:
            err = body
        sys.exit(f"Roam API {path}: HTTP {e.code}: {err}")


def kst_bound(day, end=False):
    d = dt.date.fromisoformat(day)
    if end:
        d += dt.timedelta(days=1)
    return dt.datetime.combine(d, dt.time(), KST).isoformat()


def fmt_time(s):
    return dt.datetime.fromisoformat(s).astimezone(KST).strftime("%Y-%m-%d %H:%M")


def cmd_list(a):
    params = {}
    if a.days:
        params["after"] = (dt.datetime.now(KST) - dt.timedelta(days=a.days)).isoformat()
    if a.after:
        params["after"] = kst_bound(a.after)
    if a.before:
        params["before"] = kst_bound(a.before, end=True)
    if a.summary:
        params["expand"] = "summary,actionItems,chapters"
    params["limit"] = 10 if a.summary else 50
    shown = 0
    while shown < a.max:
        d = json.loads(get("meeting.list", params))
        for m in d.get("meetings", []):
            if a.grep and a.grep.lower() not in (m.get("title") or "").lower():
                continue
            mins = ""
            if m.get("end"):
                secs = (dt.datetime.fromisoformat(m["end"]) - dt.datetime.fromisoformat(m["start"])).total_seconds()
                mins = f"{round(secs / 60)}m"
            host = (m.get("host") or {}).get("name", "")
            print(f"{m['id']}  {fmt_time(m['start'])} KST  {mins:>4}  {m.get('participantCount', '?')}p  host={host}  {m.get('title')}")
            if a.summary:
                if m.get("summary"):
                    print("  Summary: " + m["summary"].replace("\n", "\n  "))
                for c in m.get("chapters") or []:
                    print(f"  Chapter @{c['start'] // 60000}m {c['name']}: {c.get('synopsis', '')}")
                for i in m.get("actionItems") or []:
                    who = i.get("suggestedAssigneeName") or "unassigned"
                    print(f"  Action ({who}): {i['title']}")
                print()
            shown += 1
            if shown >= a.max:
                break
        if not d.get("nextCursor"):
            break
        params["cursor"] = d["nextCursor"]
    if shown == 0:
        print("no meetings matched")


def cmd_transcript(a):
    if a.json:
        print(get("meeting.transcript", {"id": a.id}))
    else:
        sys.stdout.write(get("meeting.transcript", {"id": a.id}, accept="text/vtt"))


def main():
    p = argparse.ArgumentParser(prog="roam.py")
    sub = p.add_subparsers(dest="cmd", required=True)
    l = sub.add_parser("list", help="meetings you attended, newest first; dates are KST days")
    l.add_argument("--after", metavar="YYYY-MM-DD")
    l.add_argument("--before", metavar="YYYY-MM-DD", help="inclusive")
    l.add_argument("--days", type=int, help="last N days")
    l.add_argument("--grep", help="case-insensitive title filter")
    l.add_argument("--summary", action="store_true", help="include Magic Minutes summary, chapters, action items")
    l.add_argument("--max", type=int, default=30)
    l.set_defaults(fn=cmd_list)
    t = sub.add_parser("transcript", help="full transcript as WebVTT with speaker names")
    t.add_argument("id")
    t.add_argument("--json", action="store_true")
    t.set_defaults(fn=cmd_transcript)
    a = p.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
