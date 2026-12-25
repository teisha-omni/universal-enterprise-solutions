"""Read-only production smoke test. No form submissions or analytics consent."""
import os
import subprocess
import sys
import xml.etree.ElementTree as ET
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser

from playwright.sync_api import sync_playwright

SITE = "https://universalenterprisesolutions.com"
LANG = {"en": "/", "es": "/es/", "fr": "/fr/", "de": "/de/",
        "pt": "/pt/", "zh-Hans": "/zh/", "ja": "/ja/", "ar": "/ar/"}
PDF = "/capability-statement.pdf"


def read(path):
    return subprocess.check_output(["curl", "-fsS", "--max-time", "20",
                                    "--retry", "2", SITE + path])


def check(engine):
    errors = []
    report = [f"### UES {engine} mobile simulation", "", "| Path | First content (ms) | Problems |",
              "|---|---:|---|"]
    urls = {node.text for node in ET.fromstring(read("/sitemap.xml")).findall(".//{*}loc")}
    robots = RobotFileParser()
    robots.parse(read("/robots.txt").decode().splitlines())
    if not read(PDF).startswith(b"%PDF-"):
        errors.append("Invalid capability PDF")
    for path in [*LANG.values(), PDF, "/sitemap"]:
        if SITE + path not in urls or not robots.can_fetch("Googlebot", SITE + path):
            errors.append(f"Check sitemap or robots.txt for {path}")

    with sync_playwright() as pw:
        device = "Pixel 7" if engine == "chromium" else "iPhone 13"
        browser = getattr(pw, engine).launch(executable_path=os.getenv("CHECK_BROWSER"))
        context = browser.new_context(**pw.devices[device], service_workers="block")
        context.route("**/*", lambda r: r.continue_() if r.request.method == "GET"
                      and urlsplit(r.request.url).netloc == urlsplit(SITE).netloc else r.abort())
        for lang, path in [*LANG.items(), ("en", "/sitemap")]:
            page = context.new_page()
            issues = []
            fcp = "—"
            try:
                response = page.goto(SITE + path, timeout=25000)
                if response.status != 200 or page.url != SITE + path:
                    issues.append("unexpected response")
                page.wait_for_timeout(600)
                fcp = page.evaluate('Math.round(performance.getEntriesByName("first-contentful-paint")[0]?.startTime || 0)') or "—"
                if page.evaluate("document.documentElement.scrollWidth > innerWidth + 1"):
                    issues.append("horizontal overflow")
                if page.locator("html").get_attribute("lang") != lang or not page.title():
                    issues.append("language or title")
                if path != "/sitemap":
                    if not page.locator('link[rel=canonical][href="' + SITE + path + '"]').count():
                        issues.append("canonical")
                    if "noindex" in (response.headers.get("x-robots-tag", "") +
                            page.evaluate("document.querySelector('meta[name=robots]')?.content || ''")).lower():
                        issues.append("noindex")
                    for code, target in {**LANG, "x-default": "/"}.items():
                        if not page.locator(f'link[hreflang="{code}"][href="{SITE + target}"]').count():
                            issues.append("alternate " + code)
                    for kind in ("lead", "subscriber"):
                        if not page.locator(f'form[action="/api/capture"][data-kind="{kind}"]').count():
                            issues.append(kind + " form")
            except Exception as exc:
                print(str(exc).splitlines()[0])
                issues.append(type(exc).__name__)
            finally:
                page.close()
            if issues:
                errors.append(path + " " + ", ".join(issues))
            report.append(f"| {path} | {fcp} | {', '.join(issues) or 'OK'} |")
        browser.close()
    summary = "\n".join(report + ["", *errors])
    print(summary)
    if os.getenv("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as out:
            print(summary, file=out)
    return int(bool(errors))


if __name__ == "__main__":
    sys.exit(check(sys.argv[1]))
