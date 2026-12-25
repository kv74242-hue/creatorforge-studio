"""Stamp your live HTTPS domain into OG/Twitter preview tags, sitemap.xml, and privacy email.

Usage:
    py -3.12 prepare_domain.py https://yourdomain.com --email support@yourdomain.com
    py -3.12 prepare_domain.py https://yourdomain.com --email support@yourdomain.com --payment-url https://buy.stripe.com/...
"""
from __future__ import annotations

import argparse
import re
from pathlib import Path

BASE = Path(__file__).resolve().parent
STATIC = BASE / "static"


def main() -> None:
    parser = argparse.ArgumentParser(description="Configure CreatorForge Studio v2.0 for a live public domain.")
    parser.add_argument("domain", help="Public HTTPS origin, e.g. https://creatorforge.onrender.com")
    parser.add_argument("--email", default="", help="Public support email for privacy.html")
    parser.add_argument("--payment-url", default="", help="Stripe / Razorpay / Lemon Squeezy link for Cloud Team ($19/mo)")
    args = parser.parse_args()

    origin = args.domain.strip().rstrip("/")
    if not origin.startswith(("https://", "http://")):
        raise SystemExit("Error: domain must start with https:// (or http://)")

    # 1. Absolute OG & Twitter image URLs (required by X, Meta, LinkedIn, Substack scrapers)
    for html_name in ("landing.html", "index.html"):
        p = STATIC / html_name
        txt = p.read_text(encoding="utf-8")
        updated = re.sub(
            r'(property="og:image"\s+content=")(?:https?://[^"/]+)?(/og-preview\.jpg")',
            rf"\1{origin}\2",
            txt,
        )
        updated = re.sub(
            r'(name="twitter:image"\s+content=")(?:https?://[^"/]+)?(/og-preview\.jpg")',
            rf"\1{origin}\2",
            updated,
        )
        if updated != txt:
            p.write_text(updated, encoding="utf-8")
            print(f"Updated social preview URLs in {p.relative_to(BASE)}")

    # 2. Absolute sitemap.xml URLs
    sm = STATIC / "sitemap.xml"
    sm_txt = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        f"  <url><loc>{origin}/landing.html</loc><priority>1.0</priority></url>\n"
        f"  <url><loc>{origin}/</loc><priority>0.9</priority></url>\n"
        f"  <url><loc>{origin}/privacy.html</loc><priority>0.3</priority></url>\n"
        f"  <url><loc>{origin}/terms.html</loc><priority>0.3</priority></url>\n"
        "</urlset>\n"
    )
    sm.write_text(sm_txt, encoding="utf-8")
    print(f"Updated {sm.relative_to(BASE)}")

    # 3. Optional public support email in privacy.html
    if args.email.strip():
        email = args.email.strip()
        priv = STATIC / "privacy.html"
        ptxt = priv.read_text(encoding="utf-8")
        placeholder = "Replace this line with your public support email before scaling paid ads."
        replacement = f'For privacy or deletion requests, email <a href="mailto:{email}">{email}</a>.'
        if placeholder in ptxt:
            priv.write_text(ptxt.replace(placeholder, replacement), encoding="utf-8")
            print(f"Updated support email in {priv.relative_to(BASE)}")
        else:
            print(f"Note: placeholder not found in {priv.relative_to(BASE)}; skipped email replace.")

    # 4. Optional Stripe / Razorpay payment link on Cloud Team ($19/mo) button
    if args.payment_url.strip():
        pay = args.payment_url.strip()
        if not pay.startswith("https://"):
            raise SystemExit("Error: --payment-url must start with https://")
        land = STATIC / "landing.html"
        ltxt = land.read_text(encoding="utf-8")
        new_ltxt = re.sub(
            r'(<a class="btn" href=")[^"]*(">Get Started</a>)',
            rf'\1{pay}" target="_blank" rel="noopener\2',
            ltxt,
        )
        if new_ltxt != ltxt:
            land.write_text(new_ltxt, encoding="utf-8")
            print(f"Wired Cloud Team payment link in {land.relative_to(BASE)}")
        else:
            print(f"Note: Cloud Team button pattern not matched in {land.relative_to(BASE)}.")

    print("\nDone! Next: commit, push to GitHub, and deploy via Render Blueprint (render.yaml).")


if __name__ == "__main__":
    main()
