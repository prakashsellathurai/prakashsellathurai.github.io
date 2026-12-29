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

  var WOOD_LIGHT_STOPS = [
    [0, 0.24, 0.14, 8],
    [0.25, 0.34, 0.17, 4],
    [0.5, 0.45, 0.18, 0],
    [0.75, 0.56, 0.15, -3],
    [1, 0.68, 0.1, -6],
  ];

  var WOOD_DARK_STOPS = [
    [0, 0.32, 0.12, 6],
    [0.25, 0.42, 0.15, 3],
    [0.5, 0.52, 0.16, 0],
    [0.75, 0.62, 0.13, -3],
    [1, 0.71, 0.08, -5],
  ];

  var THEMES = {
    light: {
      leafInk: "#2f6b3f",
      woodInk: "#6b3f1e",
      vein: "#f7faf4",
      veinAlpha: 0.72,
      opacity: 0.42,
      leafStops: LIGHT_STOPS,
      woodStops: WOOD_LIGHT_STOPS,
      flower: {
        throat: "#e09a1e",
        midYellow: "#f6d04d",
        cream: "#fff6e0",
        tip: "#fffdf8",
        edge: "#a89373",
        center: "#c27616",
      },
    },
    dark: {
      leafInk: "#6ca372",
      woodInk: "#b07d4b",
      vein: "#101418",
      veinAlpha: 0.55,
      opacity: 0.28,
      leafStops: DARK_STOPS,
      woodStops: WOOD_DARK_STOPS,
      flower: {
        throat: "#c98b24",
        midYellow: "#e0be5a",
        cream: "#e3decb",
        tip: "#d7d3c4",
        edge: "#8c8472",
        center: "#a66c18",
      },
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

  var MAX_CANVAS_DIM = 16000;
  var MAX_CANVAS_AREA = 16000000;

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

  function drawFloralCanvas(canvas, host, regions, options) {
    var ctx = canvas.getContext("2d");
    if (!ctx) return;

    var o = Object.assign(
      {
        seed: 7,
        spacing: 37,
        heavyShare: 0.21,
        leafScale: 1.07,
        sticks: true,
        leaves: true,
        frangipani: true,
        sprouts: true,
        twigs: true,
        padding: 4,
        fillGaps: true,
        trunkScale: 1.25,
      },
      options
    );

    var palette = THEMES[currentTheme()];
    var tone = makeTone(palette.leafInk, palette.leafStops);
    var wood = makeTone(palette.woodInk, palette.woodStops);
    var flower = palette.flower;
    var veinColor = palette.vein;
    var veinAlpha = palette.veinAlpha;
    var spacing = o.spacing;
    var heavyShare = o.heavyShare;
    var leafScale = o.leafScale;
    var padding = o.padding;

    canvas.style.width = "0";
    canvas.style.height = "0";

    var hRect = host.getBoundingClientRect();
    var hostOriginX = hRect.left + host.clientLeft - host.scrollLeft;
    var hostOriginY = hRect.top + host.clientTop - host.scrollTop;

    var rawRects = [];
    var minX = Infinity;
    var minY = Infinity;
    var maxX = -Infinity;
    var maxY = -Infinity;
    var asideRect = null;
    var footerRect = null;

    for (var ri = 0; ri < regions.length; ri++) {
      var reg = regions[ri];
      var r = reg.getBoundingClientRect();
      var x0 = r.left - hostOriginX;
      var y0 = r.top - hostOriginY;
      var x1 = x0 + r.width;
      var y1 = y0 + r.height;
      if (host === reg) {
        x0 = 0;
        y0 = 0;
        x1 = reg.clientWidth;
        y1 = Math.max(reg.clientHeight, reg.scrollHeight);
      }
      if (x1 <= x0 || y1 <= y0) continue;
      var entry = {
        tag: reg.tagName,
        x0: x0,
        y0: y0,
        x1: x1,
        y1: y1,
      };
      rawRects.push(entry);
      if (reg.tagName === "ASIDE") asideRect = entry;
      if (reg.tagName === "FOOTER") footerRect = entry;
      if (x0 < minX) minX = x0;
      if (y0 < minY) minY = y0;
      if (x1 > maxX) maxX = x1;
      if (y1 > maxY) maxY = y1;
    }

    if (!rawRects.length) return;

    var W = maxX - minX;
    var H = maxY - minY;
    if (W <= 0 || H <= 0) return;

    var clipRects = [];
    var totalArea = 0;
    for (var ci0 = 0; ci0 < rawRects.length; ci0++) {
      var rr = rawRects[ci0];
      var cr = {
        tag: rr.tag,
        x0: rr.x0 - minX,
        y0: rr.y0 - minY,
        x1: rr.x1 - minX,
        y1: rr.y1 - minY,
      };
      // Overlap slightly at the shared aside/footer boundary to prevent hairline seams.
      if (asideRect && footerRect && cr.tag === "ASIDE") {
        cr.y1 = Math.max(cr.y1, footerRect.y0 - minY + 1);
      }
      cr.w = cr.x1 - cr.x0;
      cr.h = cr.y1 - cr.y0;
      cr.area = cr.w * cr.h;
      totalArea += cr.area;
      clipRects.push(cr);
    }

    var localAsideRight = asideRect ? asideRect.x1 - minX : 0;
    var localFooterTop = footerRect ? footerRect.y0 - minY : H;
    var hasJoint = !!(asideRect && footerRect);

    var inRegion = function (x, y) {
      for (var i = 0; i < clipRects.length; i++) {
        var c = clipRects[i];
        if (x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1) return true;
      }
      return false;
    };

    var originX = hostOriginX + minX;
    var originY = hostOriginY + minY;

    var dpr = Math.min(
      2,
      window.devicePixelRatio || 1,
      MAX_CANVAS_DIM / W,
      MAX_CANVAS_DIM / H,
      Math.sqrt(MAX_CANVAS_AREA / (W * H))
    );

    // Build spatially indexed exclusion boxes for ragged text lines and cards.
    var BAND = 128;
    var bands = [];
    var addBox = function (boxRect) {
      if (!boxRect.width || !boxRect.height) return;
      var x0 = boxRect.left - originX - padding;
      var y0 = boxRect.top - originY - padding;
      var x1 = boxRect.right - originX + padding;
      var y1 = boxRect.bottom - originY + padding;
      if (x1 < 0 || x0 > W || y1 < 0 || y0 > H) return;
      var box = [x0, y0, x1, y1];
      var b0 = Math.max(0, Math.floor(y0 / BAND));
      var b1 = Math.floor(Math.min(H, y1) / BAND);
      for (var bi = b0; bi <= b1; bi++) {
        if (!bands[bi]) bands[bi] = [];
        bands[bi].push(box);
      }
    };

    for (var rg = 0; rg < regions.length; rg++) {
      var avoided = regions[rg].querySelectorAll(AVOID_SELECTOR);
      for (var ei = 0; ei < avoided.length; ei++) {
        var el = avoided[ei];
        if (el.matches(WHOLE_BOX_SELECTOR)) {
          addBox(el.getBoundingClientRect());
          continue;
        }
        if (el.parentElement && el.parentElement.closest(WHOLE_BOX_SELECTOR)) {
          continue;
        }
        var walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        while (walk.nextNode()) {
          if (!walk.currentNode.textContent.trim()) continue;
          var range = document.createRange();
          range.selectNodeContents(walk.currentNode);
          var rects = range.getClientRects();
          for (var rki = 0; rki < rects.length; rki++) {
            addBox(rects[rki]);
          }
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
    canvas.style.left = minX + "px";
    canvas.style.top = minY + "px";
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    canvas.style.opacity = String(palette.opacity);
    ctx.lineCap = "round";

    // Clip all drawing to the exact union of target regions (no seam at aside/footer).
    ctx.save();
    ctx.beginPath();
    for (var cp = 0; cp < clipRects.length; cp++) {
      var crp = clipRects[cp];
      ctx.rect(crp.x0, crp.y0, crp.w, crp.h);
    }
    ctx.clip();

    var seed = o.seed;
    var rand = function () {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };

    var samplePoint = function () {
      if (clipRects.length === 1) {
        var only = clipRects[0];
        return [only.x0 + rand() * only.w, only.y0 + rand() * only.h];
      }
      var pick = rand() * totalArea;
      for (var s = 0; s < clipRects.length; s++) {
        var rect = clipRects[s];
        if (pick <= rect.area || s === clipRects.length - 1) {
          return [rect.x0 + rand() * rect.w, rect.y0 + rand() * rect.h];
        }
        pick -= rect.area;
      }
      var last = clipRects[clipRects.length - 1];
      return [last.x0 + rand() * last.w, last.y0 + rand() * last.h];
    };

    // 1. Weighted best-candidate sampling inside the union region only.
    var sites = [];
    var n = Math.round(totalArea / (spacing * spacing));
    var HEAVY_WEIGHT_SQ = 1.7 * 1.7;
    var SITE_BAND = Math.max(40, spacing * 2);
    var siteBands = [];
    var maxSiteBand = Math.floor(H / SITE_BAND);
    for (var i = 0; i < n; i++) {
      var heavy = rand() < heavyShare;
      var best = null;
      var bestD = -1;
      for (var k = 0; k < 15; k++) {
        var cand = samplePoint();
        var px = cand[0];
        var py = cand[1];
        var d = Infinity;
        var sb = Math.floor(py / SITE_BAND);
        var sb0 = Math.max(0, sb - 2);
        var sb1 = Math.min(maxSiteBand, sb + 2);
        var checked = false;
        for (var sbi = sb0; sbi <= sb1; sbi++) {
          var slist = siteBands[sbi];
          if (!slist) continue;
          checked = true;
          for (var qi = 0; qi < slist.length; qi++) {
            var q = slist[qi];
            var dx = px - q[0];
            var dy = py - q[1];
            var distSq = (dx * dx + dy * dy) / (q.heavy ? HEAVY_WEIGHT_SQ : 1);
            if (distSq < d) d = distSq;
          }
        }
        if (!checked) {
          for (var ai = 0; ai < sites.length; ai++) {
            var qa = sites[ai];
            var dxa = px - qa[0];
            var dya = py - qa[1];
            var distSqa = (dxa * dxa + dya * dya) / (qa.heavy ? HEAVY_WEIGHT_SQ : 1);
            if (distSqa < d) d = distSqa;
          }
        }
        if (d > bestD) {
          bestD = d;
          best = [px, py];
        }
      }
      best.heavy = heavy;
      sites.push(best);
      var bIdx = Math.min(maxSiteBand, Math.max(0, Math.floor(best[1] / SITE_BAND)));
      if (!siteBands[bIdx]) siteBands[bIdx] = [];
      siteBands[bIdx].push(best);
    }

    if (sites.length < 3) {
      ctx.restore();
      return;
    }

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
      return p[0] < 1 || p[1] < 1 || p[0] > W - 1 || p[1] > H - 1 || !inRegion(p[0], p[1]);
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
        var nx = p[0] + (cx - p[0]) * 0.35;
        var ny = p[1] + (cy - p[1]) * 0.35;
        if (inRegion(nx, ny)) {
          p[0] = nx;
          p[1] = ny;
        }
      });
    }

    // 4. Continuous wooden trunks growing from the bottom-left corner up through
    //    aside and across footer with zero seam.
    var used = new Set();
    var edge = function (a, b) {
      return a < b ? a + "-" + b : b + "-" + a;
    };
    var angle = function (a, b) {
      return Math.atan2(corners[b][1] - corners[a][1], corners[b][0] - corners[a][0]);
    };

    var valid = corners.map(function (p) {
      return inRegion(p[0], p[1]) && !hits([p]);
    });

    var visited = new Array(corners.length).fill(false);
    var parent = new Array(corners.length).fill(-1);
    var children = corners.map(function () {
      return [];
    });
    var mass = new Array(corners.length).fill(1);
    var trunks = [];

    var starts = [];
    for (var ci = 0; ci < corners.length; ci++) {
      if (valid[ci]) starts.push(ci);
    }
    starts.sort(function (a, b) {
      var da = Math.hypot(corners[a][0], H - corners[a][1]);
      var db = Math.hypot(corners[b][0], H - corners[b][1]);
      return da - db;
    });

    var isTallOnly = !hasJoint && H > W;

    starts.forEach(function (root) {
      if (visited[root]) return;
      var order = [];
      var stack = [root];
      visited[root] = true;

      while (stack.length) {
        var cur = stack.pop();
        order.push(cur);
        var prev = parent[cur];
        var cp0 = corners[cur];
        var inCornerHub = hasJoint && cp0[0] <= localAsideRight && cp0[1] >= localFooterTop;
        var inAsideWing = hasJoint ? cp0[1] < localFooterTop : isTallOnly;
        var candidates = [];

        adj[cur].forEach(function (v) {
          if (!valid[v] || visited[v]) return;
          var vp = corners[v];
          if (!inRegion((cp0[0] + vp[0]) * 0.5, (cp0[1] + vp[1]) * 0.5)) return;
          if (hits([cp0, vp])) return;
          var score = 0;
          if (prev !== -1) {
            var d = angle(cur, v) - angle(prev, cur);
            score = Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
          } else {
            var target = inCornerHub ? -Math.PI / 4 : inAsideWing ? -Math.PI / 2 + 0.2 : -0.2;
            var dir = angle(cur, v) - target;
            score = Math.abs(Math.atan2(Math.sin(dir), Math.cos(dir)));
          }
          if (inCornerHub) {
            if (vp[0] < cp0[0]) score += 0.35;
            if (vp[1] > cp0[1]) score += 0.35;
          } else if (inAsideWing) {
            if (vp[1] > cp0[1]) score += 0.45;
            if (vp[0] < cp0[0]) score += 0.18;
          } else {
            if (vp[0] < cp0[0]) score += 0.45;
            if (vp[1] > cp0[1]) score += 0.22;
          }
          candidates.push({ v: v, score: score });
        });

        candidates.sort(function (a, b) {
          return b.score - a.score;
        });
        for (var ki = 0; ki < candidates.length; ki++) {
          var next = candidates[ki].v;
          if (visited[next]) continue;
          visited[next] = true;
          parent[next] = cur;
          children[cur].push(next);
          used.add(edge(cur, next));
          stack.push(next);
        }
      }

      if (order.length < 2) return;

      for (var oi = order.length - 1; oi >= 0; oi--) {
        var node = order[oi];
        var total = 1;
        var ch = children[node];
        for (var hi = 0; hi < ch.length; hi++) {
          total += mass[ch[hi]];
        }
        mass[node] = total;
      }

      var chainStack = [{ start: root, attach: -1 }];
      while (chainStack.length) {
        var item = chainStack.pop();
        var path = item.attach === -1 ? [] : [item.attach];
        var curr = item.start;
        while (curr !== -1) {
          path.push(curr);
          var chList = children[curr];
          if (!chList.length) break;
          var heavyChild = chList[0];
          for (var cIdx = 1; cIdx < chList.length; cIdx++) {
            if (mass[chList[cIdx]] > mass[heavyChild]) {
              heavyChild = chList[cIdx];
            }
          }
          for (var sIdx = 0; sIdx < chList.length; sIdx++) {
            if (chList[sIdx] !== heavyChild) {
              chainStack.push({ start: chList[sIdx], attach: curr });
            }
          }
          curr = heavyChild;
        }
        if (path.length > 1) trunks.push(path);
      }
    });

    var maxTrunkW = 4.6 * o.trunkScale;
    var widthAt = function (nodeIdx) {
      return Math.min(maxTrunkW, (1.05 + Math.pow(mass[nodeIdx], 0.34) * 0.58) * o.trunkScale);
    };

    if (o.sticks) {
      ctx.lineJoin = "round";

      var strokeChains = function (widthOffset, widthScale, offsetXY, toneFn, minW) {
        trunks.forEach(function (path) {
          var P = path.map(function (idx) {
            return corners[idx];
          });
          for (var j = 0; j < P.length - 1; j++) {
            var a = P[j - 1] || P[j];
            var b = P[j];
            var c = P[j + 1];
            var d = P[j + 2] || c;
            var c1x = b[0] + (c[0] - a[0]) / 6;
            var c1y = b[1] + (c[1] - a[1]) / 6;
            var c2x = c[0] - (d[0] - b[0]) / 6;
            var c2y = c[1] - (d[1] - b[1]) / 6;
            var wAvg = (widthAt(path[j]) + widthAt(path[j + 1])) * 0.5;
            var t = Math.min(1, wAvg / maxTrunkW);

            ctx.strokeStyle = toneFn(t);
            ctx.lineWidth = Math.max(minW, wAvg * widthScale + widthOffset);
            ctx.beginPath();
            ctx.moveTo(b[0] + offsetXY, b[1] + offsetXY);
            ctx.bezierCurveTo(
              c1x + offsetXY,
              c1y + offsetXY,
              c2x + offsetXY,
              c2y + offsetXY,
              c[0] + offsetXY,
              c[1] + offsetXY
            );
            ctx.stroke();
          }
        });
      };

      strokeChains(
        0.7,
        1.0,
        0,
        function (t) {
          return wood(0.32 - t * 0.14);
        },
        1.2
      );

      strokeChains(
        0,
        0.44,
        -0.35,
        function (t) {
          return wood(0.56 - t * 0.12);
        },
        0.45
      );

      for (var ni = 0; ni < corners.length; ni++) {
        if (children[ni].length >= 2 && mass[ni] >= 6 && rand() < 0.55) {
          var kw = Math.min(2.2, widthAt(ni) * 0.38);
          ctx.fillStyle = wood(0.14);
          ctx.beginPath();
          ctx.arc(corners[ni][0], corners[ni][1], kw, 0, Math.PI * 2);
          ctx.fill();
        }
      }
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
        path.bezierCurveTo(s1[0][0], s1[0][1], s1[1][0], s1[1][1], s1[2][0], s1[2][1]);
        path.bezierCurveTo(s2[1][0], s2[1][1], s2[0][0], s2[0][1], 0, 0);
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

    var twig = function (x, y, len, th) {
      var mx = x + Math.cos(th + 0.18) * (len * 0.55);
      var my = y + Math.sin(th + 0.18) * (len * 0.55);
      var ex = x + Math.cos(th) * len;
      var ey = y + Math.sin(th) * len;
      line([x, y, mx, my, ex, ey], wood(0.24), 1.3);
      var fx = ex + Math.cos(th - 0.55) * (len * 0.45);
      var fy = ey + Math.sin(th - 0.55) * (len * 0.45);
      line([ex, ey, (ex + fx) / 2, (ey + fy) / 2, fx, fy], wood(0.36), 0.9);
    };

    var drawFrangipani = function (fx, fy, radius, rot) {
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(rot);

      var petals = 5;
      var step = (Math.PI * 2) / petals;
      var makePetal = function (r) {
        var p = new Path2D();
        p.moveTo(0, 0);
        p.bezierCurveTo(r * 0.2, -r * 0.34, r * 0.68, -r * 0.5, r * 0.92, -r * 0.22);
        p.bezierCurveTo(r * 1.06, -r * 0.02, r * 0.98, r * 0.28, r * 0.7, r * 0.3);
        p.bezierCurveTo(r * 0.42, r * 0.32, r * 0.18, r * 0.18, 0, 0);
        return p;
      };

      var pPath = makePetal(radius);
      for (var pk = 0; pk < petals; pk++) {
        ctx.save();
        ctx.rotate(pk * step);

        var grad = ctx.createRadialGradient(
          radius * 0.08,
          0,
          radius * 0.02,
          radius * 0.32,
          0,
          radius * 0.95
        );
        grad.addColorStop(0, flower.throat);
        grad.addColorStop(0.28, flower.midYellow);
        grad.addColorStop(0.58, flower.cream);
        grad.addColorStop(1, flower.tip);

        ctx.fillStyle = grad;
        ctx.globalAlpha = 0.96;
        ctx.fill(pPath);

        ctx.strokeStyle = flower.edge;
        ctx.globalAlpha = 0.65;
        ctx.lineWidth = 0.9;
        ctx.stroke(pPath);

        ctx.strokeStyle = flower.throat;
        ctx.globalAlpha = 0.3;
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(radius * 0.06, radius * 0.02);
        ctx.quadraticCurveTo(radius * 0.36, -radius * 0.1, radius * 0.62, -radius * 0.16);
        ctx.stroke();

        ctx.restore();
      }

      ctx.globalAlpha = 0.85;
      dot(0, 0, Math.max(1.5, radius * 0.09), flower.center);
      ctx.restore();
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
      var cx = 0;
      var cy = 0;
      for (var j = 0; j < poly.length; j++) {
        cx += poly[j][0];
        cy += poly[j][1];
      }
      var center = [cx / poly.length, cy / poly.length];
      if (!inRegion(center[0], center[1])) return;

      if (hits(poly)) {
        if (o.fillGaps && !hits([center]) && (o.leaves || o.sprouts)) {
          var gStart = rand() * Math.PI * 2;
          var gLen = Math.min(24, spacing * 0.62) * leafScale;
          var drawn = 0;
          for (var gi = 0; gi < 6 && drawn < 3; gi++) {
            var gth = gStart + (gi / 6) * Math.PI * 2;
            var gx = center[0] + Math.cos(gth) * gLen;
            var gy = center[1] + Math.sin(gth) * gLen;
            var gmx = center[0] + Math.cos(gth) * gLen * 0.5;
            var gmy = center[1] + Math.sin(gth) * gLen * 0.5;
            var gHalf = gLen * 0.34;
            var gpx = -Math.sin(gth) * gHalf;
            var gpy = Math.cos(gth) * gHalf;
            if (
              !hits([
                center,
                [gx, gy],
                [gmx + gpx, gmy + gpy],
                [gmx - gpx, gmy - gpy],
              ])
            ) {
              blade(
                center,
                gth,
                gLen,
                gHalf,
                0.32 + rand() * 0.28,
                drawn === 0 ? "point" : "broad"
              );
              drawn++;
            }
          }
          if (drawn > 0) dot(center[0], center[1], 1.2, wood(0.2));
        }
        return;
      }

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
        if (base && o.sticks) {
          var ctrl = toward(base, center, 0.5);
          line([base[0], base[1], ctrl[0], ctrl[1], center[0], center[1]], wood(0.22), 2.1);
          line(
            [base[0] - 0.3, base[1] - 0.3, ctrl[0] - 0.3, ctrl[1] - 0.3, center[0] - 0.3, center[1] - 0.3],
            wood(0.48),
            0.7
          );
        }
        var turn = rand() * Math.PI * 2;
        if (o.frangipani && rand() < 0.65) {
          var backLeaves = 2 + Math.floor(rand() * 2);
          for (var bk2 = 0; bk2 < backLeaves; bk2++) {
            var bth = turn + (bk2 / backLeaves) * Math.PI * 2 + (rand() - 0.5) * 0.35;
            var blen = ray(center, poly, bth) * (0.82 + rand() * 0.14) * leafScale;
            blade(center, bth, blen, blen * 0.34, 0.28 + rand() * 0.24, "point");
          }
          var minRay = spacing;
          for (var rk = 0; rk < 5; rk++) {
            var rr = ray(center, poly, turn + (rk / 5) * Math.PI * 2);
            if (rr < minRay) minRay = rr;
          }
          var fRad = Math.max(12, Math.min(28, minRay * 0.72)) * leafScale;
          drawFrangipani(center[0], center[1], fRad, turn);
        } else {
          var leafCount = 4 + Math.floor(rand() * 2);
          for (var lk = 0; lk < leafCount; lk++) {
            var th = turn + (lk / leafCount) * Math.PI * 2 + (rand() - 0.5) * 0.25;
            var len = ray(center, poly, th) * (0.76 + rand() * 0.16) * leafScale;
            var kind = rand() < 0.35 ? "broad" : rand() < 0.65 ? "lobed" : "point";
            var half = len * (kind === "lobed" ? 0.32 : kind === "broad" ? 0.4 : 0.34);
            blade(center, th, len, half, 0.28 + rand() * 0.32, kind);
          }
          dot(center[0], center[1], 2.2, wood(0.18));
        }
      } else if (o.leaves && base && rand() < 0.94) {
        var lth = Math.atan2(tip[1] - base[1], tip[0] - base[0]);
        var llen = far * 0.88 * leafScale;
        var petioleEnd = toward(base, tip, 0.14);
        if (o.sticks) {
          line(
            [base[0], base[1], (base[0] + petioleEnd[0]) / 2, (base[1] + petioleEnd[1]) / 2, petioleEnd[0], petioleEnd[1]],
            wood(0.24),
            1.35
          );
        }
        var rKind = rand();
        var lKind = rKind < 0.45 ? "lobed" : rKind < 0.82 ? "point" : "broad";
        var lHalf = llen * (lKind === "lobed" ? 0.3 : lKind === "broad" ? 0.46 : 0.4);
        blade(petioleEnd, lth, llen * 0.88, lHalf, 0.3 + rand() * 0.32, lKind);
        if (o.twigs && rand() < 0.24) {
          var tp = toward(base, tip, 0.24);
          twig(tp[0], tp[1], 11 + rand() * 6, lth + (rand() < 0.5 ? 1.1 : -1.1));
        }
      } else if (o.sprouts) {
        var sth = rand() * Math.PI * 2;
        var sStart = [center[0] - Math.cos(sth) * 7, center[1] - Math.sin(sth) * 7];
        if (o.sticks) {
          line(
            [sStart[0], sStart[1], (sStart[0] + center[0]) / 2, (sStart[1] + center[1]) / 2, center[0], center[1]],
            wood(0.26),
            1.2
          );
        }
        var sLen = Math.min(18, spacing * 0.34) * leafScale;
        blade(center, sth - 0.65, sLen, sLen * 0.38, 0.38 + rand() * 0.22, "point");
        blade(center, sth + 0.65, sLen * 0.88, sLen * 0.34, 0.46 + rand() * 0.2, "point");
        dot(center[0], center[1], 1.2, wood(0.2));
      }
    });

    ctx.restore();
  }

  function makeCanvas(parent) {
    var canvas = document.createElement("canvas");
    canvas.className = "floral-bg-canvas";
    canvas.setAttribute("aria-hidden", "true");
    parent.prepend(canvas);
    return canvas;
  }

  function initFloralRegions() {
    var aside = document.querySelector("aside");
    var footer = document.querySelector("footer");
    if (!aside && !footer) return;

    var bodyCanvas = null;
    var asideCanvas = null;

    var draw = function () {
      var isDrawer = aside && window.getComputedStyle(aside).position === "fixed";

      if (isDrawer) {
        if (footer) {
          if (!bodyCanvas) bodyCanvas = makeCanvas(document.body);
          drawFloralCanvas(bodyCanvas, document.body, [footer], {
            seed: 7,
            spacing: 38,
            heavyShare: 0.2,
            leafScale: 1.06,
            padding: 5,
            fillGaps: true,
            trunkScale: 1.25,
          });
        }
        if (!asideCanvas) asideCanvas = makeCanvas(aside);
        drawFloralCanvas(asideCanvas, aside, [aside], {
          seed: 108,
          spacing: 36,
          heavyShare: 0.22,
          leafScale: 1.08,
          padding: 4,
          fillGaps: true,
          trunkScale: 1.25,
        });
      } else {
        if (asideCanvas) {
          asideCanvas.remove();
          asideCanvas = null;
        }
        var targets = [];
        if (aside) targets.push(aside);
        if (footer) targets.push(footer);
        if (!bodyCanvas) bodyCanvas = makeCanvas(document.body);
        drawFloralCanvas(bodyCanvas, document.body, targets, {
          seed: 7,
          spacing: 37,
          heavyShare: 0.21,
          leafScale: 1.07,
          padding: 4,
          fillGaps: true,
          trunkScale: 1.25,
        });
      }
    };

    var timer;
    var lastState = "";
    var later = function () {
      clearTimeout(timer);
      timer = setTimeout(draw, 150);
    };

    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(draw, { timeout: 1200 });
    } else {
      setTimeout(draw, 50);
    }

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(later);
    }

    if (typeof ResizeObserver === "function") {
      new ResizeObserver(function () {
        var mode = aside && window.getComputedStyle(aside).position === "fixed" ? "m" : "d";
        var next =
          mode +
          ":" +
          document.body.clientWidth +
          "x" +
          document.body.scrollHeight +
          ":" +
          (aside ? aside.scrollHeight : 0);
        if (lastState && next !== lastState) later();
        lastState = next;
      }).observe(document.body);
    }

    document.body.addEventListener("toggle", later, true);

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
    document.addEventListener("DOMContentLoaded", initFloralRegions);
  } else {
    initFloralRegions();
  }
})();
