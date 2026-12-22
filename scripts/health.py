"""Aggregate Cloudflare zone errors without collecting visitor identifiers."""
import json
import os
import sys
from datetime import datetime, timedelta, timezone
from urllib.request import Request, urlopen

QUERY = """
query Health($zone: string!, $start: Time!, $end: Time!) {
 viewer { zones(filter:{zoneTag:$zone}) {
   total: httpRequestsAdaptiveGroups(limit:1, filter:{
     datetime_geq:$start, datetime_lt:$end, requestSource:"eyeball"
   }) { count }
   errors: httpRequestsAdaptiveGroups(limit:100, filter:{
     datetime_geq:$start, datetime_lt:$end, requestSource:"eyeball",
     edgeResponseStatus_geq:500, edgeResponseStatus_lt:600
   }) { count dimensions { edgeResponseStatus } }
   capture: httpRequestsAdaptiveGroups(limit:100, filter:{
     datetime_geq:$start, datetime_lt:$end, requestSource:"eyeball",
     clientRequestPath:"/api/capture", clientRequestHTTPMethodName:"POST"
   }) { count dimensions { edgeResponseStatus } }
 } }
}
"""


def findings(data):
    if data.get("errors") or len(data["data"]["viewer"]["zones"]) != 1:
        raise ValueError("unavailable zone or GraphQL errors")
    zone = data["data"]["viewer"]["zones"][0]
    total = sum(row["count"] for row in zone["total"])
    def counts(key):
        rows = zone[key]
        if len(rows) >= 100:
            raise ValueError("possible truncation")
        return {int(r["dimensions"]["edgeResponseStatus"]): int(r["count"]) for r in rows}
    errors, capture = counts("errors"), counts("capture")
    print("Zone requests", total, "5xx by status", errors, "capture POST by status", capture)
    reasons = []
    for code, n in sorted(capture.items()):
        if n and not 200 <= code < 300:
            label = {403: "access denied, cause unknown", 415: "unsupported media",
                     429: "rate limited"}.get(code, "server error" if 500 <= code < 600 else "check response")
            reasons.append(f"capture HTTP {code} ({label}) x{n}")
    if sum(errors.values()) >= 5:
        reasons.append(f"zone 5xx x{sum(errors.values())}")
    return reasons


def summarize(data):
    return bool(findings(data))


def query(start, end):
    variables = dict(zone=os.environ["CF_ZONE_ID"], start=start.isoformat(), end=end.isoformat())
    request = Request("https://api.cloudflare.com/client/v4/graphql",
                      json.dumps(dict(query=QUERY, variables=variables)).encode(),
                      {"Authorization": "Bearer " + os.environ["CF_ANALYTICS_TOKEN"],
                       "Content-Type": "application/json"})
    with urlopen(request, timeout=15) as response:
        return json.load(response)


def check(now, fetch=query):
    end = now.replace(microsecond=0) - timedelta(minutes=5)
    rows = ["### Cloudflare health (UTC, overlapping windows)", "",
            "| Start | End | Result |", "|---|---|---|"]
    failed = False
    for offset in range(0, 91, 15):
        stop = end - timedelta(minutes=offset)
        start = stop - timedelta(minutes=30)
        print("UTC window", start, stop)
        try:
            reasons = findings(fetch(start, stop))
            result = "Review — " + ", ".join(reasons) if reasons else "Passed"
        except Exception as exc:
            print("Monitoring unavailable:", type(exc).__name__)
            result = "Unavailable"
        if result != "Passed" and os.environ.get("GITHUB_ACTIONS") == "true":
            print(f"::warning title=UES health::{start.isoformat()} to {stop.isoformat()} {result}")
        failed |= result != "Passed"
        rows.append(f"| {start.isoformat()} | {stop.isoformat()} | {result} |")
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as output:
            print("\n".join(rows), file=output)
    return failed


if __name__ == "__main__":
    if check(datetime.now(timezone.utc)):
        sys.exit("Review capture responses, zone 5xx spikes or missing coverage")
