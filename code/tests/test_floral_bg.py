from __future__ import annotations

import pytest


class TestFloralBackground:
    @pytest.mark.parametrize(
        "path",
        ["/", "/about.html", "/essays/", "/notes/"],
    )
    def test_canvas_renders_without_demo_controls(self, page, path: str) -> None:
        errors: list[str] = []
        page.on("pageerror", lambda err: errors.append(str(err)))

        page.goto(path)
        canvas = page.locator("canvas.floral-bg-canvas")
        canvas.wait_for(state="attached")
        page.wait_for_function(
            "() => { const c = document.querySelector('canvas.floral-bg-canvas'); return c && c.width > 0 && c.height > 0; }",
            timeout=5000,
        )

        assert canvas.get_attribute("aria-hidden") == "true"
        assert page.locator("#preset, #shuffle, [data-k]").count() == 0
        assert errors == []

    def test_theme_toggle_updates_canvas_opacity_without_errors(self, page) -> None:
        errors: list[str] = []
        page.on("pageerror", lambda err: errors.append(str(err)))

        page.goto("/")
        page.wait_for_function(
            "() => { const c = document.querySelector('canvas.floral-bg-canvas'); return c && c.width > 0; }",
            timeout=5000,
        )

        initial_theme = page.evaluate(
            "() => document.documentElement.getAttribute('data-theme')"
        )
        initial_opacity = page.evaluate(
            "() => document.querySelector('canvas.floral-bg-canvas').style.opacity"
        )

        page.click("#theme-toggle")
        page.wait_for_function(
            "(prev) => document.documentElement.getAttribute('data-theme') !== prev",
            arg=initial_theme,
        )
        page.wait_for_function(
            "(prevOpacity) => document.querySelector('canvas.floral-bg-canvas').style.opacity !== prevOpacity",
            arg=initial_opacity,
            timeout=5000,
        )
        assert errors == []

    def test_canvas_does_not_cause_horizontal_overflow(self, page) -> None:
        page.goto("/")
        page.wait_for_function(
            "() => { const c = document.querySelector('canvas.floral-bg-canvas'); return c && c.width > 0; }",
            timeout=5000,
        )
        overflow = page.evaluate(
            "() => document.documentElement.scrollWidth > document.documentElement.clientWidth"
        )
        assert not overflow
