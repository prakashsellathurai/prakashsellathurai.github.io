"""Tests for the bookshelf page and lazy-loaded To Read accordion."""

from __future__ import annotations

import json
import sys

from playwright.sync_api import expect

sys.path.insert(0, "code/scripts")

from lib.pagebuilder import _build_to_read_books_js
from utils.books import _map_lt_to_shelves


class TestBooksMapping:
    """Unit tests for LibraryThing shelf mapping."""

    def test_map_lt_to_shelves_maps_to_read_collection(self) -> None:
        lt_books = {
            "1": {
                "book_id": "1",
                "title": "Planned Book",
                "author_fl": "Ada Lovelace",
                "collections": {"3": "To read"},
                "tags": [],
                "rating": "0",
                "cover": "",
            },
            "2": {
                "book_id": "2",
                "title": "Finished Book",
                "author_fl": "Grace Hopper",
                "collections": {"1096112": "read"},
                "tags": [],
                "rating": "5",
                "cover": "",
            },
        }

        shelves = _map_lt_to_shelves(lt_books, {})

        assert [b["title"] for b in shelves["to-read"]] == ["Planned Book"]
        assert [b["title"] for b in shelves["read"]] == ["Finished Book"]

    def test_build_to_read_books_js_serializes_expected_fields(self) -> None:
        books = [
            {
                "title": "Sample Book",
                "author": "Author Name",
                "link": "https://example.com/book",
                "imageUrl": "https://example.com/cover.jpg",
                "rating": "4",
            }
        ]

        js = _build_to_read_books_js(books, lambda b: b.get("imageUrl", ""))

        assert js.startswith("window.__TO_READ_BOOKS__ = ")
        payload = json.loads(js.split("=", 1)[1].rstrip(";\n"))
        assert payload == [
            {
                "t": "Sample Book",
                "a": "Author Name",
                "l": "https://example.com/book",
                "i": "https://example.com/cover.jpg",
                "r": "★★★★☆",
            }
        ]


class TestBookshelfPage:
    """End-to-end tests for /bookshelf.html."""

    def test_to_read_accordion_is_last_and_collapsed_by_default(self, page) -> None:
        page.goto("/bookshelf.html")

        last_child = page.locator(".bookcase > *").last
        expect(last_child).to_have_attribute("class", "shelf-section shelf-accordion")
        expect(last_child).not_to_have_attribute("open", "")
        expect(last_child.locator("summary")).to_contain_text("To Read")
        expect(last_child.locator(".book")).to_have_count(0)
        assert page.evaluate("window.__TO_READ_BOOKS__") is None

    def test_to_read_books_load_lazily_on_click(self, page) -> None:
        page.goto("/bookshelf.html")

        accordion = page.locator(".bookcase > details.shelf-accordion")
        summary = accordion.locator("summary")
        assert page.evaluate("window.__TO_READ_BOOKS__") is None
        assert page.locator('script[src="/static/to-read-books.js"]').count() == 0

        summary.click()

        expect(accordion).to_have_attribute("open", "")
        expect(accordion.locator(".book").first).to_be_visible()
        loaded_count = page.evaluate("window.__TO_READ_BOOKS__.length")
        assert loaded_count > 0
        expect(accordion.locator(".book")).to_have_count(loaded_count)
        assert page.locator('script[src="/static/to-read-books.js"]').count() == 1

        # Re-toggling must not reload or duplicate cards.
        summary.click()
        expect(accordion).not_to_have_attribute("open", "")
        summary.click()
        expect(accordion).to_have_attribute("open", "")
        expect(accordion.locator(".book")).to_have_count(loaded_count)
        assert page.locator('script[src="/static/to-read-books.js"]').count() == 1
