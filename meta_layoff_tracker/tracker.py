"""Meta department-level layoff vs. hiring tracker.

Maps reported job cuts per division against ongoing AI job openings to
visualize the net-headcount impact by division.

Pure standard library: no third-party dependencies required.

Usage:
    python -m meta_layoff_tracker.tracker            # print table
    python -m meta_layoff_tracker.tracker --html out.html
"""

from __future__ import annotations

import argparse
import json
import sys
from dataclasses import dataclass
from pathlib import Path

DATA_FILE = Path(__file__).parent / "data" / "layoffs_hiring.json"


@dataclass
class DivisionImpact:
    division: str
    layoffs: int
    ai_openings: int
    other_openings: int

    @property
    def total_openings(self) -> int:
        return self.ai_openings + self.other_openings

    @property
    def net_headcount(self) -> int:
        """Positive = net growth, negative = net loss."""
        return self.total_openings - self.layoffs

    @property
    def ai_offset_pct(self) -> float:
        """Share of layoffs offset by AI openings alone."""
        if self.layoffs == 0:
            return 0.0
        return round(100.0 * self.ai_openings / self.layoffs, 1)


def load_impacts(data_file: Path = DATA_FILE) -> list[DivisionImpact]:
    raw = json.loads(data_file.read_text())
    return [
        DivisionImpact(
            division=d["division"],
            layoffs=int(d["reported_layoffs"]),
            ai_openings=int(d["ai_openings"]),
            other_openings=int(d.get("other_openings", 0)),
        )
        for d in raw["divisions"]
    ]


def render_table(impacts: list[DivisionImpact]) -> str:
    headers = ["Division", "Layoffs", "AI open", "Other open", "Net", "AI offset %"]
    rows = [
        [
            i.division,
            str(i.layoffs),
            str(i.ai_openings),
            str(i.other_openings),
            f"{i.net_headcount:+d}",
            f"{i.ai_offset_pct:.1f}%",
        ]
        for i in impacts
    ]

    total = DivisionImpact(
        "TOTAL",
        sum(i.layoffs for i in impacts),
        sum(i.ai_openings for i in impacts),
        sum(i.other_openings for i in impacts),
    )
    rows.append(
        [
            total.division,
            str(total.layoffs),
            str(total.ai_openings),
            str(total.other_openings),
            f"{total.net_headcount:+d}",
            f"{total.ai_offset_pct:.1f}%",
        ]
    )

    widths = [
        max(len(headers[c]), max(len(r[c]) for r in rows)) for c in range(len(headers))
    ]

    def fmt(cols: list[str]) -> str:
        return "  ".join(c.ljust(widths[idx]) for idx, c in enumerate(cols))

    sep = "  ".join("-" * w for w in widths)
    lines = [fmt(headers), sep, *[fmt(r) for r in rows[:-1]], sep, fmt(rows[-1])]
    return "\n".join(lines)


def render_html(impacts: list[DivisionImpact]) -> str:
    max_abs = max((abs(i.net_headcount) for i in impacts), default=1) or 1
    bar_units = 280  # px for the largest absolute net value

    bars = []
    for i in impacts:
        width = int(round(abs(i.net_headcount) / max_abs * bar_units))
        positive = i.net_headcount >= 0
        color = "#2e7d32" if positive else "#c62828"
        side = "left" if positive else "right"
        bars.append(
            f"""
        <tr>
          <td class="label">{i.division}</td>
          <td class="barcell">
            <div class="bar {side}" style="width:{width}px;background:{color}">
              <span>{i.net_headcount:+d}</span>
            </div>
          </td>
          <td class="meta">layoffs {i.layoffs} &middot; AI {i.ai_openings} &middot;
              other {i.other_openings} &middot; AI offset {i.ai_offset_pct:.1f}%</td>
        </tr>"""
        )

    total_layoffs = sum(i.layoffs for i in impacts)
    total_ai = sum(i.ai_openings for i in impacts)
    total_other = sum(i.other_openings for i in impacts)
    total_net = total_ai + total_other - total_layoffs

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Meta Layoff vs. Hiring Tracker</title>
<style>
  body {{ font-family: -apple-system, Segoe UI, Roboto, sans-serif;
          margin: 40px; color: #1a1a1a; background: #fafafa; }}
  h1 {{ font-size: 22px; margin-bottom: 4px; }}
  .sub {{ color: #666; font-size: 13px; margin-bottom: 24px; }}
  table {{ border-collapse: collapse; width: 100%; max-width: 900px; }}
  td {{ padding: 8px 10px; vertical-align: middle; }}
  .label {{ width: 180px; font-weight: 600; }}
  .barcell {{ width: 320px; }}
  .bar {{ height: 26px; border-radius: 4px; color: #fff; font-size: 12px;
          display: flex; align-items: center; min-width: 44px; }}
  .bar.left span {{ margin-left: 8px; }}
  .bar.right {{ margin-left: auto; justify-content: flex-end; }}
  .bar.right span {{ margin-right: 8px; }}
  .meta {{ color: #555; font-size: 12px; }}
  .totals {{ margin-top: 26px; font-size: 14px; }}
  .totals b {{ font-size: 16px; }}
  .pos {{ color: #2e7d32; }} .neg {{ color: #c62828; }}
</style>
</head>
<body>
  <h1>Meta &mdash; Net Headcount Impact by Division</h1>
  <div class="sub">Reported layoffs vs. AI &amp; other open roles.
    Green = net growth, red = net loss. Illustrative dataset.</div>
  <table>{''.join(bars)}
  </table>
  <div class="totals">
    Company-wide: layoffs <b>{total_layoffs}</b>,
    AI openings <b>{total_ai}</b>, other openings <b>{total_other}</b> &mdash;
    net <b class="{'pos' if total_net >= 0 else 'neg'}">{total_net:+d}</b>
  </div>
</body>
</html>
"""


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Meta layoff vs. hiring tracker")
    parser.add_argument(
        "--html", metavar="PATH", help="write an HTML dashboard to PATH"
    )
    parser.add_argument(
        "--data", metavar="PATH", default=str(DATA_FILE), help="path to dataset JSON"
    )
    args = parser.parse_args(argv)

    impacts = load_impacts(Path(args.data))

    print(render_table(impacts))

    if args.html:
        out = Path(args.html)
        out.write_text(render_html(impacts))
        print(f"\nHTML dashboard written to {out}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
