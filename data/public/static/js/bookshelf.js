(function () {
    "use strict";

    var accordions = document.querySelectorAll(".shelf-accordion[data-books-src]");
    if (!accordions.length) return;

    function isSafeUrl(url) {
        return /^https?:\/\//i.test(url) || (url.charAt(0) === "/" && url.charAt(1) !== "/");
    }

    function createBookCard(book) {
        var card = document.createElement("a");
        var href = book.l || "#";
        card.href = isSafeUrl(href) ? href : "#";
        card.className = "book";
        card.target = "_blank";
        card.rel = "noopener";

        if (book.i && isSafeUrl(book.i)) {
            card.style.backgroundImage =
                'url("' + book.i.replace(/["\\\r\n]/g, "\\$&") + '")';
        } else {
            var placeholder = document.createElement("div");
            placeholder.className = "book-placeholder";
            placeholder.textContent = book.t || "";
            card.appendChild(placeholder);
        }

        var shine = document.createElement("div");
        shine.className = "book-shine";
        card.appendChild(shine);

        if (book.r) {
            var rating = document.createElement("span");
            rating.className = "book-rating";
            rating.textContent = book.r;
            card.appendChild(rating);
        }

        var tooltip = document.createElement("div");
        tooltip.className = "book-tooltip";
        var titleEl = document.createElement("b");
        titleEl.textContent = book.t || "";
        var authorEl = document.createElement("span");
        authorEl.textContent = book.a || "";
        tooltip.appendChild(titleEl);
        tooltip.appendChild(authorEl);
        card.appendChild(tooltip);

        return card;
    }

    function renderBooks(board, books) {
        var frag = document.createDocumentFragment();
        for (var i = 0; i < books.length; i++) {
            frag.appendChild(createBookCard(books[i]));
        }
        board.textContent = "";
        board.appendChild(frag);
    }

    function loadAccordion(details) {
        if (details.dataset.loaded === "true" || details.dataset.loading === "true") {
            return;
        }
        var board = details.querySelector(".shelf-boards");
        if (!board) return;

        if (Array.isArray(window.__TO_READ_BOOKS__)) {
            renderBooks(board, window.__TO_READ_BOOKS__);
            details.dataset.loaded = "true";
            return;
        }

        details.dataset.loading = "true";
        var status = document.createElement("p");
        status.className = "shelf-loading";
        status.textContent = "Loading books...";
        board.textContent = "";
        board.appendChild(status);

        var script = document.createElement("script");
        script.src = details.dataset.booksSrc;
        script.onload = function () {
            delete details.dataset.loading;
            var books = window.__TO_READ_BOOKS__;
            if (!Array.isArray(books)) {
                status.textContent = "Failed to load books.";
                return;
            }
            renderBooks(board, books);
            details.dataset.loaded = "true";
        };
        script.onerror = function () {
            delete details.dataset.loading;
            status.textContent = "Failed to load books.";
        };
        document.head.appendChild(script);
    }

    for (var i = 0; i < accordions.length; i++) {
        (function (details) {
            details.addEventListener("toggle", function () {
                if (details.open) {
                    loadAccordion(details);
                }
            });
        })(accordions[i]);
    }
})();
