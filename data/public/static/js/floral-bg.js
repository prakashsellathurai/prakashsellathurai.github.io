// Procedural floral background inspired by Lingdong Huang's non-overlapping floral patterns.
// Palette ramp adapted from florilegium (MIT, Copyright (c) 2026 Kevin Raymond):
// https://github.com/kevinraymond/florilegium
(function () {
  "use strict";

  if (!window.d3 || !window.d3.Delaunay) return;
  var Delaunay = window.d3.Delaunay;

  var LIGHT_STOPS = [
    [0, 0.25, 0.105, 6],
    [0.18, 0.35, 0.15, 3],
    [0.38, 0.47, 0.175, 0],
    [0.58, 0.6, 0.145, -3],
    [0.8, 0.77, 0.08, -6],
    [1, 0.92, 0.03, -8],
  ];

  var DARK_STOPS = [
    [0, 0.26, 0.08, 6],
    [0.18, 0.34, 0.11, 3],
    [0.38, 0.43, 0.125, 0],
    [0.58, 0.52, 0.105, -3],
    [0.8, 0.62, 0.065, -6],
    [1, 0.72, 0.025, -8],
  ];

  var THEMES = {
    light: {
      ink: "#3366cc",
      accent: "#b5662e",
      vein: "#ffffff",
      veinAlpha: 0.75,
      opacity: 0.42,
      stops: LIGHT_STOPS,
    },
    dark: {
      ink: "#88a3e8",
      accent: "#ca982e",
      vein: "#101418",
      veinAlpha: 0.55,
      opacity: 0.28,
      stops: DARK_STOPS,
    },
  };

  var WHOLE_BOX_SELECTOR = [
    "img",
    "input",
    "select",
    "button",
    "table",
    "pre",
    "#home-welcome",
    ".home-box",
    ".project-card",
    "#toc",
    ".content-pager a",
    ".bookcase",
    ".about-thumb",
    "#site-logo",
    ".tags-cloud .tag",
    ".experiment-frame",
    ".mermaid",
  ].join(",");

  var AVOID_SELECTOR = [
    "h1",
    "h2",
    "h3",
    "h4",
    "p",
    "li",
    "blockquote",
    "label",
    "summary",
    "a.nav-tree-file",
    ".content-file-link",
    WHOLE_BOX_SELECTOR,
  ].join(",");

  function currentTheme() {
    var attr = document.documentElement.getAttribute("data-theme");
    return attr === "dark" ? "dark" : "light";
  }

  function makeTone(ink, stops) {
    var rgb = [1, 3, 5].map(function (i) {
      var c = parseInt(ink.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    var r = rgb[0];
    var g = rgb[1];
    var b = rgb[2];
    var l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    var m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    var q = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    var A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * q;
    var B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * q;
    var hue = (Math.atan2(B, A) * 180) / Math.PI;
    var k = Math.max(0.15, Math.min(1.3, Math.hypot(A, B) / 0.175));

    return function (t) {
      var idx = 1;
      for (var s = 0; s < stops.length; s++) {
        if (stops[s][0] >= t) {
          idx = Math.max(1, s);
          break;
        }
        idx = stops.length - 1;
      }
      var a = stops[idx - 1];
      var z = stops[idx];
      var u = Math.max(0, Math.min(1, (t - a[0]) / (z[0] - a[0])));
      var L = a[1] + (z[1] - a[1]) * u;
      var C = (a[2] + (z[2] - a[2]) * u) * k;
      var H = hue + a[3] + (z[3] - a[3]) * u;
      return "oklch(" + L + " " + C + " " + H + ")";
    };
  }

  function floralBackground(options) {
    var o = Object.assign(
      {
        seed: 7,
        spacing: 54,
        heavyShare: 0.14,
        flowerSize: 1,
        flowerShape: "mixed",
        vines: true,
        leaves: true,
        buds: true,
        tendrils: true,
        padding: 8,
      },
      options
    );

    var canvas = document.createElement("canvas");
    canvas.className = "floral-bg-canvas";
    canvas.setAttribute("aria-hidden", "true");
    document.body.prepend(canvas);
    var ctx = canvas.getContext("2d");
    if (!ctx) return;

    function draw() {
      var palette = THEMES[currentTheme()];
      var tone = makeTone(palette.ink, palette.stops);
      var accent = palette.accent;
      var veinColor = palette.vein;
      var veinAlpha = palette.veinAlpha;
      var spacing = o.spacing;
      var heavyShare = o.heavyShare;
      var flowerSize = o.flowerSize;
      var flowerShape = o.flowerShape;
      var padding = o.padding;

      canvas.style.width = "0";
      canvas.style.height = "0";

      var W = document.documentElement.clientWidth;
      var H = Math.min(
        8000,
        Math.max(window.innerHeight, document.documentElement.scrollHeight)
      );
      if (W <= 0 || H <= 0) return;

      var dpr = Math.min(2, window.devicePixelRatio || 1);

      // Build spatially indexed exclusion boxes for ragged text lines and cards.
      var BAND = 128;
      var bands = [];
      var addBox = function (r) {
        if (!r.width || !r.height) return;
        var x0 = r.left + window.scrollX - padding;
        var y0 = r.top + window.scrollY - padding;
        var x1 = r.right + window.scrollX + padding;
        var y1 = r.bottom + window.scrollY + padding;
        if (y1 < 0 || y0 > H) return;
        var box = [x0, y0, x1, y1];
        var b0 = Math.max(0, Math.floor(y0 / BAND));
        var b1 = Math.floor(Math.min(H, y1) / BAND);
        for (var bi = b0; bi <= b1; bi++) {
          if (!bands[bi]) bands[bi] = [];
          bands[bi].push(box);
        }
      };

      var avoided = document.querySelectorAll(AVOID_SELECTOR);
      for (var ei = 0; ei < avoided.length; ei++) {
        var el = avoided[ei];
        if (el.matches(WHOLE_BOX_SELECTOR)) {
          addBox(el.getBoundingClientRect());
          continue;
        }
        // Skip elements already inside a whole-box container.
        if (el.parentElement && el.parentElement.closest(WHOLE_BOX_SELECTOR)) {
          continue;
        }
        var walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        while (walk.nextNode()) {
          if (!walk.currentNode.textContent.trim()) continue;
          var range = document.createRange();
          range.selectNodeContents(walk.currentNode);
          var rects = range.getClientRects();
          for (var ri = 0; ri < rects.length; ri++) {
            addBox(rects[ri]);
          }
        }
      }

      var hits = function (pts) {
        var x0 = Infinity;
        var x1 = -Infinity;
        var y0 = Infinity;
        var y1 = -Infinity;
        for (var pi = 0; pi < pts.length; pi++) {
          var p = pts[pi];
          if (p[0] < x0) x0 = p[0];
          if (p[0] > x1) x1 = p[0];
          if (p[1] < y0) y0 = p[1];
          if (p[1] > y1) y1 = p[1];
        }
        var b0 = Math.max(0, Math.floor(y0 / BAND));
        var b1 = Math.floor(y1 / BAND);
        for (var bi = b0; bi <= b1; bi++) {
          var list = bands[bi];
          if (!list) continue;
          for (var li = 0; li < list.length; li++) {
            var b = list[li];
            if (x0 < b[2] && x1 > b[0] && y0 < b[3] && y1 > b[1]) return true;
          }
        }
        return false;
      };

      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.width = W + "px";
      canvas.style.height = H + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      canvas.style.opacity = String(palette.opacity);
      ctx.lineCap = "round";

      var seed = o.seed;
      var rand = function () {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      };

      // 1. Weighted best-candidate sampling using squared distances.
      var sites = [];
      var n = Math.round((W * H) / (spacing * spacing));
      var HEAVY_WEIGHT_SQ = 1.7 * 1.7;
      for (var i = 0; i < n; i++) {
        var heavy = rand() < heavyShare;
        var best = null;
        var bestD = -1;
        for (var k = 0; k < 15; k++) {
          var px = rand() * W;
          var py = rand() * H;
          var d = Infinity;
          for (var qi = 0; qi < sites.length; qi++) {
            var q = sites[qi];
            var dx = px - q[0];
            var dy = py - q[1];
            var distSq = (dx * dx + dy * dy) / (q.heavy ? HEAVY_WEIGHT_SQ : 1);
            if (distSq < d) d = distSq;
          }
          if (d > bestD) {
            bestD = d;
            best = [px, py];
          }
        }
        best.heavy = heavy;
        sites.push(best);
      }

      if (sites.length < 3) return;

      // 2. Voronoi cells stored as shared corner indices.
      var vor = Delaunay.from(sites).voronoi([0, 0, W, H]);
      var corners = [];
      var ids = new Map();
      var adj = [];
      var cornerId = function (p) {
        var key = Math.round(p[0]) + "," + Math.round(p[1]);
        if (!ids.has(key)) {
          ids.set(key, corners.length);
          corners.push([p[0], p[1]]);
          adj.push(new Set());
        }
        return ids.get(key);
      };

      var cells = sites.map(function (_, idx) {
        var raw = vor.cellPolygon(idx);
        if (!raw) return [];
        var poly = raw.slice(0, -1).map(cornerId);
        return poly.filter(function (v, j) {
          return v !== poly[(j + 1) % poly.length];
        });
      });

      cells.forEach(function (c) {
        c.forEach(function (a, j) {
          var b = c[(j + 1) % c.length];
          adj[a].add(b);
          adj[b].add(a);
        });
      });

      // 3. Lloyd-style relaxation of interior corners.
      var fixed = corners.map(function (p) {
        return p[0] < 1 || p[1] < 1 || p[0] > W - 1 || p[1] > H - 1;
      });
      for (var it = 0; it < 3; it++) {
        var v2 = Delaunay.from(corners).voronoi([0, 0, W, H]);
        corners.forEach(function (p, idx) {
          var poly = v2.cellPolygon(idx);
          if (fixed[idx] || !poly) return;
          var pts = poly.slice(0, -1);
          var cx = 0;
          var cy = 0;
          for (var j = 0; j < pts.length; j++) {
            cx += pts[j][0];
            cy += pts[j][1];
          }
          cx /= pts.length;
          cy /= pts.length;
          p[0] += (cx - p[0]) * 0.35;
          p[1] += (cy - p[1]) * 0.35;
        });
      }

      // 4. Vines: walk cell edges, taking the gentlest turn.
      var seen = new Set();
      var used = new Set();
      var vines = [];
      var edge = function (a, b) {
        return a < b ? a + "-" + b : b + "-" + a;
      };
      var angle = function (a, b) {
        return Math.atan2(corners[b][1] - corners[a][1], corners[b][0] - corners[a][0]);
      };

      corners.forEach(function (p, idx) {
        if (hits([p])) seen.add(idx);
      });
      adj.forEach(function (set) {
        set.forEach(function (v) {
          if (hits([corners[v]])) set.delete(v);
        });
      });

      corners.forEach(function (_, start) {
        if (seen.has(start)) return;
        var branch;
        adj[start].forEach(function (v) {
          if (branch === undefined && seen.has(v) && !hits([corners[v], corners[start]])) {
            branch = v;
          }
        });
        var path = branch === undefined ? [start] : [branch, start];
        if (branch !== undefined) used.add(edge(branch, start));
        seen.add(start);
        for (;;) {
          var cur = path[path.length - 1];
          var prev = path[path.length - 2];
          var next = undefined;
          var turn = 1.4;
          adj[cur].forEach(function (v) {
            if (seen.has(v) || hits([corners[cur], corners[v]])) return;
            var d = prev === undefined ? 0 : angle(cur, v) - angle(prev, cur);
            var t = Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
            if (t < turn) {
              turn = t;
              next = v;
            }
          });
          if (next === undefined) break;
          used.add(edge(cur, next));
          seen.add(next);
          path.push(next);
        }
        if (path.length > 1) vines.push(path);
      });

      // Draw vines as Catmull-Rom splines.
      ctx.strokeStyle = tone(0.18);
      ctx.lineWidth = 1.6;
      if (o.vines) {
        vines.forEach(function (path) {
          var P = path.map(function (idx) {
            return corners[idx];
          });
          ctx.beginPath();
          ctx.moveTo(P[0][0], P[0][1]);
          for (var j = 0; j < P.length - 1; j++) {
            var a = P[j - 1] || P[j];
            var b = P[j];
            var c = P[j + 1];
            var d = P[j + 2] || c;
            ctx.bezierCurveTo(
              b[0] + (c[0] - a[0]) / 6,
              b[1] + (c[1] - a[1]) / 6,
              c[0] - (d[0] - b[0]) / 6,
              c[1] - (d[1] - b[1]) / 6,
              c[0],
              c[1]
            );
          }
          ctx.stroke();
        });
      }

      // 5. Painted ornaments, one per cell.
      var toward = function (a, b, t) {
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      };
      var dot = function (x, y, r, fill) {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      };
      var line = function (pts, stroke, width) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(pts[0], pts[1]);
        ctx.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]);
        ctx.stroke();
      };

      var blade = function (from, th, len, half, t, kind) {
        ctx.save();
        ctx.translate(from[0], from[1]);
        ctx.rotate(th);
        var path = new Path2D();
        path.moveTo(0, 0);
        var side = function (s) {
          if (kind === "broad") {
            return [
              [len * 0.3, s * half * 0.5],
              [len * 1.05, s * half * 1.5],
              [len * 0.92, 0],
            ];
          }
          return [
            [len * 0.25, s * half],
            [len * 0.65, s * half],
            [len, 0],
          ];
        };
        if (kind === "lobed") {
          [1, -1].forEach(function (s) {
            var u = s > 0 ? [0.15, 0.4, 0.65] : [0.65, 0.4, 0.15];
            u.forEach(function (x) {
              var next = x + s * 0.25;
              var w = half * (1.1 - Math.abs(next - 0.45));
              path.quadraticCurveTo(
                (len * (x + next)) / 2,
                s * w * 1.5,
                len * (s > 0 ? Math.min(next, 1) : Math.max(next, 0)),
                s > 0 && next > 0.85 ? 0 : s * w * 0.45
              );
            });
            if (s > 0) path.lineTo(len, 0);
          });
        } else {
          var s1 = side(1);
          var s2 = side(-1);
          path.bezierCurveTo(
            s1[0][0],
            s1[0][1],
            s1[1][0],
            s1[1][1],
            s1[2][0],
            s1[2][1]
          );
          path.bezierCurveTo(
            s2[1][0],
            s2[1][1],
            s2[0][0],
            s2[0][1],
            0,
            0
          );
        }
        ctx.fillStyle = tone(t);
        ctx.fill(path);
        ctx.save();
        ctx.clip(path);
        ctx.globalCompositeOperation = "multiply";
        ctx.globalAlpha = 0.28;
        for (var bk = 0; bk < 3; bk++) {
          dot(
            len * (0.2 + rand() * 0.7),
            (rand() - 0.5) * half,
            half * (0.3 + rand() * 0.4),
            tone(t - 0.15)
          );
        }
        ctx.restore();
        ctx.globalAlpha = 0.6;
        ctx.strokeStyle = tone(t - 0.25);
        ctx.lineWidth = 0.8;
        ctx.stroke(path);
        ctx.globalAlpha = veinAlpha;
        line([len * 0.1, 0, len * 0.5, half * 0.12, len * 0.82, 0], veinColor, 1.2);
        [1, -1].forEach(function (s) {
          [0.25, 0.48].forEach(function (x) {
            line(
              [
                len * x,
                0,
                len * (x + 0.12),
                s * half * 0.15,
                len * (x + 0.22),
                s * half * 0.45,
              ],
              veinColor,
              0.7
            );
          });
        });
        ctx.restore();
      };

      var tendril = function (x, y, r, th) {
        ctx.strokeStyle = accent;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        for (var tk = 0; tk <= 30; tk++) {
          var a = th + tk * 0.33;
          var q = r * (1 - tk / 34);
          ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
        }
        ctx.stroke();
      };

      var ray = function (c, poly, th) {
        var dx = Math.cos(th);
        var dy = Math.sin(th);
        var best = spacing;
        poly.forEach(function (a, j) {
          var b = poly[(j + 1) % poly.length];
          var ex = b[0] - a[0];
          var ey = b[1] - a[1];
          var den = dx * ey - dy * ex;
          if (!den) return;
          var t = ((a[0] - c[0]) * ey - (a[1] - c[1]) * ex) / den;
          var u = ((a[0] - c[0]) * dy - (a[1] - c[1]) * dx) / den;
          if (t > 0 && u >= 0 && u <= 1 && t < best) best = t;
        });
        return best;
      };

      cells.forEach(function (cell, idx) {
        if (cell.length < 3) return;
        var poly = cell.map(function (v) {
          return corners[v];
        });
        if (hits(poly)) return;
        var cx = 0;
        var cy = 0;
        for (var j = 0; j < poly.length; j++) {
          cx += poly[j][0];
          cy += poly[j][1];
        }
        var center = [cx / poly.length, cy / poly.length];
        var base;
        var tip;
        var far = 0;
        cell.forEach(function (a, j2) {
          var b = cell[(j2 + 1) % cell.length];
          if (!used.has(edge(a, b))) return;
          var mid = toward(corners[a], corners[b], 0.5);
          poly.forEach(function (p) {
            var d = Math.hypot(p[0] - mid[0], p[1] - mid[1]);
            if (d > far) {
              far = d;
              base = mid;
              tip = p;
            }
          });
        });

        if (sites[idx].heavy) {
          if (base && o.vines) {
            var ctrl = toward(base, center, 0.5);
            line([base[0], base[1], ctrl[0], ctrl[1], center[0], center[1]], tone(0.18), 1.6);
          }
          var star =
            flowerShape === "star" || (flowerShape === "mixed" && rand() < 0.35);
          var petals = star ? 6 : 5 + Math.floor(rand() * 2);
          var turn = rand() * Math.PI * 2;
          for (var layer = 0; layer < 2; layer++) {
            for (var pk = 0; pk < petals; pk++) {
              var th = turn + ((pk + layer / 2) / petals) * Math.PI * 2;
              var len = ray(center, poly, th) * (layer ? 0.55 : 0.92) * flowerSize;
              var half = len * (star ? 0.28 : Math.min(0.55, 2.6 / petals));
              blade(center, th, len, half, layer ? 0.4 : 0.62, star ? "point" : "broad");
            }
          }
          dot(center[0], center[1], 4.5, tone(0.12));
          for (var sk = 0; sk < 7; sk++) {
            dot(
              center[0] + Math.cos(sk * 0.9) * 7,
              center[1] + Math.sin(sk * 0.9) * 7,
              1.2,
              accent
            );
          }
        } else if (o.leaves && base && rand() < 0.85) {
          var lth = Math.atan2(tip[1] - base[1], tip[0] - base[0]);
          var llen = far * 0.88;
          var lobed = rand() < 0.5;
          blade(
            base,
            lth,
            llen,
            llen * (lobed ? 0.3 : 0.42),
            0.35 + rand() * 0.3,
            lobed ? "lobed" : "point"
          );
          if (o.tendrils && rand() < 0.2) {
            var tp = toward(base, tip, 0.3);
            tendril(tp[0], tp[1], 9, lth + 1.5);
          }
        } else if (o.buds) {
          for (var f = 0; f < 3; f++) {
            var bp = toward(center, poly[Math.floor(rand() * poly.length)], 0.45);
            for (var fk = 0; fk < 5; fk++) {
              dot(
                bp[0] + Math.cos(fk * 1.2566) * 3.4,
                bp[1] + Math.sin(fk * 1.2566) * 3.4,
                2.7,
                tone(0.6)
              );
            }
            dot(bp[0], bp[1], 1.6, accent);
          }
        }
      });
    }

    var timer;
    var lastSize = "";
    var later = function () {
      clearTimeout(timer);
      timer = setTimeout(draw, 150);
    };

    var scheduleInitial = function () {
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(draw, { timeout: 1200 });
      } else {
        setTimeout(draw, 50);
      }
    };

    scheduleInitial();

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(later);
    }

    if (typeof ResizeObserver === "function") {
      new ResizeObserver(function () {
        var next = document.body.offsetWidth + "x" + document.body.offsetHeight;
        if (lastSize && next !== lastSize) later();
        lastSize = next;
      }).observe(document.body);
    }

    if (typeof MutationObserver === "function") {
      new MutationObserver(function () {
        draw();
      }).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme"],
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      floralBackground();
    });
  } else {
    floralBackground();
  }
})();
