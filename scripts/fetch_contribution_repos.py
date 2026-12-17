"""Generate public repository contribution details without publishing private names."""
import collections
import datetime as dt
import json
import os
import pathlib
import urllib.request
import urllib.parse
import urllib.error
import time

ROOT = pathlib.Path("assets")
TOKEN = os.environ["GH_TOKEN"]
fields = {
    "commitContributionsByRepository": "occurredAt contributionCount",
    "issueContributionsByRepository": "occurredAt",
    "pullRequestContributionsByRepository": "occurredAt",
    "pullRequestReviewContributionsByRepository": "occurredAt",
}
groups = "\n".join(
    key + "(maxRepositories: 100) { repository { nameWithOwner visibility } contributions(first: 100) { nodes { " + node + " } } }"
    for key, node in fields.items()
)
QUERY = """
query($from: DateTime!, $to: DateTime!) {
  user(login: "sngmng6506") {
    contributionsCollection(from: $from, to: $to) {
      contributionCalendar { weeks { contributionDays { date contributionCount } } }
      repositoryContributions(first: 100) { nodes { occurredAt repository { nameWithOwner visibility } } }
      """ + groups + """
    }
  }
}
"""


def query(start, end):
    payload = json.dumps({"query": QUERY, "variables": {
        "from": start.isoformat() + "T00:00:00Z", "to": end.isoformat() + "T23:59:59Z"
    }}).encode()
    req = urllib.request.Request("https://api.github.com/graphql", data=payload, headers={
        "Authorization": "Bearer " + TOKEN, "Content-Type": "application/json",
        "User-Agent": "sngmng6506.github.io", "Accept": "application/vnd.github+json"
    })
    with urllib.request.urlopen(req, timeout=25) as response:
        out = json.load(response)
    if out.get("errors"):
        # Log only error categories and schema field names, not response data.
        for error in out["errors"]:
            ext = error.get("extensions", {})
            print("GraphQL error:", error.get("type", ext.get("code", "unknown")), ext.get("fieldName", ""), flush=True)
        raise RuntimeError("GitHub repository contribution query failed")
    return out["data"]["user"]["contributionsCollection"]


def breakdown(collection):
    public = collections.defaultdict(collections.Counter)
    def add(repo, node, count):
        # Never persist or print a private/internal repository name.
        if repo and repo.get("visibility") == "PUBLIC":
            day = node["occurredAt"][:10]
            public[day][repo["nameWithOwner"]] += count
    for field in fields:
        for group in collection[field]:
            for node in group["contributions"]["nodes"]:
                if node:
                    add(group["repository"], node, node.get("contributionCount", 1))
    for node in collection["repositoryContributions"]["nodes"]:
        if node:
            add(node["repository"], node, 1)
    return public


def graphql_breakdown(first, last):
    output = {}
    month = first.replace(day=1)
    while month <= last:
        next_month = (month.replace(day=28) + dt.timedelta(days=4)).replace(day=1)
        start, end = max(first, month), min(last, next_month - dt.timedelta(days=1))
        collection = query(start, end)
        public = breakdown(collection)
        for week in collection["contributionCalendar"]["weeks"]:
            for day in week["contributionDays"]:
                date = day["date"]
                if not start.isoformat() <= date <= end.isoformat():
                    continue
                total = day["contributionCount"]
                counts = public[date]
                if total > 0 and sum(counts.values()) <= total:
                    output[date] = {"total": total, "public": [
                        {"name": name, "count": count} for name, count in sorted(counts.items(), key=lambda pair: (-pair[1], pair[0]))
                    ]}
        month = next_month
    return output


def search_page(start, end, page):
    q = f"author:sngmng6506 is:public author-date:{start.isoformat()}..{end.isoformat()}"
    params = urllib.parse.urlencode({"q": q, "sort": "author-date", "order": "asc", "per_page": 100, "page": page})
    url = "https://api.github.com/search/commits?" + params
    req = urllib.request.Request(url, headers={
        "Authorization": "Bearer " + TOKEN, "Accept": "application/vnd.github+json",
        "User-Agent": "sngmng6506.github.io"
    })
    # GitHub search has a separate request quota.
    time.sleep(2.2)
    with urllib.request.urlopen(req, timeout=25) as response:
        return json.load(response)


def public_commit_breakdown(first, last, snapshot):
    by_day = collections.defaultdict(collections.Counter)
    seen = set()
    def collect(start, end):
        result = search_page(start, end, 1)
        total = result.get("total_count", 0)
        if total > 1000 and start < end:
            middle = start + (end - start) // 2
            collect(start, middle)
            collect(middle + dt.timedelta(days=1), end)
            return
        pages = min(10, max(1, (total + 99) // 100))
        for page in range(1, pages + 1):
            items = result["items"] if page == 1 else search_page(start, end, page)["items"]
            for item in items:
                repo = item.get("repository", {})
                # Search only public repositories, and independently reject private/internal records.
                if repo.get("private") is not False or repo.get("visibility", "public") != "public":
                    continue
                name, sha = repo.get("full_name"), item.get("sha")
                if not name or not sha or (name, sha) in seen:
                    continue
                author = item.get("commit", {}).get("author", {})
                day = author.get("date", "")[:10]
                if not start.isoformat() <= day <= end.isoformat():
                    continue
                seen.add((name, sha))
                by_day[day][name] += 1
    month = first.replace(day=1)
    while month <= last:
        next_month = (month.replace(day=28) + dt.timedelta(days=4)).replace(day=1)
        collect(max(first, month), min(last, next_month - dt.timedelta(days=1)))
        month = next_month
    # These are observed public commits, not the exact GitHub contribution breakdown.
    return {day["date"]: {"total": day["count"], "source": "public_commits", "public": [
        {"name": name, "count": count} for name, count in sorted(by_day[day["date"]].items(), key=lambda pair: (-pair[1], pair[0]))
    ]} for day in snapshot if day["count"] > 0}


def run():
    snapshot = json.loads((ROOT / "contributions.json").read_text())["contributions"]
    dates = sorted(dt.date.fromisoformat(d["date"]) for d in snapshot)
    first, last = dates[0], dates[-1]
    try:
        output = graphql_breakdown(first, last)
        if not output:
            raise RuntimeError("No calendar attribution returned")
        print("Using GitHub contribution attribution")
    except Exception as error:
        print("GraphQL attribution unavailable:", type(error).__name__, "- using public commit search", flush=True)
        output = public_commit_breakdown(first, last, snapshot)
    (ROOT / "contribution-repos.json").write_text(json.dumps({"days": output}, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Repository attribution saved for {len(output)} days")


if __name__ == "__main__":
    run()
