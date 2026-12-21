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


def summarize(data):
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
    return any(n and not 200 <= code < 300 for code, n in capture.items()) or sum(errors.values()) >= 5


def main():
    end = datetime.now(timezone.utc).replace(microsecond=0) - timedelta(minutes=5)
    start = end - timedelta(minutes=30)
    print("UTC window", start, end)
    variables = dict(zone=os.environ["CF_ZONE_ID"], start=start.isoformat(), end=end.isoformat())
    request = Request("https://api.cloudflare.com/client/v4/graphql",
                      json.dumps(dict(query=QUERY, variables=variables)).encode(),
                      {"Authorization": "Bearer " + os.environ["CF_ANALYTICS_TOKEN"],
                       "Content-Type": "application/json"})
    with urlopen(request, timeout=30) as response:
        if summarize(json.load(response)):
            sys.exit("Review capture responses or zone 5xx spike")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        sys.exit("Monitoring unavailable: " + type(exc).__name__)
