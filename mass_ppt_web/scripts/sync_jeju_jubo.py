#!/usr/bin/env python3
"""Sync weekly cover artwork from Catholic Diocese of Jeju bulletin (<가톨릭제주>).

Crawls https://www.diocesejeju.or.kr/index.php?mid=jubo_main, downloads page 1
of each weekly bulletin, cleanly crops the central cover artwork/photograph,
and writes JPEG assets + manifest.json into mass_ppt_web/public/data/jeju_jubo/.
"""

from __future__ import annotations

import argparse
import html as htmllib
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from PIL import Image

BASE_URL = "https://www.diocesejeju.or.kr"
LIST_URL_TEMPLATE = (
    "https://www.diocesejeju.or.kr/index.php"
    "?mid=jubo_main&listStyle=list&sort_index=regdate&order_type=desc&page={page}"
)
USER_AGENT = "Mozilla/5.0 (compatible; DongkwangMassPptSync/1.0)"

# Standard <가톨릭제주> A4 front-page artwork frame fallback (fractional coords)
DEFAULT_ART_BOX_FRAC = (0.072, 0.159, 0.928, 0.646)


def fetch_bytes(url: str, retries: int = 3, timeout: int = 25) -> bytes:
    last_err: Optional[Exception] = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except Exception as err:  # noqa: BLE001
            last_err = err
            if attempt + 1 < retries:
                time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"Failed to fetch {url}: {last_err}")


def parse_date_from_title(title: str) -> Optional[str]:
    """Parse dates like '26.12.06. 대림 제2주일' or '2026. 02. 08. 연중 제5주일'."""
    m = re.match(r"^\s*(\d{2,4})\.\s*(\d{1,2})\.\s*(\d{1,2})\.?", title)
    if not m:
        return None
    year = int(m.group(1))
    if year < 100:
        year += 2000
    month = int(m.group(2))
    day = int(m.group(3))
    if not (2000 <= year <= 2100 and 1 <= month <= 12 and 1 <= day <= 31):
        return None
    return f"{year:04d}-{month:02d}-{day:02d}"


def list_bulletins(pages: int) -> List[Dict[str, str]]:
    found: List[Dict[str, str]] = []
    seen_srls = set()

    for page in range(1, pages + 1):
        url = LIST_URL_TEMPLATE.format(page=page)
        page_html = fetch_bytes(url).decode("utf-8", errors="replace")
        matches = re.findall(
            r'document_srl=(\d+)[^>]*>\s*([^<]+?)\s*</a>',
            page_html,
        )
        for srl, raw_title in matches:
            if srl in seen_srls:
                continue
            title = " ".join(htmllib.unescape(raw_title).split())
            iso_date = parse_date_from_title(title)
            if not iso_date:
                continue
            seen_srls.add(srl)
            found.append(
                {
                    "date": iso_date,
                    "title": title,
                    "documentSrl": srl,
                    "postUrl": f"{BASE_URL}/jubo_main/{srl}",
                }
            )
    return found


def find_first_page_image_url(document_srl: str) -> Optional[str]:
    post_url = f"{BASE_URL}/jubo_main/{document_srl}"
    post_html = fetch_bytes(post_url).decode("utf-8", errors="replace")

    # Prefer attached bulletin images under /files/attach/images/264/ (jubo_main module_srl=264)
    imgs = re.findall(
        r'(https?://www\.diocesejeju\.or\.kr/files/attach/images/264/[^"\']+\.(?:png|jpe?g|webp))',
        post_html,
        flags=re.IGNORECASE,
    )
    if imgs:
        return imgs[0]

    # Fallback: relative path /files/attach/images/264/...
    rel_imgs = re.findall(
        r'(/files/attach/images/264/[^"\']+\.(?:png|jpe?g|webp))',
        post_html,
        flags=re.IGNORECASE,
    )
    if rel_imgs:
        return BASE_URL + rel_imgs[0]

    return None


def is_white_rgb(r: int, g: int, b: int, threshold: int = 245) -> bool:
    return r >= threshold and g >= threshold and b >= threshold


def detect_artwork_box(im: Image.Image) -> Tuple[int, int, int, int]:
    """Detect the exact central cover photo/artwork bounding box on page 1."""
    rgb = im.convert("RGB")
    w, h = rgb.size

    # Downscale to 400px wide for fast dense-block detection
    sw = 400
    sh = max(1, int(round(h * sw / w)))
    small = rgb.resize((sw, sh), Image.BILINEAR)
    px = small.load()

    x0_scan = int(sw * 0.05)
    x1_scan = int(sw * 0.95)
    scan_w = max(1, x1_scan - x0_scan)

    row_dense: List[float] = []
    for y in range(sh):
        non_white = 0
        for x in range(x0_scan, x1_scan):
            r, g, b = px[x, y]
            if not is_white_rgb(r, g, b, 244):
                non_white += 1
        row_dense.append(non_white / scan_w)

    # Search in the central artwork band [11% .. 76%] of page height
    y_min = int(sh * 0.11)
    y_max = int(sh * 0.76)

    best_span = (0, 0)
    cur_start: Optional[int] = None
    gap = 0
    for y in range(y_min, y_max):
        d = row_dense[y]
        if d > 0.55:
            if cur_start is None:
                cur_start = y
            gap = 0
        elif cur_start is not None:
            # A pure-white margin row (< 5% non-white) marks the true photo edge;
            # never bridge across white space into caption text below.
            if d < 0.05:
                end = y - gap
                if end - cur_start > best_span[1] - best_span[0]:
                    best_span = (cur_start, end)
                cur_start = None
                gap = 0
            else:
                gap += 1
                if gap > 3:
                    end = y - gap
                    if end - cur_start > best_span[1] - best_span[0]:
                        best_span = (cur_start, end)
                    cur_start = None
                    gap = 0
    if cur_start is not None:
        end = y_max - gap
        if end - cur_start > best_span[1] - best_span[0]:
            best_span = (cur_start, end)

    top_s, bot_s = best_span
    span_h = bot_s - top_s

    # Validate detected vertical span (panoramic artworks can be ~20% of A4 height)
    if span_h < int(sh * 0.18):
        fx0, fy0, fx1, fy1 = DEFAULT_ART_BOX_FRAC
        return (int(w * fx0), int(h * fy0), int(w * fx1), int(h * fy1))

    # Detect left & right edges inside [top_s, bot_s]
    col_dense: List[float] = []
    for x in range(sw):
        non_white = 0
        for y in range(top_s, bot_s):
            r, g, b = px[x, y]
            if not is_white_rgb(r, g, b, 244):
                non_white += 1
        col_dense.append(non_white / max(1, span_h))

    left_s = next((x for x in range(sw) if col_dense[x] > 0.45), int(sw * DEFAULT_ART_BOX_FRAC[0]))
    right_s = next(
        (x for x in range(sw - 1, -1, -1) if col_dense[x] > 0.45),
        int(sw * DEFAULT_ART_BOX_FRAC[2]),
    )

    if right_s - left_s < int(sw * 0.55):
        fx0, fy0, fx1, fy1 = DEFAULT_ART_BOX_FRAC
        return (int(w * fx0), int(h * fy0), int(w * fx1), int(h * fy1))

    sx = w / sw
    sy = h / sh
    left = max(0, int(round(left_s * sx)))
    top = max(0, int(round(top_s * sy)))
    right = min(w, int(round((right_s + 1) * sx)))
    bottom = min(h, int(round((bot_s + 1) * sy)))

    # Full-resolution inner-edge polish to remove any 1-6px white anti-aliased hairline border
    full_px = rgb.load()
    sample_cols = [left + int((right - left) * f) for f in (0.12, 0.25, 0.40, 0.55, 0.70, 0.85)]
    sample_rows = [top + int((bottom - top) * f) for f in (0.12, 0.25, 0.40, 0.55, 0.70, 0.85)]

    def row_is_white_border(y: int) -> bool:
        white_cnt = sum(1 for x in sample_cols if is_white_rgb(*full_px[x, y], 246))
        return white_cnt >= len(sample_cols) - 1

    def col_is_white_border(x: int) -> bool:
        white_cnt = sum(1 for y in sample_rows if is_white_rgb(*full_px[x, y], 246))
        return white_cnt >= len(sample_rows) - 1

    max_trim = 16
    for _ in range(max_trim):
        if top < bottom - 20 and row_is_white_border(top):
            top += 1
        else:
            break
    for _ in range(max_trim):
        if bottom > top + 20 and row_is_white_border(bottom - 1):
            bottom -= 1
        else:
            break
    for _ in range(max_trim):
        if left < right - 20 and col_is_white_border(left):
            left += 1
        else:
            break
    for _ in range(max_trim):
        if right > left + 20 and col_is_white_border(right - 1):
            right -= 1
        else:
            break

    # Trim 2px inward safety margin against subpixel JPEG halo
    inset = 2
    if right - left > 40 and bottom - top > 40:
        left += inset
        top += inset
        right -= inset
        bottom -= inset

    return (left, top, right, bottom)


def process_bulletin_image(raw_bytes: bytes, max_width: int = 1600) -> Tuple[bytes, int, int]:
    im = Image.open(io.BytesIO(raw_bytes))
    box = detect_artwork_box(im)
    cropped = im.convert("RGB").crop(box)

    if cropped.width > max_width:
        new_h = max(1, int(round(cropped.height * max_width / cropped.width)))
        cropped = cropped.resize((max_width, new_h), Image.LANCZOS)

    out_buf = io.BytesIO()
    cropped.save(out_buf, format="JPEG", quality=86, optimize=True, progressive=True)
    return out_buf.getvalue(), cropped.width, cropped.height


def main() -> int:
    parser = argparse.ArgumentParser(description="Sync Jeju Diocese weekly bulletin page-1 artwork")
    parser.add_argument(
        "--out",
        default=str(Path(__file__).resolve().parent.parent / "public" / "data" / "jeju_jubo"),
        help="Output directory for cropped JPEGs and manifest.json",
    )
    parser.add_argument("--pages", type=int, default=2, help="Number of board list pages to scan")
    parser.add_argument("--max-items", type=int, default=20, help="Max bulletins to inspect per run")
    parser.add_argument("--keep", type=int, default=60, help="Max total entries to retain in repo")
    parser.add_argument("--force", action="store_true", help="Re-download existing dates")
    args = parser.parse_args()

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = out_dir / "manifest.json"

    existing_entries: Dict[str, dict] = {}
    if manifest_path.exists():
        try:
            old_data = json.loads(manifest_path.read_text(encoding="utf-8"))
            existing_entries = old_data.get("entries", {}) or {}
        except Exception:  # noqa: BLE001
            existing_entries = {}

    bulletins = list_bulletins(args.pages)[: args.max_items]
    print(f"Found {len(bulletins)} dated bulletins across {args.pages} page(s).")

    added = 0
    for item in bulletins:
        iso_date = item["date"]
        jpg_path = out_dir / f"{iso_date}.jpg"
        if not args.force and iso_date in existing_entries and jpg_path.exists():
            continue

        print(f"  Syncing {iso_date} ({item['title']}) [srl={item['documentSrl']}]...")
        try:
            img_url = find_first_page_image_url(item["documentSrl"])
            if not img_url:
                print(f"    ! No page-1 image found for {iso_date}, skipping.")
                continue
            raw_img = fetch_bytes(img_url)
            jpg_bytes, width, height = process_bulletin_image(raw_img)
            jpg_path.write_bytes(jpg_bytes)
            existing_entries[iso_date] = {
                "date": iso_date,
                "title": item["title"],
                "documentSrl": item["documentSrl"],
                "postUrl": item["postUrl"],
                "imagePath": f"./data/jeju_jubo/{iso_date}.jpg",
                "width": width,
                "height": height,
                "syncedAt": datetime.now(timezone.utc).isoformat(),
            }
            added += 1
            print(f"    -> Saved {jpg_path.name} ({width}x{height}, {len(jpg_bytes) // 1024} KB)")
        except Exception as err:  # noqa: BLE001
            print(f"    ! Error syncing {iso_date}: {err}", file=sys.stderr)

    # Prune oldest entries beyond --keep to keep repository size bounded
    sorted_dates = sorted(existing_entries.keys(), reverse=True)
    keep_dates = set(sorted_dates[: args.keep])
    pruned_entries: Dict[str, dict] = {}
    for d in sorted(keep_dates, reverse=True):
        entry = existing_entries[d]
        if (out_dir / f"{d}.jpg").exists():
            pruned_entries[d] = entry
    for jpg_file in out_dir.glob("*.jpg"):
        if jpg_file.stem not in pruned_entries:
            jpg_file.unlink(missing_ok=True)

    manifest = {
        "source": f"{BASE_URL}/index.php?mid=jubo_main",
        "diocese": "천주교 제주교구",
        "publication": "가톨릭제주 교구주보 1면",
        "updatedAt": datetime.now(timezone.utc).isoformat(),
        "count": len(pruned_entries),
        "latestDate": sorted(pruned_entries.keys(), reverse=True)[0] if pruned_entries else None,
        "entries": pruned_entries,
    }
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Done. Added {added} new bulletin(s). Total stored: {len(pruned_entries)}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
