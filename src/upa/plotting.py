"""Visualisation helpers for survival curves."""

from __future__ import annotations

import logging
from pathlib import Path

import matplotlib.pyplot as plt
import pandas as pd

logger = logging.getLogger(__name__)


def plot_single_zone(
    buildings_curve: pd.DataFrame,
    blocks_curve: pd.DataFrame,
    zone_id: str,
    output_dir: Path,
    description: str = "",
) -> Path:
    """
    Plot survival curves for a single analysis zone and save as PNG + CSV.

    Parameters
    ----------
    buildings_curve, blocks_curve:
        DataFrames from ``metrics.survival_curve`` with columns
        ``threshold_m2``, ``count_ge``, ``share_ge``.
    zone_id:
        Short identifier used in the filename and title.
    output_dir:
        Directory where the PNG and CSV will be written.
    description:
        Optional human-readable zone description for the plot title.

    Returns
    -------
    Path to the saved PNG file.
    """
    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    fig, ax = plt.subplots(figsize=(8, 5))

    for df, label, color, marker in [
        (buildings_curve, "Buildings", "#2563EB", "o"),
        (blocks_curve, "Blocks (manzanas)", "#DC2626", "s"),
    ]:
        valid = df.dropna(subset=["share_ge"])
        if valid.empty:
            logger.warning("%s curve is empty — skipping", label)
            continue
        ax.plot(
            valid["threshold_m2"],
            valid["share_ge"],
            marker=marker,
            linewidth=2,
            markersize=6,
            label=f"{label} (n={int(df['count_ge'].iloc[0]) if not df.empty else 0})",
            color=color,
        )

    ax.set_xscale("log")
    ax.set_xlabel("Minimum area threshold (m²)", fontsize=11)
    ax.set_ylabel("Share of features with area ≥ T", fontsize=11)
    title = f"Survival curve — {zone_id}"
    if description:
        title += f"\n{description}"
    ax.set_title(title, fontsize=12)
    ax.set_ylim(0, 1.05)
    ax.set_xticks([50, 100, 200, 500, 1000, 2000, 5000])
    ax.get_xaxis().set_major_formatter(plt.FuncFormatter(lambda x, _: f"{int(x):,}"))
    ax.legend(fontsize=10)
    ax.grid(True, which="both", alpha=0.3)

    fig.tight_layout()
    png_path = output_dir / f"{zone_id}_survival_curve.png"
    fig.savefig(png_path, dpi=150, bbox_inches="tight")
    plt.close(fig)
    logger.info("Plot saved: %s", png_path)

    # Save combined CSV
    buildings_curve = buildings_curve.copy()
    buildings_curve.insert(0, "feature_type", "buildings")
    blocks_curve = blocks_curve.copy()
    blocks_curve.insert(0, "feature_type", "blocks")
    combined = pd.concat([buildings_curve, blocks_curve], ignore_index=True)
    csv_path = output_dir / f"{zone_id}_survival_curve.csv"
    combined.to_csv(csv_path, index=False)
    logger.info("CSV saved: %s", csv_path)

    return png_path
