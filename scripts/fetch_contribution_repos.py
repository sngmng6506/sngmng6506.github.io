"""Generate public repository contribution details without publishing private names."""
import collections
import datetime as dt
import json
import os
import pathlib
import urllib.request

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


def run():
    snapshot = json.loads((ROOT / "contributions.json").read_text())["contributions"]
    dates = sorted(dt.date.fromisoformat(d["date"]) for d in snapshot)
    first, last = dates[0], dates[-1]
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
    (ROOT / "contribution-repos.json").write_text(json.dumps({"days": output}, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Repository attribution saved for {len(output)} days")


if __name__ == "__main__":
    run()
