from __future__ import annotations

import pytest


class TestFloralBackground:
    @pytest.mark.parametrize(
        "path",
        ["/", "/about.html", "/essays/", "/notes/", "/quotes.html"],
    )
    def test_single_seamless_canvas_covers_aside_and_footer_on_desktop(
        self, page, path: str
    ) -> None:
        errors: list[str] = []
        page.on("pageerror", lambda err: errors.append(str(err)))

        page.goto(path)
        canvas = page.locator("body > canvas.floral-bg-canvas")
        canvas.wait_for(state="attached")
        page.wait_for_function(
            """() => {
                const c = document.querySelector('body > canvas.floral-bg-canvas');
                const aside = document.querySelector('aside');
                const footer = document.querySelector('footer');
                if (!c || c.width <= 0 || c.height <= 0 || !aside || !footer) return false;
                const cr = c.getBoundingClientRect();
                const ar = aside.getBoundingClientRect();
                const fr = footer.getBoundingClientRect();
                const top = Math.min(ar.top, fr.top);
                const bottom = Math.max(ar.bottom, fr.bottom);
                return cr.top <= top + 1 && cr.bottom >= bottom - 1 && cr.right >= fr.right - 1;
            }""",
            timeout=5000,
        )

        assert canvas.get_attribute("aria-hidden") == "true"
        assert page.locator("canvas.floral-bg-canvas").count() == 1
        assert page.locator("aside canvas.floral-bg-canvas").count() == 0
        assert page.locator("footer canvas.floral-bg-canvas").count() == 0
        assert page.locator("header canvas.floral-bg-canvas").count() == 0
        assert page.locator("main canvas.floral-bg-canvas").count() == 0
        assert page.locator("#preset, #shuffle, [data-k]").count() == 0

        bounds = page.evaluate(
            """() => {
                const cr = document.querySelector('body > canvas.floral-bg-canvas').getBoundingClientRect();
                const hr = document.querySelector('header').getBoundingClientRect();
                const ar = document.querySelector('aside').getBoundingClientRect();
                const fr = document.querySelector('footer').getBoundingClientRect();
                return {
                    cTop: cr.top,
                    cBottom: cr.bottom,
                    cLeft: cr.left,
                    cRight: cr.right,
                    hBottom: hr.bottom,
                    aTop: ar.top,
                    aLeft: ar.left,
                    fBottom: fr.bottom,
                    fRight: fr.right,
                };
            }"""
        )
        assert bounds["cTop"] >= bounds["hBottom"] - 1
        assert bounds["cTop"] <= bounds["aTop"] + 1
        assert bounds["cLeft"] <= bounds["aLeft"] + 1
        assert bounds["cBottom"] >= bounds["fBottom"] - 1
        assert bounds["cRight"] >= bounds["fRight"] - 1
        assert errors == []

    def test_mobile_drawer_renders_separate_aside_canvas(self, page) -> None:
        errors: list[str] = []
        page.on("pageerror", lambda err: errors.append(str(err)))

        page.set_viewport_size({"width": 390, "height": 844})
        page.goto("/")
        page.wait_for_function(
            """() => {
                const bc = document.querySelector('body > canvas.floral-bg-canvas');
                const ac = document.querySelector('aside > canvas.floral-bg-canvas');
                return bc && bc.width > 0 && ac && ac.width > 0;
            }""",
            timeout=5000,
        )
        assert page.locator("header canvas.floral-bg-canvas").count() == 0
        assert errors == []

    def test_aside_details_toggle_redraws_without_errors(self, page) -> None:
        errors: list[str] = []
        page.on("pageerror", lambda err: errors.append(str(err)))

        page.goto("/notes/")
        page.wait_for_function(
            "() => { const c = document.querySelector('body > canvas.floral-bg-canvas'); return c && c.width > 0; }",
            timeout=5000,
        )
        page.click("#site-sidebar details summary >> nth=0")
        page.wait_for_timeout(300)
        assert page.locator("body > canvas.floral-bg-canvas").count() == 1
        assert errors == []

    def test_theme_toggle_updates_canvas_opacity_without_errors(
        self, page
    ) -> None:
        errors: list[str] = []
        page.on("pageerror", lambda err: errors.append(str(err)))

        page.goto("/")
        page.wait_for_function(
            "() => { const c = document.querySelector('body > canvas.floral-bg-canvas'); return c && c.width > 0; }",
            timeout=5000,
        )

        initial_theme = page.evaluate(
            "() => document.documentElement.getAttribute('data-theme')"
        )
        initial_opacity = page.evaluate(
            "() => document.querySelector('body > canvas.floral-bg-canvas').style.opacity"
        )

        page.click("#theme-toggle")
        page.wait_for_function(
            "(prev) => document.documentElement.getAttribute('data-theme') !== prev",
            arg=initial_theme,
        )
        page.wait_for_function(
            "(prevOpacity) => document.querySelector('body > canvas.floral-bg-canvas').style.opacity !== prevOpacity",
            arg=initial_opacity,
            timeout=5000,
        )
        assert errors == []

    @pytest.mark.parametrize("path", ["/", "/quotes.html"])
    def test_canvas_does_not_cause_horizontal_overflow(
        self, page, path: str
    ) -> None:
        page.goto(path)
        page.wait_for_function(
            "() => { const c = document.querySelector('body > canvas.floral-bg-canvas'); return c && c.width > 0; }",
            timeout=5000,
        )
        overflow = page.evaluate(
            "() => document.documentElement.scrollWidth > document.documentElement.clientWidth"
        )
        assert not overflow
