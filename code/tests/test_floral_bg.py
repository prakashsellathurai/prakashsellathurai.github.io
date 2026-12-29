from __future__ import annotations

import pytest


class TestFloralBackground:
    @pytest.mark.parametrize(
        "path",
        ["/", "/about.html", "/essays/", "/notes/"],
    )
    def test_canvas_renders_in_header_aside_and_footer(
        self, page, path: str
    ) -> None:
        errors: list[str] = []
        page.on("pageerror", lambda err: errors.append(str(err)))

        page.goto(path)
        for region in ("header", "aside", "footer"):
            selector = f"{region} > canvas.floral-bg-canvas"
            canvas = page.locator(selector)
            canvas.wait_for(state="attached")
            page.wait_for_function(
                "(sel) => { const c = document.querySelector(sel); return c && c.width > 0 && c.height > 0; }",
                arg=selector,
                timeout=5000,
            )
            assert canvas.get_attribute("aria-hidden") == "true"

        assert page.locator("canvas.floral-bg-canvas").count() == 3
        assert page.locator("main canvas.floral-bg-canvas").count() == 0
        assert page.locator("body > canvas.floral-bg-canvas").count() == 0
        assert page.locator("#preset, #shuffle, [data-k]").count() == 0
        assert errors == []

    @pytest.mark.parametrize(
        "path",
        ["/", "/notes/", "/quotes.html"],
    )
    def test_aside_canvas_covers_full_aside_area(self, page, path: str) -> None:
        page.goto(path)
        page.wait_for_function(
            """() => {
                const aside = document.querySelector('aside');
                const canvas = aside && aside.querySelector('canvas.floral-bg-canvas');
                if (!canvas || canvas.width <= 0 || canvas.height <= 0) return false;
                const asideH = Math.max(aside.clientHeight, aside.scrollHeight);
                return (
                    parseFloat(canvas.style.width) >= aside.clientWidth &&
                    parseFloat(canvas.style.height) >= asideH
                );
            }""",
            timeout=5000,
        )
        metrics = page.evaluate(
            """() => {
                const aside = document.querySelector('aside');
                const canvas = aside.querySelector('canvas.floral-bg-canvas');
                const style = getComputedStyle(aside);
                return {
                    position: style.position,
                    isolation: style.isolation,
                    asideW: aside.clientWidth,
                    asideH: Math.max(aside.clientHeight, aside.scrollHeight),
                    canvasW: parseFloat(canvas.style.width),
                    canvasH: parseFloat(canvas.style.height),
                };
            }"""
        )
        assert metrics["position"] != "static"
        assert metrics["isolation"] == "isolate"
        assert metrics["canvasW"] >= metrics["asideW"]
        assert metrics["canvasH"] >= metrics["asideH"]

    def test_aside_canvas_updates_on_details_toggle_without_errors(
        self, page
    ) -> None:
        errors: list[str] = []
        page.on("pageerror", lambda err: errors.append(str(err)))

        page.goto("/notes/")
        page.wait_for_function(
            "() => { const c = document.querySelector('aside > canvas.floral-bg-canvas'); return c && c.width > 0; }",
            timeout=5000,
        )
        page.click("#site-sidebar details summary >> nth=0")
        page.wait_for_timeout(300)
        covered = page.evaluate(
            """() => {
                const aside = document.querySelector('aside');
                const canvas = aside.querySelector('canvas.floral-bg-canvas');
                const asideH = Math.max(aside.clientHeight, aside.scrollHeight);
                return (
                    parseFloat(canvas.style.width) >= aside.clientWidth &&
                    parseFloat(canvas.style.height) >= asideH
                );
            }"""
        )
        assert covered
        assert errors == []

    def test_theme_toggle_updates_all_canvas_opacities_without_errors(
        self, page
    ) -> None:
        errors: list[str] = []
        page.on("pageerror", lambda err: errors.append(str(err)))

        page.goto("/")
        page.wait_for_function(
            "() => { const cs = document.querySelectorAll('canvas.floral-bg-canvas'); return cs.length === 3 && Array.from(cs).every(c => c.width > 0); }",
            timeout=5000,
        )

        initial_theme = page.evaluate(
            "() => document.documentElement.getAttribute('data-theme')"
        )
        initial_opacities = page.evaluate(
            "() => Array.from(document.querySelectorAll('canvas.floral-bg-canvas')).map(c => c.style.opacity)"
        )

        page.click("#theme-toggle")
        page.wait_for_function(
            "(prev) => document.documentElement.getAttribute('data-theme') !== prev",
            arg=initial_theme,
        )
        page.wait_for_function(
            "(prevOpacities) => { const cs = Array.from(document.querySelectorAll('canvas.floral-bg-canvas')); return cs.length === prevOpacities.length && cs.every((c, i) => c.style.opacity !== prevOpacities[i]); }",
            arg=initial_opacities,
            timeout=5000,
        )
        assert errors == []

    def test_canvas_does_not_cause_horizontal_overflow(self, page) -> None:
        page.goto("/")
        page.wait_for_function(
            "() => { const cs = document.querySelectorAll('canvas.floral-bg-canvas'); return cs.length === 3 && Array.from(cs).every(c => c.width > 0); }",
            timeout=5000,
        )
        overflow = page.evaluate(
            "() => document.documentElement.scrollWidth > document.documentElement.clientWidth"
        )
        assert not overflow
