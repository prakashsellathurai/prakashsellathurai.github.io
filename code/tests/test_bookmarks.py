"""Tests for the bookmarks page and links parser."""

from __future__ import annotations

import json
import sys

import pytest
from playwright.sync_api import expect

sys.path.insert(0, "code/scripts")

from lib.dataloader import parse_links_file


class TestParseLinksFile:
    """Unit tests for parse_links_file."""

    def test_parse_links_file_groups_sections_and_splits_camel_case(self) -> None:
        raw = (
            "#Naming Things\r\n"
            "https://namingschemes.com/Main_Page\r\n"
            "\r\n"
            "# Information sources\r\n"
            "https://news.ycombinator.com/\r\n"
            "https://ourworldindata.org/\r\n"
            "\r\n"
            "#DistributedSystems\r\n"
            "https://cacm.acm.org/research/the-tail-at-scale/\r\n"
        )

        groups = parse_links_file(raw)

        assert groups == [
            {
                "heading": "Naming Things",
                "links": ["https://namingschemes.com/Main_Page"],
            },
            {
                "heading": "Information sources",
                "links": [
                    "https://news.ycombinator.com/",
                    "https://ourworldindata.org/",
                ],
            },
            {
                "heading": "Distributed Systems",
                "links": ["https://cacm.acm.org/research/the-tail-at-scale/"],
            },
        ]

    def test_parse_links_file_drops_empty_sections(self) -> None:
        raw = "#Empty\n\n#Filled\nhttps://example.com/\n"

        groups = parse_links_file(raw)

        assert groups == [{"heading": "Filled", "links": ["https://example.com/"]}]

    def test_parse_links_file_ignores_non_http_lines(self) -> None:
        raw = "#Mixed\njavascript:alert(1)\nnot-a-url\nhttp://example.com/\n"

        groups = parse_links_file(raw)

        assert groups == [{"heading": "Mixed", "links": ["http://example.com/"]}]

    def test_parse_links_file_groups_unheaded_links_under_default_heading(self) -> None:
        raw = "https://example.com/one\n"

        groups = parse_links_file(raw)

        assert groups == [{"heading": "Links", "links": ["https://example.com/one"]}]


class TestBookmarksPage:
    """End-to-end tests for /bookmarks.html."""

    def test_bookmarks_page_renders_heading_and_sections(self, page) -> None:
        page.goto("/bookmarks.html")

        expect(page.locator("#firstHeading")).to_have_text("Bookmarks")
        headings = page.locator(".article-content h2").all_text_contents()
        assert "Naming Things" in headings
        assert "Information sources" in headings
        assert "Data" in headings
        assert "Investing" in headings
        assert "Distributed Systems" in headings
        assert "Essential Knowledge" in headings

    @pytest.mark.parametrize(
        "url",
        [
            "https://namingschemes.com/Main_Page",
            "https://news.ycombinator.com/",
            "https://ourworldindata.org/",
            "https://lwn.net/s",
            "https://fred.stlouisfed.org/",
            "https://www.bogleheads.org/wiki/Asset_allocation#Stocks_and_bonds",
            "https://cacm.acm.org/research/the-tail-at-scale/",
            "https://mitpress.mit.edu/series/mit-press-essential-knowledge-series/?page_number=1",
            "https://academic.oup.com/very-short-introductions",
        ],
    )
    def test_bookmarks_page_contains_link(self, page, url: str) -> None:
        page.goto("/bookmarks.html")

        link = page.locator(f'.article-content a[href="{url}"]')
        expect(link).to_be_visible()
        expect(link).to_have_attribute("target", "_blank")
        expect(link).to_have_attribute("rel", "noopener")

    def test_bookmarks_page_linked_from_nav_and_sitelinks(self, page) -> None:
        page.goto("/")
        nav_link = page.locator('#site-navigation a[href="/bookmarks.html"]')
        expect(nav_link).to_be_visible()

        page.goto("/sitelinks.html")
        sitelink = page.locator('.article-content a[href="/bookmarks.html"]')
        expect(sitelink).to_be_visible()

    def test_bookmarks_page_in_sitemap(self, out_dir) -> None:
        sitemap = (out_dir / "sitemap.xml").read_text()
        assert "/bookmarks.html</loc>" in sitemap

    def test_bookmarks_page_has_collection_and_breadcrumb_schema(self, page) -> None:
        page.goto("/bookmarks.html")

        raw = page.locator('script[type="application/ld+json"]').text_content()
        assert raw
        data = json.loads(raw)
        types = {item.get("@type") for item in data.get("@graph", [data])}
        assert "CollectionPage" in types
        assert "BreadcrumbList" in types
