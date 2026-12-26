#!/usr/bin/env python3
"""RightTrauma — Professional 12-Slide Editable PowerPoint Generator (.pptx).

Generates: RightTrauma_Pitch_Deck.pptx (16:9 widescreen, native editable shapes,
native PowerPoint charts, speaker notes on every slide, zero overlap).

Usage:
  pip install python-pptx
  python build_pptx.py

Reads data/benchmark_results.json automatically (with built-in fallback if missing).
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

try:
    from pptx import Presentation
    from pptx.chart.data import CategoryChartData
    from pptx.dml.color import RGBColor
    from pptx.enum.chart import XL_CHART_TYPE, XL_LABEL_POSITION
    from pptx.enum.dml import MSO_LINE_DASH_STYLE
    from pptx.enum.shapes import MSO_CONNECTOR, MSO_SHAPE
    from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
    from pptx.util import Inches, Pt
except ImportError:
    print("Missing dependency 'python-pptx'. Install it first:")
    print("  pip install python-pptx")
    sys.exit(1)

ROOT = Path(__file__).resolve().parent
OUTPUT_PATH = ROOT / "RightTrauma_Pitch_Deck.pptx"
BENCH_PATH = ROOT / "data" / "benchmark_results.json"

# ---------------------------------------------------------------------------
# Color Palette (Matches RightTrauma Web App & HTML Deck)
# ---------------------------------------------------------------------------
NAVY = RGBColor(0x0B, 0x16, 0x2C)
NAVY_2 = RGBColor(0x11, 0x24, 0x42)
NAVY_SOFT = RGBColor(0x1E, 0x3A, 0x5F)
TEAL = RGBColor(0x0F, 0x76, 0x6E)
TEAL_LT = RGBColor(0x2D, 0xD4, 0xBF)
TEAL_BG = RGBColor(0xF0, 0xFD, 0xFA)
TEAL_BORDER = RGBColor(0x5E, 0xEA, 0xD4)
AMBER = RGBColor(0xF5, 0x9E, 0x0B)
AMBER_DK = RGBColor(0xB4, 0x53, 0x09)
AMBER_BG = RGBColor(0xFF, 0xFB, 0xEB)
AMBER_BORDER = RGBColor(0xFC, 0xD3, 0x4D)
RED = RGBColor(0xDC, 0x26, 0x26)
RED_DK = RGBColor(0xB9, 0x1C, 0x1C)
RED_BG = RGBColor(0xFE, 0xF2, 0xF2)
RED_BORDER = RGBColor(0xFC, 0xA5, 0xA5)
GREEN = RGBColor(0x16, 0xA3, 0x4A)
GREEN_DK = RGBColor(0x15, 0x80, 0x3D)
GREEN_BG = RGBColor(0xDC, 0xFC, 0xE7)
BLUE = RGBColor(0x25, 0x63, 0xEB)
BLUE_BG = RGBColor(0xEF, 0xF6, 0xFF)
BLUE_BORDER = RGBColor(0x93, 0xC5, 0xFD)
SLATE = RGBColor(0x47, 0x55, 0x69)
MUTED = RGBColor(0x64, 0x74, 0x8B)
LIGHT_BG = RGBColor(0xF8, 0xFA, 0xFC)
BORDER = RGBColor(0xCB, 0xD5, 0xE1)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
DARK_CARD = RGBColor(0x14, 0x2A, 0x4D)
DARK_TEXT_MUTED = RGBColor(0xCB, 0xD5, 0xE1)

FONT_MAIN = "Segoe UI"
FONT_MONO = "Consolas"
TOTAL_SLIDES = 12

FALLBACK_BENCH = {
    "seed": 20261226,
    "runs": 1000,
    "policies": {
        "naive_nearest": {
            "medianMin": 23.9,
            "p95Min": 87.9,
            "goldenHourPct": 69.5,
            "goldenHourCi95": [66.6, 72.4],
            "referralLoopPct": 35.6,
            "referralReductionPct": 0.0,
            "overTriagePct": 0.0,
        },
        "always_l1": {
            "medianMin": 33.5,
            "p95Min": 78.5,
            "goldenHourPct": 85.3,
            "goldenHourCi95": [83.1, 87.5],
            "referralLoopPct": 9.7,
            "referralReductionPct": 72.8,
            "overTriagePct": 22.8,
        },
        "right_trauma": {
            "medianMin": 19.6,
            "p95Min": 62.5,
            "goldenHourPct": 94.3,
            "goldenHourCi95": [92.9, 95.7],
            "referralLoopPct": 2.1,
            "referralReductionPct": 94.1,
            "overTriagePct": 5.4,
        },
    },
    "staleSweep": [
        {"staleRatePct": 0, "rightTraumaReferralPct": 0.7, "rightTraumaGoldenHourPct": 91.7},
        {"staleRatePct": 10, "rightTraumaReferralPct": 1.3, "rightTraumaGoldenHourPct": 93.9},
        {"staleRatePct": 25, "rightTraumaReferralPct": 2.7, "rightTraumaGoldenHourPct": 93.1},
        {"staleRatePct": 40, "rightTraumaReferralPct": 4.2, "rightTraumaGoldenHourPct": 93.3},
    ],
    "deadZoneSweep": [
        {"deadZoneDelayMin": 0, "rightTraumaMedianMin": 19.6, "rightTraumaGoldenHourPct": 94.3},
        {"deadZoneDelayMin": 2, "rightTraumaMedianMin": 20.6, "rightTraumaGoldenHourPct": 93.8},
        {"deadZoneDelayMin": 5, "rightTraumaMedianMin": 22.1, "rightTraumaGoldenHourPct": 93.4},
        {"deadZoneDelayMin": 10, "rightTraumaMedianMin": 24.6, "rightTraumaGoldenHourPct": 92.9},
    ],
}


def load_benchmark_data() -> dict:
    if BENCH_PATH.is_file():
        try:
            return json.loads(BENCH_PATH.read_text(encoding="utf-8"))
        except Exception:
            pass
    return FALLBACK_BENCH


# ---------------------------------------------------------------------------
# Shape & Text Helpers
# ---------------------------------------------------------------------------
def set_slide_bg(slide, color: RGBColor) -> None:
    bg = slide.background
    fill = bg.fill
    fill.solid()
    fill.fore_color.rgb = color


def add_rect(
    slide,
    x: float,
    y: float,
    w: float,
    h: float,
    fill_color: RGBColor,
    border_color: RGBColor | None = None,
    border_pt: float = 1.0,
    rounded: bool = False,
    radius: float = 0.06,
):
    shape_type = MSO_SHAPE.ROUNDED_RECTANGLE if rounded else MSO_SHAPE.RECTANGLE
    shp = slide.shapes.add_shape(shape_type, Inches(x), Inches(y), Inches(w), Inches(h))
    shp.shadow.inherit = False
    if rounded:
        try:
            shp.adjustments[0] = radius
        except Exception:
            pass
    shp.fill.solid()
    shp.fill.fore_color.rgb = fill_color
    if border_color is not None:
        shp.line.color.rgb = border_color
        shp.line.width = Pt(border_pt)
    else:
        shp.line.fill.background()
    return shp


def add_text(
    slide,
    x: float,
    y: float,
    w: float,
    h: float,
    text: str,
    size: float = 14,
    color: RGBColor = NAVY,
    bold: bool = False,
    italic: bool = False,
    align: PP_ALIGN = PP_ALIGN.LEFT,
    valign: MSO_ANCHOR = MSO_ANCHOR.TOP,
    font_name: str = FONT_MAIN,
    line_spacing: float = 1.15,
):
    tb = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = valign
    tf.margin_left = Inches(0.04)
    tf.margin_right = Inches(0.04)
    tf.margin_top = Inches(0.02)
    tf.margin_bottom = Inches(0.02)
    p = tf.paragraphs[0]
    p.alignment = align
    p.line_spacing = line_spacing
    run = p.add_run()
    run.text = text
    run.font.name = font_name
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.italic = italic
    run.font.color.rgb = color
    return tb


def add_bullets(
    slide,
    x: float,
    y: float,
    w: float,
    h: float,
    items: list[str],
    size: float = 12.5,
    color: RGBColor = NAVY,
    space_after: float = 6,
):
    tb = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_left = Inches(0.04)
    tf.margin_right = Inches(0.04)
    tf.margin_top = Inches(0.02)
    tf.margin_bottom = Inches(0.02)
    for i, item in enumerate(items):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.space_after = Pt(space_after)
        p.line_spacing = 1.18
        r_dot = p.add_run()
        r_dot.text = "▸ "
        r_dot.font.name = FONT_MAIN
        r_dot.font.size = Pt(size)
        r_dot.font.bold = True
        r_dot.font.color.rgb = TEAL
        r_txt = p.add_run()
        r_txt.text = item
        r_txt.font.name = FONT_MAIN
        r_txt.font.size = Pt(size)
        r_txt.font.color.rgb = color
    return tb


def add_pill(
    slide,
    x: float,
    y: float,
    w: float,
    h: float,
    text: str,
    bg_color: RGBColor,
    text_color: RGBColor,
    size: float = 9.5,
    border_color: RGBColor | None = None,
):
    shp = add_rect(slide, x, y, w, h, bg_color, border_color=border_color, rounded=True, radius=0.5)
    tf = shp.text_frame
    tf.word_wrap = False
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    tf.margin_left = Inches(0.06)
    tf.margin_right = Inches(0.06)
    tf.margin_top = Inches(0.0)
    tf.margin_bottom = Inches(0.0)
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.CENTER
    r = p.add_run()
    r.text = text
    r.font.name = FONT_MAIN
    r.font.size = Pt(size)
    r.font.bold = True
    r.font.color.rgb = text_color
    return shp


def add_notes(slide, notes: str) -> None:
    slide.notes_slide.notes_text_frame.text = notes


def add_chrome(
    slide,
    slide_num: int,
    eyebrow: str,
    title: str,
    subtitle: str,
    dark: bool = False,
    footer_left: str = "RightTrauma · Road Safety Hackathon 2027 (PanIIT Odisha & CoERS, IIT Madras)",
) -> None:
    set_slide_bg(slide, NAVY if dark else WHITE)
    if not dark:
        # Three-stop top accent stripe (navy -> teal -> amber)
        add_rect(slide, 0, 0, 6.2, 0.085, NAVY)
        add_rect(slide, 6.2, 0, 4.7, 0.085, TEAL)
        add_rect(slide, 10.9, 0, 2.433, 0.085, AMBER)
    else:
        add_rect(slide, 0, 0, 13.333, 0.085, AMBER)

    add_text(
        slide, 0.58, 0.30, 10.5, 0.28, eyebrow.upper(),
        size=10.5, bold=True, color=AMBER if dark else TEAL,
    )
    add_text(
        slide, 0.58, 0.56, 12.15, 0.58, title,
        size=27, bold=True, color=WHITE if dark else NAVY,
    )
    if subtitle:
        add_text(
            slide, 0.58, 1.14, 12.1, 0.40, subtitle,
            size=13.5, color=DARK_TEXT_MUTED if dark else SLATE,
        )

    # Footer separator & labels
    line_col = NAVY_SOFT if dark else RGBColor(0xE2, 0xE8, 0xF0)
    add_rect(slide, 0.58, 6.96, 12.17, 0.015, line_col)
    add_text(
        slide, 0.58, 7.03, 9.5, 0.28, footer_left,
        size=9.5, color=DARK_TEXT_MUTED if dark else MUTED,
    )
    add_text(
        slide, 10.8, 7.03, 1.95, 0.28, f"Slide {slide_num} of {TOTAL_SLIDES}",
        size=9.5, bold=True, color=DARK_TEXT_MUTED if dark else MUTED, align=PP_ALIGN.RIGHT,
    )


def add_ribbon(slide, x: float, y: float, w: float, h: float, text: str) -> None:
    add_rect(slide, x, y, w, h, NAVY, rounded=True, radius=0.10)
    add_rect(slide, x, y, 0.11, h, AMBER)
    add_text(
        slide, x + 0.24, y + 0.06, w - 0.38, h - 0.12, text,
        size=13, bold=True, color=WHITE, valign=MSO_ANCHOR.MIDDLE,
    )


def style_table_cell(
    cell,
    text: str,
    bg_color: RGBColor,
    text_color: RGBColor = NAVY,
    size: float = 11,
    bold: bool = False,
    align: PP_ALIGN = PP_ALIGN.LEFT,
    font_name: str = FONT_MAIN,
) -> None:
    cell.fill.solid()
    cell.fill.fore_color.rgb = bg_color
    cell.vertical_anchor = MSO_ANCHOR.MIDDLE
    cell.margin_left = Inches(0.10)
    cell.margin_right = Inches(0.10)
    cell.margin_top = Inches(0.06)
    cell.margin_bottom = Inches(0.06)
    tf = cell.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.alignment = align
    r = p.add_run()
    r.text = text
    r.font.name = font_name
    r.font.size = Pt(size)
    r.font.bold = bold
    r.font.color.rgb = text_color


# ---------------------------------------------------------------------------
# Slide Builders (1 to 12)
# ---------------------------------------------------------------------------
def build_slide_1(prs: Presentation) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_slide_bg(slide, NAVY)
    # Decorative geometric bands
    add_rect(slide, 0, 0, 13.333, 0.10, AMBER)
    add_rect(slide, 9.6, 0.10, 3.733, 7.40, NAVY_2)
    add_rect(slide, 10.7, 0.10, 2.633, 7.40, RGBColor(0x0D, 0x3D, 0x45))

    # Top badges
    add_pill(slide, 0.65, 0.52, 4.10, 0.36, "ROAD SAFETY HACKATHON 2027 · THEME 3", AMBER, NAVY, size=9.5)
    add_pill(slide, 8.75, 0.52, 3.90, 0.36, "PanIIT Odisha & CoERS, IIT Madras", DARK_CARD, WHITE, size=9.5, border_color=TEAL_LT)

    # RT Emblem
    emblem = add_rect(slide, 0.65, 1.55, 0.84, 0.84, AMBER, rounded=True, radius=0.18)
    tf = emblem.text_frame
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.CENTER
    r = p.add_run()
    r.text = "RT"
    r.font.name = FONT_MAIN
    r.font.size = Pt(28)
    r.font.bold = True
    r.font.color.rgb = NAVY
    add_text(slide, 1.66, 1.72, 5.0, 0.50, "RIGHTTRAUMA", size=24, bold=True, color=TEAL_LT)

    # Main Title
    add_text(slide, 0.65, 2.62, 8.5, 1.95, "The Right Hospital,\nThe First Time.", size=52, bold=True, color=WHITE, line_spacing=1.06)
    add_text(
        slide, 0.65, 4.65, 8.2, 0.88,
        "Software-only Golden-Hour dispatch & rural trauma triage —\neven on 2G or zero-signal highways along NH-16, Odisha.",
        size=18, color=DARK_TEXT_MUTED, line_spacing=1.28,
    )

    # Feature pills
    pills = [
        ("₹0 Vehicle Hardware", 0.65, 2.08),
        ("Zero App Download", 2.85, 1.98),
        ("EN / ଓଡ଼ିଆ Pictograms", 4.95, 2.22),
        ("Two-Way 2G SMS", 7.29, 1.92),
    ]
    for label, px, pw in pills:
        add_pill(slide, px, 5.75, pw, 0.38, label, DARK_CARD, WHITE, size=10, border_color=TEAL_LT)

    # Right summary card
    add_rect(slide, 9.95, 1.75, 2.75, 3.65, DARK_CARD, border_color=TEAL_LT, border_pt=1.5, rounded=True, radius=0.06)
    add_text(slide, 10.22, 2.02, 2.22, 0.30, "PROOF SNAPSHOT", size=10, bold=True, color=AMBER)
    for idx, (big, desc) in enumerate([
        ("94.3%", "Inside 60m Golden Hour\n(vs 69.5% nearest clinic)"),
        ("-94.1%", "Wrong-door referral loops\n(1,000-run simulation)"),
        ("~₹3k–8k", "Cost per district / month\nwith ₹0 hardware"),
    ]):
        yy = 2.45 + idx * 0.96
        add_text(slide, 10.22, yy, 2.22, 0.42, big, size=24, bold=True, color=TEAL_LT if idx < 2 else AMBER)
        add_text(slide, 10.22, yy + 0.40, 2.22, 0.46, desc, size=10.5, color=DARK_TEXT_MUTED)

    # Bottom bar
    add_rect(slide, 0.65, 6.72, 12.0, 0.015, NAVY_SOFT)
    add_text(slide, 0.65, 6.84, 7.2, 0.34, "Team: Loga  ·  Naresh  ·  Lokesh  ·  Jana", size=12, bold=True, color=WHITE)
    add_text(slide, 8.2, 6.84, 4.45, 0.34, "NH-16 Khordha–Bhubaneswar–Cuttack PoC", size=11.5, color=DARK_TEXT_MUTED, align=PP_ALIGN.RIGHT)
    add_notes(slide, "Open with a 10-second hook: RightTrauma stops wrong-door referral loops so crash victims reach a ready trauma hospital the first time—even on 2G or zero-signal rural highways.")


def build_slide_2(prs: Presentation) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_chrome(
        slide, 2, "02 · The Problem Reality",
        "Almost Half of Road Crashes in Odisha Turn Fatal",
        "India's crashes are getting deadlier—and rural highways pay the heaviest price inside the first 60 minutes.",
    )

    # Left hero cards
    add_rect(slide, 0.58, 1.72, 5.75, 1.95, RED_BG, border_color=RED_BORDER, border_pt=1.5, rounded=True)
    add_text(slide, 0.88, 1.92, 5.15, 0.88, "~49.6%", size=50, bold=True, color=RED_DK)
    add_text(
        slide, 0.88, 2.86, 5.15, 0.62,
        "Odisha Fatality Severity (2024)\n6,142 deaths across 12,375 road crashes",
        size=13.5, bold=True, color=NAVY,
    )

    add_rect(slide, 0.58, 3.88, 2.78, 1.65, LIGHT_BG, border_color=BORDER, rounded=True)
    add_text(slide, 0.82, 4.10, 2.30, 0.60, "60 min", size=34, bold=True, color=NAVY)
    add_text(slide, 0.82, 4.76, 2.30, 0.62, "The Golden Hour — fast, proper trauma care saves lives.", size=11.5, color=SLATE)

    add_rect(slide, 3.55, 3.88, 2.78, 1.65, TEAL_BG, border_color=TEAL_BORDER, rounded=True)
    add_text(slide, 3.79, 4.10, 2.30, 0.60, "₹0", size=34, bold=True, color=TEAL)
    add_text(slide, 3.79, 4.76, 2.30, 0.62, "New helmet, chip, or vehicle hardware required.", size=11.5, color=SLATE)

    # Right native Column Chart
    add_rect(slide, 6.60, 1.72, 6.15, 3.81, LIGHT_BG, border_color=BORDER, rounded=True)
    add_text(slide, 6.86, 1.88, 5.65, 0.36, "Deaths per 100 Road Accidents (Severity Trend)", size=13.5, bold=True, color=NAVY)

    chart_data = CategoryChartData()
    chart_data.categories = ["2005 India", "2024 India", "2024 Odisha"]
    chart_data.add_series("Deaths per 100 Crashes", (21.6, 36.3, 49.6))
    chart_frame = slide.shapes.add_chart(
        XL_CHART_TYPE.COLUMN_CLUSTERED, Inches(6.82), Inches(2.26), Inches(5.70), Inches(2.90), chart_data
    )
    chart = chart_frame.chart
    chart.has_title = False
    chart.has_legend = False
    plot = chart.plots[0]
    plot.gap_width = 75
    series = plot.series[0]
    for i, col in enumerate((SLATE, AMBER, RED)):
        pt = series.points[i]
        pt.format.fill.solid()
        pt.format.fill.fore_color.rgb = col
    series.has_data_labels = True
    series.data_labels.show_value = True
    series.data_labels.position = XL_LABEL_POSITION.OUTSIDE_END
    series.data_labels.font.size = Pt(12)
    series.data_labels.font.bold = True
    series.data_labels.font.color.rgb = NAVY
    chart.value_axis.maximum_scale = 60.0
    chart.value_axis.minimum_scale = 0.0
    chart.value_axis.tick_labels.font.size = Pt(10)
    chart.category_axis.tick_labels.font.size = Pt(11)
    chart.category_axis.tick_labels.font.bold = True

    add_text(slide, 6.86, 5.18, 5.65, 0.28, "Source figures per project brief; cite official MoRTH/Odisha reports in final submission.", size=9, italic=True, color=MUTED)

    add_ribbon(slide, 0.58, 5.88, 12.17, 0.80, "“Other apps send a crash victim to the nearest hospital. RightTrauma sends them to the right hospital — before a single minute is wasted.”")
    add_notes(slide, "Anchor the judges with verified Odisha 2024 figures (~49.6 deaths per 100 crashes: 6,142 deaths in 12,375 crashes) and India's severity climb from 21.6 (2005) to 36.3 (2024).")


def build_slide_3(prs: Presentation) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_chrome(
        slide, 3, "03 · The Hidden Killer",
        "Wrong-Door Referrals Break the 60-Minute Golden Hour",
        "Illustrative scenario: 9:10 PM monsoon night on NH-16, Odisha — same crash, two completely different outcomes.",
    )

    # Timeline container
    add_rect(slide, 0.58, 1.75, 12.17, 2.95, LIGHT_BG, border_color=BORDER, rounded=True)

    # Scale: x0 = 2.85, 1 min = 0.115 in (75m = 8.625 in -> ends at 11.475 in)
    x0 = 2.85
    scale = 0.112
    x_60 = x0 + 60 * scale

    # Row 1: Without RightTrauma = 75m
    add_text(slide, 0.82, 2.28, 1.95, 0.62, "Without RightTrauma\nNearest small clinic first", size=12, bold=True, color=RED_DK)
    segs_bad = [
        (12, BLUE, "12m Clinic"),
        (22, AMBER_DK, "22m Paperwork / No CT"),
        (41, RED, "41m 2nd Transfer + Re-check"),
    ]
    cx = x0
    for mins, col, lbl in segs_bad:
        sw = mins * scale
        shp = add_rect(slide, cx, 2.26, sw - 0.03, 0.64, col, rounded=True, radius=0.08)
        tf = shp.text_frame
        tf.vertical_anchor = MSO_ANCHOR.MIDDLE
        p = tf.paragraphs[0]
        p.alignment = PP_ALIGN.CENTER
        r = p.add_run()
        r.text = lbl
        r.font.name = FONT_MAIN
        r.font.size = Pt(10.5)
        r.font.bold = True
        r.font.color.rgb = WHITE
        cx += sw
    add_text(slide, cx + 0.08, 2.38, 1.15, 0.42, "75m ✕", size=15, bold=True, color=RED_DK)

    # Row 2: With RightTrauma = 36m
    add_text(slide, 0.82, 3.45, 1.95, 0.62, "With RightTrauma\nPre-alerted ready hospital", size=12, bold=True, color=TEAL)
    segs_good = [
        (28, BLUE, "28m Straight to Ready Bay"),
        (8, TEAL, "8m ER"),
    ]
    cx = x0
    for mins, col, lbl in segs_good:
        sw = mins * scale
        shp = add_rect(slide, cx, 3.43, sw - 0.03, 0.64, col, rounded=True, radius=0.08)
        tf = shp.text_frame
        tf.vertical_anchor = MSO_ANCHOR.MIDDLE
        p = tf.paragraphs[0]
        p.alignment = PP_ALIGN.CENTER
        r = p.add_run()
        r.text = lbl
        r.font.name = FONT_MAIN
        r.font.size = Pt(10.5 if mins > 10 else 9.5)
        r.font.bold = True
        r.font.color.rgb = WHITE
        cx += sw
    add_text(slide, cx + 0.12, 3.55, 3.60, 0.42, "36m ✓   (39m saved · 24m left)", size=14.5, bold=True, color=GREEN_DK)

    # Dashed 60-min Golden Hour limit line (drawn on top!)
    line_shape = slide.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, Inches(x_60), Inches(2.05), Inches(x_60), Inches(4.42))
    line_shape.line.color.rgb = RED_DK
    line_shape.line.width = Pt(2.5)
    line_shape.line.dash_style = MSO_LINE_DASH_STYLE.DASH
    add_pill(slide, x_60 - 1.25, 1.84, 2.50, 0.28, "60-MIN GOLDEN HOUR LIMIT", RED_DK, WHITE, size=8.5)

    # 3 explanatory cards
    cards = [
        (0.58, RED_BG, RED_BORDER, "12m · False Relief", "Panicked auto driver rushes toward the closest hospital sign on the map in heavy monsoon rain."),
        (4.74, AMBER_BG, AMBER_BORDER, "22m · Heartbreaking News", "After intake & paperwork: “No CT scanner. No brain surgeon. No blood bank.” Second ambulance needed."),
        (8.90, TEAL_BG, TEAL_BORDER, "39m Faster First Door", "Checking live readiness and texting the ER ahead puts Ramesh into trauma care with 24 min to spare."),
    ]
    for cx, bg, brd, heading, body in cards:
        add_rect(slide, cx, 4.96, 3.85, 1.48, bg, border_color=brd, border_pt=1.5, rounded=True)
        add_text(slide, cx + 0.22, 5.14, 3.41, 0.36, heading, size=14, bold=True, color=NAVY)
        add_text(slide, cx + 0.22, 5.56, 3.41, 0.72, body, size=11.5, color=SLATE)

    add_text(slide, 0.58, 6.56, 12.17, 0.28, "Note: Ramesh's story and minutes are illustrative examples. Live prototype calculates dynamic ETAs from GPS, speed multipliers, and modeled PoC assumptions.", size=9.5, italic=True, color=MUTED)
    add_notes(slide, "Walk through the arithmetic cleanly: Without RightTrauma = 12 + 22 + 41 = 75 min (15 min late). With RightTrauma = 28 + 8 = 36 min — that is 39 minutes saved and 24 minutes left inside the Golden Hour.")


def build_slide_4(prs: Presentation) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_chrome(
        slide, 4, "04 · Our Solution",
        "3 Steps, Zero App Download, Zero New Hardware",
        "Designed for stressed rural bystanders in English or ଓଡ଼ିଆ — plus one-tap clinical depth for trained 108 ambulance staff.",
    )

    cols = [
        (
            0.58, TEAL_BG, TEAL_BORDER, "STEP 1 · 10 SECONDS", TEAL,
            "3 Simple Picture Taps",
            "Awake?   Breathing?   Heavy bleeding?\n+ optional high-speed crash check",
            [
                "EN / ଓଡ଼ିଆ icons with zero reading required.",
                "Built-in audio prompt via Web Speech API.",
                "10s safety timer: unanswered or “Not Sure” auto-defaults to urgent care.",
                "Optional 108 EMT drawer: spine, child, pregnant, & Hidden Bleeding check (HR/SBP > 0.9).",
            ],
        ),
        (
            4.74, AMBER_BG, AMBER_BORDER, "STEP 2 · SMART RANKING", AMBER_DK,
            "Right Hospital + Freshness",
            "Drive (rain, night) + ER Wait\n+ Old Info Penalty + Backup Risk",
            [
                "Checks CT, Neuro, Blood, ICU, Child & OB readiness.",
                "Freshness Decay: Recent (+0m), Older (+6m), Out-of-date (+15m + warning).",
                "Rain (0.78× speed) & Night (0.86× speed) adjust travel time accurately.",
                "Quick Stop First: triggers CHC stabilization when main hospital >40m.",
            ],
        ),
        (
            8.90, LIGHT_BG, BORDER, "STEP 3 · 2G RESILIENCE", GREEN_DK,
            "Two-Way SMS Handshake",
            "RT1|L1|20.21,85.69|27m|TO|\nCT,NS,BLD,ICU,UNH|#482",
            [
                "Compact ≤160-character alert works without 4G.",
                "No-Signal Queue saves texts locally & auto-sends FIFO on 2G restore.",
                "Nurse sends HB|AIIMS|CT0|... → ambulance diverts live.",
                "No ACK in 5s (demo) / 90s (real) → backup phone alerted automatically.",
            ],
        ),
    ]

    for i, (cx, bg, brd, pill_txt, pill_col, heading, box_txt, bullets) in enumerate(cols):
        add_rect(slide, cx, 1.78, 3.85, 4.02, bg, border_color=brd, border_pt=1.5, rounded=True)
        add_pill(slide, cx + 0.22, 1.98, 2.25, 0.30, pill_txt, pill_col, WHITE, size=9)
        add_text(slide, cx + 0.22, 2.38, 3.41, 0.42, heading, size=17, bold=True, color=NAVY)
        box_bg = NAVY if i == 2 else WHITE
        box_fg = TEAL_LT if i == 2 else NAVY
        add_rect(slide, cx + 0.22, 2.86, 3.41, 0.72, box_bg, border_color=brd if i < 2 else None, rounded=True)
        add_text(
            slide, cx + 0.32, 2.93, 3.21, 0.58, box_txt,
            size=10.5 if i == 2 else 11.2, bold=True, color=box_fg,
            align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE,
            font_name=FONT_MONO if i == 2 else FONT_MAIN,
        )
        add_bullets(slide, cx + 0.20, 3.74, 3.45, 1.95, bullets, size=11.0, space_after=6)

    add_ribbon(slide, 0.58, 6.02, 12.17, 0.70, "Zero AI black box · Zero blockchain · Zero new sensors — 100% deterministic, explainable, and built for real rural India.")
    add_notes(slide, "Walk through the 3 steps from bystander tap to nurse SMS. Emphasize that no app download or smart helmet is needed—it works immediately on ordinary phones and 108 ambulances.")


def build_slide_5(prs: Presentation) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_chrome(
        slide, 5, "05 · Competitive Edge",
        "Why RightTrauma Beats Typical Hackathon Entries",
        "Deployable tomorrow with zero hardware cost, real offline resilience, and direct alignment with Indian public schemes.",
    )

    rows_data = [
        ("Capability", "Nearest-Hospital SOS", "Smart Helmet / IoT", "Green Corridor Only", "RightTrauma ✓"),
        ("Stops wrong-door referral loops", "✕ Nearest only", "✕ Sends SOS only", "~ Assumes right dest.", "✓ Capability-aware"),
        ("Vehicle hardware cost", "₹0", "₹1,500–₹8,000+", "Signal infra required", "✓ ₹0 (software-only)"),
        ("Works in 2G / zero-signal zones", "✕ Needs 4G data", "✕ Needs IoT signal", "✕ Connected grid", "✓ 2-way SMS + queue"),
        ("Prices stale hospital data", "✕ Ignored", "✕ N/A", "✕ Ignored", "✓ +0m / +6m / +15m"),
        ("Multi-victim bus crash balancing", "✕ Chokes 1 ER", "✕ N/A", "✕ Single route", "✓ L1 → L2 → L3 surge"),
        ("EN / ଓଡ଼ିଆ zero-reading UX", "✕ Text forms", "✕ N/A", "✕ Backend only", "✓ Icons + audio + 10s"),
        ("PM-RAHAT · Rah-Veer · eDAR fit", "✕ Not included", "✕ Not included", "✕ Not included", "✓ Schema-ready PoC"),
    ]

    tbl_shape = slide.shapes.add_table(len(rows_data), 5, Inches(0.58), Inches(1.80), Inches(12.17), Inches(4.55))
    tbl = tbl_shape.table
    col_widths = [3.55, 2.05, 2.05, 2.12, 2.40]
    for ci, cw in enumerate(col_widths):
        tbl.columns[ci].width = Inches(cw)

    for ri, row in enumerate(rows_data):
        for ci, val in enumerate(row):
            if ri == 0:
                bg = TEAL if ci == 4 else NAVY
                style_table_cell(tbl.cell(ri, ci), val, bg, WHITE, size=11.5, bold=True, align=PP_ALIGN.LEFT if ci == 0 else PP_ALIGN.CENTER)
            else:
                if ci == 4:
                    style_table_cell(tbl.cell(ri, ci), val, TEAL_BG, GREEN_DK, size=11, bold=True, align=PP_ALIGN.CENTER)
                elif ci == 0:
                    bg = LIGHT_BG if ri % 2 == 0 else WHITE
                    style_table_cell(tbl.cell(ri, ci), val, bg, NAVY, size=11, bold=True)
                else:
                    bg = LIGHT_BG if ri % 2 == 0 else WHITE
                    fg = RED_DK if val.startswith("✕") else AMBER_DK if val.startswith("~") else SLATE
                    style_table_cell(tbl.cell(ri, ci), val, bg, fg, size=10.5, align=PP_ALIGN.CENTER)

    add_text(slide, 0.58, 6.50, 12.17, 0.30, "RightTrauma complements existing 108 EMRI dispatch and future Green Corridor investments rather than requiring expensive replacements.", size=10.5, italic=True, color=MUTED)
    add_notes(slide, "Anticipate the judge question 'How is this different from existing SOS apps or smart helmets?' Highlight zero hardware, 2G SMS resilience, freshness risk pricing, and multi-victim surge balancing.")


def build_slide_6(prs: Presentation) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_chrome(
        slide, 6, "06 · Live System Architecture",
        "Modular, Zero-Build, Works Online or 100% Offline",
        "Separate modules share one locked data contract—zero external API keys, clean fallback, and 20/20 automated tests passing.",
    )

    # Box 1: UI
    add_rect(slide, 0.58, 2.02, 2.55, 2.95, BLUE_BG, border_color=BLUE, border_pt=2, rounded=True)
    add_text(slide, 0.78, 2.24, 2.15, 0.36, "Plain-Language UI", size=14.5, bold=True, color=RGBColor(0x1E, 0x3A, 0x8A), align=PP_ALIGN.CENTER)
    add_text(
        slide, 0.78, 2.72, 2.15, 1.95,
        "index.html · styles.css\n\ntriage.js\n(EN / ଓଡ଼ିଆ pictograms)\n\n60m Waterfall Bar\n108 EMT Shock Index\n5 Guided Tabs",
        size=11, color=NAVY, align=PP_ALIGN.CENTER, line_spacing=1.25,
    )

    # Arrow 1
    arr1 = slide.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, Inches(3.22), Inches(3.32), Inches(0.40), Inches(0.32))
    arr1.fill.solid(); arr1.fill.fore_color.rgb = NAVY; arr1.line.fill.background()

    # Box 2: Core Brain
    add_rect(slide, 3.72, 1.82, 2.95, 3.35, TEAL_BG, border_color=TEAL, border_pt=2, rounded=True)
    add_text(slide, 3.92, 2.05, 2.55, 0.36, "Deterministic Core", size=14.5, bold=True, color=TEAL, align=PP_ALIGN.CENTER)
    add_text(
        slide, 3.92, 2.52, 2.55, 2.38,
        "contract.js\n(Locked shared schema)\n\nengine.js\n(Routing · Freshness · Surge)\n\nsms.js\n(RT1 / HB / ACK · Outbox)\n\n100% Explainable Rules",
        size=11, color=NAVY, align=PP_ALIGN.CENTER, line_spacing=1.25,
    )

    # Arrows 2a & 2b
    arr2a = slide.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, Inches(6.77), Inches(2.55), Inches(0.40), Inches(0.30))
    arr2a.fill.solid(); arr2a.fill.fore_color.rgb = NAVY; arr2a.line.fill.background()
    arr2b = slide.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, Inches(6.77), Inches(4.10), Inches(0.40), Inches(0.30))
    arr2b.fill.solid(); arr2b.fill.fore_color.rgb = AMBER_DK; arr2b.line.fill.background()

    # Box 3a: server.py
    add_rect(slide, 7.26, 1.82, 2.48, 1.56, NAVY, border_color=TEAL_LT, border_pt=1.5, rounded=True)
    add_text(slide, 7.42, 2.04, 2.16, 0.34, "server.py (Online)", size=13.5, bold=True, color=TEAL_LT, align=PP_ALIGN.CENTER)
    add_text(
        slide, 7.42, 2.44, 2.16, 0.80,
        "Python 3 stdlib · 8 REST APIs\n/api/sms/inbound · outbound\n/api/state/sync · /api/hospitals",
        size=10, color=WHITE, align=PP_ALIGN.CENTER, line_spacing=1.25,
    )

    # Box 3b: Offline fallback
    add_rect(slide, 7.26, 3.60, 2.48, 1.56, AMBER_BG, border_color=AMBER_DK, border_pt=1.5, rounded=True)
    add_text(slide, 7.42, 3.82, 2.16, 0.34, "Offline Fallback", size=13.5, bold=True, color=AMBER_DK, align=PP_ALIGN.CENTER)
    add_text(
        slide, 7.42, 4.22, 2.16, 0.80,
        "Browser localStorage store\nDead-Zone Outbox Queue\nAuto-flushes FIFO on 2G",
        size=10, color=NAVY, align=PP_ALIGN.CENTER, line_spacing=1.25,
    )

    # Arrow 3
    arr3 = slide.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, Inches(9.84), Inches(3.32), Inches(0.40), Inches(0.32))
    arr3.fill.solid(); arr3.fill.fore_color.rgb = NAVY; arr3.line.fill.background()

    # Box 4: Policy & Proof
    add_rect(slide, 10.34, 2.02, 2.41, 2.95, LIGHT_BG, border_color=SLATE, border_pt=1.8, rounded=True)
    add_text(slide, 10.50, 2.24, 2.09, 0.36, "Policy & Proof", size=14.5, bold=True, color=NAVY, align=PP_ALIGN.CENTER)
    add_text(
        slide, 10.50, 2.72, 2.09, 1.95,
        "policy.js\n(PM-RAHAT / eDAR / §134A)\n\ncoverage.js\n(35-point NH-16 Gap Map)\n\nbenchmark.py\n(1,000 runs · 95% CIs)",
        size=10.8, color=NAVY, align=PP_ALIGN.CENTER, line_spacing=1.25,
    )

    # Test verification strip
    strip = [
        ("9 / 9 Passed", "test_loga.js — Routing, Freshness, SMS, ACK & Surge", LIGHT_BG, BORDER, NAVY),
        ("6 / 6 Passed", "test_full.js — Waterfall, Odia, SI, Policy, Gap & Seeds", LIGHT_BG, BORDER, NAVY),
        ("5 / 5 Passed", "test_server.py — REST APIs, ≤160 guard & sync", LIGHT_BG, BORDER, NAVY),
        ("48 / 160 chars", "Live outbound RT1 SMS leaves ample 2G headroom", TEAL_BG, TEAL_BORDER, TEAL),
    ]
    for i, (big, desc, bg, brd, fg) in enumerate(strip):
        xx = 0.58 + i * 3.09
        add_rect(slide, xx, 5.52, 2.90, 1.12, bg, border_color=brd, rounded=True)
        add_text(slide, xx + 0.16, 5.66, 2.58, 0.38, big, size=18, bold=True, color=fg)
        add_text(slide, xx + 0.16, 6.06, 2.58, 0.46, desc, size=10, color=SLATE)

    add_notes(slide, "Note the engineering discipline: zero build tools, zero fragile third-party APIs, live Python 3 REST backend with seamless localStorage offline fallback, and 20/20 passing automated tests.")


def build_slide_7(prs: Presentation) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_chrome(
        slide, 7, "07 · Policy & CoERS Alignment",
        "Built to Plug Straight Into India’s Road-Safety Schemes",
        "One tap from every dispatch generates four standards-aligned packets — clearly labeled schema-ready PoC exports.",
    )

    cards = [
        (0.58, 1.82, TEAL_BG, TEAL_BORDER, "COERS FRAMEWORK", TEAL,
         "TPL Readiness Badge",
         "Displays each hospital's Trauma Care Preparedness Level across 5 live checks: CT Scanner, Neurosurgery, Blood Bank, ICU Beds, and ER Wait."),
        (6.78, 1.82, AMBER_BG, AMBER_BORDER, "ZERO DEPOSIT DELAY", AMBER_DK,
         "PM-RAHAT Cashless Notice",
         "Auto-attaches intake notice referencing cashless treatment up to ₹1.5 lakh for 7 days (24h non-life-threatening / 48h life-threatening stabilization)."),
        (0.58, 3.84, LIGHT_BG, BORDER, "GOOD SAMARITAN · MV ACT §134A", GREEN_DK,
         "Anonymous Rah-Veer Receipt",
         "Generates an anonymous-first rescue ticket (#ref, GPS, hospital, timestamp) supporting the ₹25,000 Rah-Veer reward via Odisha's District Appraisal Sub-Committee."),
        (6.78, 3.84, BLUE_BG, BLUE_BORDER, "MORTH WORKFLOW READY", BLUE,
         "eDAR Pre-Fill JSON Export",
         "One-click download with case reference, GPS, crash energy flag, triage level, EMT modifiers, routed hospital, diversion log, and timestamps."),
    ]
    for cx, cy, bg, brd, tag, tag_col, title, desc in cards:
        add_rect(slide, cx, cy, 5.97, 1.80, bg, border_color=brd, border_pt=1.5, rounded=True)
        add_pill(slide, cx + 0.24, cy + 0.22, 2.75, 0.30, tag, tag_col, WHITE, size=8.5)
        add_text(slide, cx + 0.24, cy + 0.62, 5.49, 0.38, title, size=18, bold=True, color=NAVY)
        add_text(slide, cx + 0.24, cy + 1.04, 5.49, 0.62, desc, size=11.8, color=SLATE, line_spacing=1.22)

    add_ribbon(slide, 0.58, 5.92, 12.17, 0.78, "Honest PoC Notice: No live government APIs are claimed. All TPL, PM-RAHAT, Rah-Veer, and eDAR outputs are structured, schema-ready PoC demo exports.")
    add_notes(slide, "Speak exact CoERS, MoRTH, and Odisha Health Dept language while remaining 100% transparent that all outputs are schema-ready PoC exports ready for integration in a real pilot.")


def build_slide_8(prs: Presentation, bench: dict) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    runs = bench.get("runs", 1000)
    seed = bench.get("seed", 20261226)
    add_chrome(
        slide, 8, "08 · Scientific Validation",
        f"{runs:,}-Run Monte Carlo Proof & Honest Failure Limits",
        f"Deterministic seed {seed} · NH-16 corridor · 95% confidence intervals · Common random numbers for degradation sweeps.",
    )

    pol = bench["policies"]
    rows = [
        ("Dispatch Policy", "Median ETA", "p95 Delay", "Inside 60m (95% CI)", "Wrong-Door Loops", "Loop Reduction", "Over-Triage"),
    ]
    for key, label in (("naive_nearest", "Naive Nearest"), ("always_l1", "Always-L1"), ("right_trauma", "RightTrauma ✓")):
        r = pol[key]
        rows.append((
            label,
            f"{r['medianMin']}m",
            f"{r['p95Min']}m",
            f"{r['goldenHourPct']}% ({r['goldenHourCi95'][0]}–{r['goldenHourCi95'][1]}%)",
            f"{r['referralLoopPct']}%",
            "—" if key == "naive_nearest" else f"-{r['referralReductionPct']}%",
            f"{r['overTriagePct']}%",
        ))

    tbl_s = slide.shapes.add_table(4, 7, Inches(0.58), Inches(1.70), Inches(12.17), Inches(1.92))
    tbl = tbl_s.table
    widths = [2.25, 1.35, 1.30, 2.55, 1.72, 1.60, 1.40]
    for ci, w in enumerate(widths):
        tbl.columns[ci].width = Inches(w)

    for ri, row in enumerate(rows):
        for ci, val in enumerate(row):
            if ri == 0:
                style_table_cell(tbl.cell(ri, ci), val, NAVY, WHITE, size=10.5, bold=True, align=PP_ALIGN.LEFT if ci == 0 else PP_ALIGN.CENTER)
            elif ri == 3:
                fg = GREEN_DK if ci in (3, 4, 5) else NAVY
                style_table_cell(tbl.cell(ri, ci), val, TEAL_BG, fg, size=11, bold=True, align=PP_ALIGN.LEFT if ci == 0 else PP_ALIGN.CENTER)
            else:
                bg = LIGHT_BG if ri == 2 else WHITE
                style_table_cell(tbl.cell(ri, ci), val, bg, NAVY, size=10.8, bold=(ci == 0), align=PP_ALIGN.LEFT if ci == 0 else PP_ALIGN.CENTER)

    # Bottom Left Native Line Chart: Stale Data Sweep
    stale = bench.get("staleSweep", FALLBACK_BENCH["staleSweep"])
    add_rect(slide, 0.58, 3.84, 5.95, 2.90, LIGHT_BG, border_color=BORDER, rounded=True)
    add_text(slide, 0.80, 3.96, 5.50, 0.30, "Where RightTrauma Fails: Outdated Hospital Info", size=12, bold=True, color=NAVY)
    cd1 = CategoryChartData()
    cd1.categories = [f"{s['staleRatePct']}% old" for s in stale]
    cd1.add_series("Unexpected Referral %", [s["rightTraumaReferralPct"] for s in stale])
    cf1 = slide.shapes.add_chart(XL_CHART_TYPE.LINE_MARKERS, Inches(0.76), Inches(4.28), Inches(5.58), Inches(2.08), cd1)
    c1 = cf1.chart
    c1.has_title = False; c1.has_legend = False
    s1 = c1.plots[0].series[0]
    s1.format.line.color.rgb = RED; s1.format.line.width = Pt(2.5)
    s1.has_data_labels = True; s1.data_labels.show_value = True; s1.data_labels.position = XL_LABEL_POSITION.ABOVE
    s1.data_labels.font.size = Pt(9.5); s1.data_labels.font.bold = True
    c1.value_axis.minimum_scale = 0.0; c1.value_axis.maximum_scale = 6.0
    c1.value_axis.tick_labels.font.size = Pt(9); c1.category_axis.tick_labels.font.size = Pt(9.5)
    add_text(slide, 0.80, 6.40, 5.50, 0.28, "Referral errors rise 6× at 40% stale data — proving why 2h nurse SMS matters.", size=9.2, italic=True, color=MUTED)

    # Bottom Right Native Line Chart: Dead-Zone Delay Sweep
    dz = bench.get("deadZoneSweep", FALLBACK_BENCH["deadZoneSweep"])
    add_rect(slide, 6.80, 3.84, 5.95, 2.90, LIGHT_BG, border_color=BORDER, rounded=True)
    add_text(slide, 7.02, 3.96, 5.50, 0.30, "Where RightTrauma Fails: Dead-Zone Alert Delay", size=12, bold=True, color=NAVY)
    cd2 = CategoryChartData()
    cd2.categories = [f"{d['deadZoneDelayMin']}m delay" for d in dz]
    cd2.add_series("Median ETA (min)", [d["rightTraumaMedianMin"] for d in dz])
    cf2 = slide.shapes.add_chart(XL_CHART_TYPE.LINE_MARKERS, Inches(6.98), Inches(4.28), Inches(5.58), Inches(2.08), cd2)
    c2 = cf2.chart
    c2.has_title = False; c2.has_legend = False
    s2 = c2.plots[0].series[0]
    s2.format.line.color.rgb = AMBER_DK; s2.format.line.width = Pt(2.5)
    s2.has_data_labels = True; s2.data_labels.show_value = True; s2.data_labels.position = XL_LABEL_POSITION.ABOVE
    s2.data_labels.font.size = Pt(9.5); s2.data_labels.font.bold = True
    c2.value_axis.minimum_scale = 15.0; c2.value_axis.maximum_scale = 30.0
    c2.value_axis.tick_labels.font.size = Pt(9); c2.category_axis.tick_labels.font.size = Pt(9.5)
    add_text(slide, 7.02, 6.40, 5.50, 0.28, "Golden-Hour % stays strong (94.3% → 92.9%) even at 10m late pre-alert.", size=9.2, italic=True, color=MUTED)

    add_notes(slide, "IIT Madras reviewers appreciate statistical rigor and honesty. Emphasize 95% confidence intervals, common random numbers inside the failure sweeps, and explicit PoC assumptions in data/benchmark_summary.md.")


def build_slide_9(prs: Presentation) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_chrome(
        slide, 9, "09 · Strategic Policy & Pilot",
        "NH-16 Coverage Gap Map & 90-Day Shadow Pilot",
        "Reuses the live routing engine across 35 highway spots to guide where Odisha places extra ambulances and CHC upgrades.",
    )

    # Stylized NH-16 Coverage Band
    add_rect(slide, 0.58, 1.80, 12.17, 2.02, NAVY, rounded=True, radius=0.06)
    add_text(slide, 0.88, 1.98, 11.5, 0.34, "NH-16 Khordha → Bhubaneswar → Cuttack (Monsoon Night · 35 Sampled Highway Points)", size=13, bold=True, color=WHITE)

    bands = [
        (0.88, 1.65, RED, "Red >60m"),
        (2.53, 1.75, AMBER, "Yellow ≤60m"),
        (4.28, 5.20, GREEN, "Green: Direct L1 ≤40m (AIIMS → SCB)"),
        (9.48, 1.85, AMBER, "Yellow ≤60m"),
        (11.33, 1.12, RED, "Red"),
    ]
    for bx, bw, col, lbl in bands:
        shp = add_rect(slide, bx, 2.48, bw, 0.62, col)
        tf = shp.text_frame
        tf.vertical_anchor = MSO_ANCHOR.MIDDLE
        p = tf.paragraphs[0]
        p.alignment = PP_ALIGN.CENTER
        r = p.add_run()
        r.text = lbl
        r.font.name = FONT_MAIN
        r.font.size = Pt(10)
        r.font.bold = True
        r.font.color.rgb = NAVY if col == AMBER else WHITE

    add_text(slide, 0.88, 3.20, 2.0, 0.30, "W. Khordha", size=10.5, color=DARK_TEXT_MUTED)
    add_text(slide, 2.60, 3.20, 2.0, 0.30, "DHH Khordha", size=10.5, color=DARK_TEXT_MUTED)
    add_text(slide, 5.30, 3.20, 3.4, 0.30, "AIIMS BBSR · Capital · SCB Cuttack", size=10.5, bold=True, color=TEAL_LT, align=PP_ALIGN.CENTER)
    add_text(slide, 10.75, 3.20, 1.7, 0.30, "N. Tangi", size=10.5, color=DARK_TEXT_MUTED, align=PP_ALIGN.RIGHT)
    add_text(slide, 0.88, 3.48, 11.5, 0.25, "Illustrative summary; Tab 4 computes live segments dynamically with interactive 'Add 1 ALS West' and 'Upgrade CHC Tangi' what-if toggles.", size=9.2, italic=True, color=RGBColor(0x94, 0xA3, 0xB8))

    # 3 Pilot Cards
    pilots = [
        (0.58, TEAL_BG, TEAL_BORDER, "~₹3k–8k", TEAL, "Cost per district / month", "SMS gateway volume + lightweight server.\n₹0 vehicle hardware investment."),
        (4.74, AMBER_BG, AMBER_BORDER, "90 Days", AMBER_DK, "Shadow Pilot (Zero Risk)", "Runs silently beside existing 108 EMRI dispatch along NH-16 to measure real gains."),
        (8.90, LIGHT_BG, BORDER, "2-Hour", NAVY, "Exception-First Nurse SMS", "Shift-handover ping + instant SMS when CT, neuro, or blood status changes."),
    ]
    for px, bg, brd, big, col, sub, desc in pilots:
        add_rect(slide, px, 4.10, 3.85, 1.68, bg, border_color=brd, border_pt=1.5, rounded=True)
        add_text(slide, px + 0.24, 4.28, 3.37, 0.56, big, size=30, bold=True, color=col)
        add_text(slide, px + 0.24, 4.86, 3.37, 0.30, sub, size=12.5, bold=True, color=NAVY)
        add_text(slide, px + 0.24, 5.18, 3.37, 0.50, desc, size=10.8, color=SLATE)

    add_ribbon(slide, 0.58, 6.00, 12.17, 0.72, "One platform serves bystanders, 108 paramedics, ER trauma teams, AND District CMOs planning highway investments.")
    add_notes(slide, "Show how the same routing code powers strategic planning for District CMOs—no extra backend needed. Keep the ₹3k–8k/district/month cost framed as an estimate (SMS + small VM).")


def build_slide_10(prs: Presentation) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_chrome(
        slide, 10, "10 · Team & Clear Ask",
        "Built to Run With 108 Ambulances Tomorrow",
        "Four focused builders · Modular architecture · Zero fluff · Honest, verifiable PoC",
        dark=True,
        footer_left="github.com/logashreemohan/roadsafety",
    )

    members = [
        ("LOGA", AMBER, NAVY, "Core Engine & SMS", "Two-way SMS & ACK escalation, Freshness Decay scoring, 10-victim Surge Mode, Python server.py."),
        ("NARESH", TEAL_LT, NAVY, "UI, Odia & Triage", "60-min Waterfall Bar, EN / ଓଡ଼ିଆ pictograms & audio, 10s safety rule, 108 EMT Shock Index mode."),
        ("LOKESH", WHITE, NAVY, "Policy, Map & QA", "TPL / PM-RAHAT / Rah-Veer / eDAR packet, NH-16 Gap Map, Replay Seeds & 1,000-run benchmark."),
        ("JANA", GREEN, WHITE, "Story, Deck & Video", "12-slide pitch deck, 3-minute explainer video, burned-in captions, PDF backup & submission QA."),
    ]
    for i, (role, pbg, pfg, title, desc) in enumerate(members):
        xx = 0.58 + i * 3.09
        add_rect(slide, xx, 1.92, 2.90, 2.45, DARK_CARD, border_color=NAVY_SOFT, border_pt=1.5, rounded=True)
        add_pill(slide, xx + 0.22, 2.16, 1.38, 0.30, role, pbg, pfg, size=9)
        add_text(slide, xx + 0.22, 2.60, 2.46, 0.38, title, size=15.5, bold=True, color=WHITE)
        add_text(slide, xx + 0.22, 3.04, 2.46, 1.12, desc, size=11.5, color=DARK_TEXT_MUTED, line_spacing=1.24)

    # Big Ask Card
    add_rect(slide, 0.58, 4.72, 12.17, 1.88, DARK_CARD, border_color=TEAL_LT, border_pt=2.5, rounded=True)
    add_text(slide, 0.90, 4.94, 4.0, 0.30, "OUR ASK", size=11, bold=True, color=TEAL_LT)
    add_text(
        slide, 0.90, 5.26, 11.5, 0.72,
        "Approve a 90-day non-disruptive shadow pilot on NH-16 (Khordha–Bhubaneswar–Cuttack)\nwith Odisha Health Mission, 108 EMRI, and NHAI.",
        size=20, bold=True, color=WHITE, line_spacing=1.2,
    )
    add_text(
        slide, 0.90, 6.08, 11.5, 0.34,
        "Pilot success criteria: real referral-loop reduction  ·  nurse SMS compliance  ·  end-to-end 2G SMS delivery latency.",
        size=12, color=AMBER,
    )
    add_notes(slide, "Close with a crisp, memorable, low-risk ask: a 90-day shadow pilot running beside 108 dispatch before scaling statewide.")


def build_slide_11(prs: Presentation) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_chrome(
        slide, 11, "11 · Bonus Proof · Mass-Casualty Surge Mode (#4)",
        "10-Victim NH-16 Bus Crash: No Single ER Bottleneck",
        "Preset: 2 Very Urgent (L1), 4 Serious (L2), 4 Minor (L3) on a monsoon night (+10m / +6m / +3m wait added per victim).",
    )

    # Left: Naive card
    add_rect(slide, 0.58, 1.78, 5.95, 2.25, RED_BG, border_color=RED_BORDER, border_pt=1.8, rounded=True)
    add_text(slide, 0.86, 1.98, 4.0, 0.34, "Sending Everyone to 1 Hospital", size=15.5, bold=True, color=NAVY)
    add_pill(slide, 4.78, 1.98, 1.50, 0.30, "BOTTLENECKED", RED, WHITE, size=8.5)
    add_text(slide, 0.86, 2.48, 2.6, 0.65, "4 / 10", size=40, bold=True, color=RED_DK)
    add_text(slide, 0.86, 3.16, 2.6, 0.30, "Inside 60m Golden Hour", size=11, bold=True, color=SLATE)
    add_text(slide, 3.60, 2.48, 2.6, 0.65, "70 min", size=40, bold=True, color=RED_DK)
    add_text(slide, 3.60, 3.16, 2.6, 0.30, "Peak CT/ER wait", size=11, bold=True, color=SLATE)
    add_text(slide, 0.86, 3.55, 5.4, 0.36, "Every ambulance floods one L1 center — 6 of 10 victims breach 60 minutes.", size=11, color=NAVY)

    # Right: RightTrauma card
    add_rect(slide, 6.80, 1.78, 5.95, 2.25, TEAL_BG, border_color=TEAL_BORDER, border_pt=1.8, rounded=True)
    add_text(slide, 7.08, 1.98, 3.9, 0.34, "RightTrauma Shared Plan", size=15.5, bold=True, color=NAVY)
    add_pill(slide, 10.95, 1.98, 1.55, 0.30, "+6 MORE SAVED", TEAL, WHITE, size=8.5)
    add_text(slide, 7.08, 2.48, 2.6, 0.65, "10 / 10", size=40, bold=True, color=TEAL)
    add_text(slide, 7.08, 3.16, 2.6, 0.30, "Inside 60m Golden Hour", size=11, bold=True, color=SLATE)
    add_text(slide, 9.82, 2.48, 2.6, 0.65, "34 min", size=40, bold=True, color=TEAL)
    add_text(slide, 9.82, 3.16, 2.6, 0.30, "Peak wait (-36 min)", size=11, bold=True, color=SLATE)
    add_text(slide, 7.08, 3.55, 5.4, 0.36, "Sorts L1 → L2 → L3 and dynamically spreads patients across 5 hospitals.", size=11, color=NAVY)

    # Bottom: Actual Live Load Distribution bars
    add_rect(slide, 0.58, 4.26, 12.17, 2.44, LIGHT_BG, border_color=BORDER, rounded=True)
    add_text(slide, 0.86, 4.44, 11.6, 0.34, "Actual Load Distribution from RightTrauma engine.js (10-Victim Preset)", size=13.5, bold=True, color=NAVY)

    bars = [
        ("CHC Jatni (L3)", 4, TEAL, "4 minor patients"),
        ("AIIMS Bhubaneswar (L1)", 2, RED, "2 critical (L1) patients"),
        ("DHH Khordha (L2)", 2, AMBER, "2 serious (L2) patients"),
        ("Capital Hospital BBSR (L2)", 1, AMBER_DK, "1 serious (L2) patient"),
        ("BBSR Trauma L2", 1, AMBER_DK, "1 serious (L2) patient"),
    ]
    max_bar_w = 6.30
    for i, (name, cnt, col, desc) in enumerate(bars):
        yy = 4.86 + i * 0.33
        add_text(slide, 0.86, yy, 2.85, 0.28, name, size=11, bold=True, color=NAVY, valign=MSO_ANCHOR.MIDDLE)
        add_rect(slide, 3.85, yy + 0.04, max_bar_w, 0.20, RGBColor(0xE2, 0xE8, 0xF0), rounded=True, radius=0.45)
        add_rect(slide, 3.85, yy + 0.04, max_bar_w * (cnt / 4.0), 0.20, col, rounded=True, radius=0.45)
        add_text(slide, 10.35, yy, 2.20, 0.28, desc, size=10.5, bold=True, color=SLATE, valign=MSO_ANCHOR.MIDDLE)

    add_notes(slide, "Bonus proof slide for Loga's Surge Mode (#4). Also handles edge cases cleanly in the live app: Force All CT=0 and Force All Stale (>6h) without crashing or leaving victims unassigned.")


def build_slide_12(prs: Presentation) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_chrome(
        slide, 12, "12 · Appendix · Reproducibility & Video Plan",
        "SMS Wire Formats, Replay Seeds & 3-Min Video Plan",
        "Reference slide for technical Q&A, independent judge verification, and Jana's demo video recording.",
    )

    # Left column: SMS Formats + Replay Seeds
    add_rect(slide, 0.58, 1.78, 5.95, 2.82, LIGHT_BG, border_color=BORDER, rounded=True)
    add_text(slide, 0.82, 1.94, 5.45, 0.34, "Compact 2G SMS Wire Formats (≤160 chars)", size=13.5, bold=True, color=NAVY)

    formats = [
        ("OUTBOUND ALERT", "RT1|L1|20.21,85.69|27m|TO|CT,NS,BLD,ICU,UNH|#482", NAVY, TEAL_LT),
        ("INBOUND HB (FULL)", "HB|AIIMS|CT0|NS1|BLD2|ICU1|W35", BLUE_BG, RGBColor(0x1E, 0x3A, 0x8A)),
        ("INBOUND HB (SHORT)", "HB|AIIMS|CT0|ICU1|W40", BLUE_BG, RGBColor(0x1E, 0x3A, 0x8A)),
        ("HOSPITAL ACK REPLY", "ACK|AIIMS|BAY2|CT-OK|#482", GREEN_BG, GREEN_DK),
    ]
    for i, (lbl, sample, bg, fg) in enumerate(formats):
        yy = 2.36 + i * 0.54
        add_rect(slide, 0.82, yy, 5.46, 0.44, bg, rounded=True, radius=0.14)
        add_text(slide, 0.94, yy + 0.04, 1.62, 0.36, lbl, size=8.0, bold=True, color=fg, valign=MSO_ANCHOR.MIDDLE)
        add_text(slide, 2.58, yy + 0.04, 3.64, 0.36, sample, size=8.2, bold=True, color=fg, valign=MSO_ANCHOR.MIDDLE, font_name=FONT_MONO)

    add_rect(slide, 0.58, 4.78, 5.95, 1.88, AMBER_BG, border_color=AMBER_BORDER, border_pt=1.5, rounded=True)
    add_text(slide, 0.82, 4.96, 5.45, 0.32, "Reproducible Judge Replay Seed URL", size=13.5, bold=True, color=NAVY)
    add_rect(slide, 0.82, 5.36, 5.46, 0.52, WHITE, border_color=AMBER_BORDER, rounded=True)
    add_text(
        slide, 0.94, 5.40, 5.22, 0.44,
        "?seed=20261226&rain=1&night=1&stale=0.25&lang=or&tab=triage",
        size=10, bold=True, color=NAVY, valign=MSO_ANCHOR.MIDDLE, font_name=FONT_MONO,
    )
    add_text(slide, 0.82, 6.02, 5.45, 0.46, "Repo: https://github.com/logashreemohan/roadsafety\nRun locally: python server.py --port 8080  (or open index.html offline)", size=10.2, color=SLATE)

    # Right column: 3-Minute Explainer Video Storyboard Table
    add_text(slide, 6.82, 1.82, 5.90, 0.34, "3-Minute Explainer Video Storyboard (Jana)", size=13.5, bold=True, color=NAVY)
    sb_rows = [
        ("Time", "Visual / Screen Clip", "Core Voiceover Beat"),
        ("0:00–0:25", "Odisha stat + transfer loop", "Why nearest clinic kills inside 60m"),
        ("0:25–0:55", "EN / ଓଡ଼ିଆ + Waterfall Bar", "Zero-app triage & Rain/Night flip"),
        ("0:55–1:30", "HB|CT0 + No Signal + ACK", "Live diversion & offline SMS queue"),
        ("1:30–2:00", "10-victim Surge Mode", "4/10 vs 10/10 inside Golden Hour"),
        ("2:00–2:30", "Policy modal + Gap Map", "PM-RAHAT, Rah-Veer & CMO map"),
        ("2:30–3:00", "Benchmark + ₹3k–8k pilot", "Honest limits & 108 readiness"),
    ]
    tbl_s = slide.shapes.add_table(len(sb_rows), 3, Inches(6.82), Inches(2.22), Inches(5.93), Inches(3.85))
    tbl = tbl_s.table
    tbl.columns[0].width = Inches(1.15)
    tbl.columns[1].width = Inches(2.28)
    tbl.columns[2].width = Inches(2.50)
    for ri, row in enumerate(sb_rows):
        for ci, val in enumerate(row):
            if ri == 0:
                style_table_cell(tbl.cell(ri, ci), val, NAVY, WHITE, size=10, bold=True)
            else:
                bg = LIGHT_BG if ri % 2 == 0 else WHITE
                style_table_cell(tbl.cell(ri, ci), val, bg, NAVY, size=9.8, bold=(ci == 0), font_name=FONT_MONO if ci == 0 else FONT_MAIN)

    add_rect(slide, 6.82, 6.18, 5.93, 0.48, TEAL_BG, border_color=TEAL_BORDER, rounded=True)
    add_text(slide, 7.00, 6.22, 5.58, 0.40, "Tip: Export a backup PDF from PowerPoint so Odia (ଓଡ଼ିଆ) glyphs stay crisp on any laptop.", size=9.8, bold=True, color=TEAL, valign=MSO_ANCHOR.MIDDLE)

    add_notes(slide, "Keep this appendix ready for Q&A: SMS wire syntax (TO = Trauma-Only direct, SF = Stabilize-First), Judge Replay URL parameters, and Jana's 3-minute video shot list.")


def main() -> None:
    bench = load_benchmark_data()
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)

    build_slide_1(prs)
    build_slide_2(prs)
    build_slide_3(prs)
    build_slide_4(prs)
    build_slide_5(prs)
    build_slide_6(prs)
    build_slide_7(prs)
    build_slide_8(prs, bench)
    build_slide_9(prs)
    build_slide_10(prs)
    build_slide_11(prs)
    build_slide_12(prs)

    prs.save(str(OUTPUT_PATH))
    print(f"Created {OUTPUT_PATH.name} ({len(prs.slides)} slides, 16:9 widescreen)")
    print(f"Path: {OUTPUT_PATH}")


if __name__ == "__main__":
    main()
