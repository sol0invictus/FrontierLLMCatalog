(function () {
  "use strict";

  const MODELS = window.MODELS;
  const KINDS = window.SOURCE_KINDS;
  const PRIORITY = Object.keys(KINDS); // R, B, C, X, D
  const byId = (id) => MODELS.find((m) => m.id === id);
  // Each model has a readable URL slug from its name, unless the data sets one.
  const slugOf = (m) => m.slug || m.name.toLowerCase().replace(/[()]/g, "").replace(/[^a-z0-9.]+/g, "-").replace(/^-+|-+$/g, "");
  const byKey = (k) => MODELS.find((m) => slugOf(m) === k || m.id === k);

  const esc = (s) =>
    String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (sel) => document.querySelector(sel);

  /* ---------- State, mirrored in the URL ----------
   * On a real site every view has its own path: /<slug> for a model and
   * /compare/<a>-vs-<b> for a pair (the host serves index.html for unknown paths).
   * Inside a frame or from a file, where paths can't change, the same routes go in
   * the hash: #model-<slug>, #compare-<a>-vs-<b>. Old #model-<id> links still work. */
  const state = { mode: "home", one: MODELS[0].id, a: MODELS[0].id, b: MODELS[1].id };
  let kvCtx = 1048576;
  const PATH_MODE = /^https?:$/.test(location.protocol) && window.top === window.self;
  const hrefFor = (m) => (PATH_MODE ? "/" : "#model-") + slugOf(m);
  const pairHref = (a, b) => (PATH_MODE ? "/compare/" : "#compare-") + `${slugOf(a)}-vs-${slugOf(b)}`;

  function parseRoute(r) {
    r = decodeURIComponent(r).replace(/^\/+|\/+$/g, "").toLowerCase();
    let m = r.match(/^(?:compare[-/])(.+)-vs-(.+)$/) || r.match(/^compare-([a-z0-9]+)-([a-z0-9]+)$/);
    if (m) {
      const a = byKey(m[1]), b = byKey(m[2]);
      if (a && b && a !== b) return { mode: "two", a: a.id, b: b.id };
    }
    const one = byKey(r.replace(/^model[-/]/, ""));
    if (r && one) return { mode: "one", one: one.id };
    return { mode: "home" };
  }
  function readRoute() {
    const h = location.hash.replace("#", "");
    const fromHash = h ? parseRoute(h) : { mode: "home" };
    const route = fromHash.mode !== "home" || !PATH_MODE ? fromHash : parseRoute(location.pathname);
    Object.assign(state, route);
  }
  function routeUrl() {
    if (state.mode === "one") return hrefFor(byId(state.one));
    if (state.mode === "two") return pairHref(byId(state.a), byId(state.b));
    return PATH_MODE ? "/" : location.pathname + location.search;
  }
  function writeRoute(push) {
    const url = routeUrl();
    const now = PATH_MODE ? location.pathname + location.hash : location.hash || location.pathname + location.search;
    try {
      if (push && url !== now) history.pushState(null, "", url);
      else history.replaceState(null, "", url);
    } catch (e) { /* sandboxed: ignore */ }
  }

  /* ---------- Builders ---------- */
  const src = (codes) =>
    (codes || "")
      .split("+")
      .filter((c) => KINDS[c])
      .map((c) => `<span class="src src-${c}" tabindex="0" data-tip="${esc(KINDS[c].long)}" aria-label="Source: ${esc(KINDS[c].long)}">${c}</span>`)
      .join("");
  const pill = (st, label) => {
    const text = { detailed: "Detailed", partial: "Partial", minimal: "Minimal", none: "Not disclosed" }[st];
    // "Minimal" (a sentence or two, no recipe) shares the not-disclosed styling.
    return `<span class="pill ${st === "minimal" ? "none" : st}"><span class="pk">${label}</span> ${text}</span>`;
  };
  const fmtBytes = (b) => {
    if (b >= 1024 ** 3) return (b / 1024 ** 3).toFixed(b >= 10 * 1024 ** 3 ? 1 : 2) + " GiB";
    if (b >= 1024 ** 2) return (b / 1024 ** 2).toFixed(0) + " MiB";
    if (b < 1024) return Math.round(b) + " B";
    return (b / 1024).toFixed(0) + " KiB";
  };
  const facts = (items) =>
    items && items.length ? `<ul class="facts">${items.map((f) => `<li>${f.t}${src(f.s)}</li>`).join("")}</ul>` : "";
  const kvList = (items) =>
    items && items.length
      ? `<dl class="kv">${items.map((i) => `<dt>${esc(i.k)}</dt><dd>${esc(i.v)}${src(i.s)}</dd>`).join("")}</dl>`
      : "";
  const sec = (id, title, sub, body) =>
    `<section class="block wrap" id="${id}"><div class="sec-head"><h2>${title}</h2>${sub ? `<p class="sec-sub">${sub}</p>` : ""}</div>${body}</section>`;
  const primarySource = (m) => {
    if (m.primary) return m.primary;
    const kinds = new Set(m.docs.map((d) => d.kind));
    if (kinds.has("R")) return { s: "R", t: "Technical report" };
    if (!m.docs.some((d) => /model card/i.test(d.label))) return { s: "B", t: "Official blog (no report or model card)" };
    return { s: "B", t: "Official blog + model card (no report yet)" };
  };
  const refsLine = (m, key) => {
    const tierOf = (x) => PRIORITY.indexOf(x.s.split("+")[0]);
    const list = ((m.refs && m.refs[key]) || []).slice().sort((x, y) => tierOf(x) - tierOf(y));
    if (!list.length) return "";
    return `<p class="refs"><span>From</span>${list
      .map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.label)}</a>${src(x.s)}`)
      .join("<span class=\"sep\">·</span>")}</p>`;
  };
  const keyRefs = (m) => {
    const rep = m.docs.filter((d) => d.kind === "R");
    const blog = m.docs.filter((d) => d.kind === "B");
    const link = (d) => `<a href="${esc(d.url)}" target="_blank" rel="noopener">${esc(d.label)}</a>`;
    return `<div class="keyrefs">
      <div><h4>Technical report${src("R")}</h4>${rep.length ? rep.map(link).join("") : `<span class="none-yet">Not published yet</span>`}</div>
      <div><h4>Official blog${src("B")}</h4>${blog.length ? blog.map(link).join("") : `<span class="none-yet">None</span>`}</div>
    </div>`;
  };
  function tricksBlock(m, compact) {
    const cats = [...new Set(m.tricks.map((t) => t.cat))];
    return cats
      .map((c) => `<div class="subhead"><h4>${esc(c)}</h4><div class="tricks ${compact ? "" : "tricks-grid"}">${m.tricks
        .filter((t) => t.cat === c)
        .map((t) => `<div class="trick"><div class="mn">${esc(t.name)}${src(t.s)}</div><div class="mt">${esc(t.t)}</div></div>`)
        .join("")}</div></div>`)
      .join("");
  }

  /* ---------- Ablations: published controlled comparisons ---------- */
  const supNum = (n) => String(n).split("").map((d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[+d] || d).join("");
  function ablationChart(c) {
    const W = 640, H = 300, L = 52, R = 14, T = 12, B = 44;
    const lg = Math.log10, ln = Math.log;
    const xs = c.series.flatMap((s) => s.pts.map((p) => lg(p[0])));
    const x0 = Math.min(...xs, lg(c.xTicks[0])) - 0.12, x1 = Math.max(...xs, lg(c.xTicks[c.xTicks.length - 1])) + 0.06;
    const y0 = ln(c.yTicks[0]) - 0.02, y1 = ln(c.yTicks[c.yTicks.length - 1]) + 0.02;
    const X = (v) => L + ((lg(v) - x0) / (x1 - x0)) * (W - L - R);
    const Y = (v) => T + (1 - (ln(v) - y0) / (y1 - y0)) * (H - T - B);
    const steps = c.series.filter((s) => s.style === "step");
    const color = (s) => s.style === "base" ? "var(--delta)" : s.style === "final" ? "var(--accent)" : s.style === "dropped" ? "var(--bar)"
      : `color-mix(in srgb, var(--accent) ${Math.round(12 + (48 * steps.indexOf(s)) / Math.max(steps.length - 1, 1))}%, var(--bar))`;
    const out = [`<svg viewBox="0 0 ${W} ${H}" class="ab-svg" role="img" aria-label="${esc(c.y)} against ${esc(c.x)}">`];
    c.xTicks.forEach((v) => out.push(`<line x1="${X(v)}" x2="${X(v)}" y1="${T}" y2="${H - B}" class="ab-grid"/><text x="${X(v)}" y="${H - B + 16}" class="ab-tick" text-anchor="middle">10${supNum(Math.round(lg(v)))}</text>`));
    c.yTicks.forEach((v) => out.push(`<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="ab-grid"/><text x="${L - 6}" y="${Y(v) + 3.5}" class="ab-tick" text-anchor="end">${v.toFixed(1)}</text>`));
    out.push(`<line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" class="ab-axis"/><line x1="${L}" x2="${L}" y1="${T}" y2="${H - B}" class="ab-axis"/>`);
    out.push(`<text x="${(L + W - R) / 2}" y="${H - 8}" class="ab-lab" text-anchor="middle">${esc(c.x)}</text>`);
    out.push(`<text x="12" y="${(T + H - B) / 2}" class="ab-lab" text-anchor="middle" transform="rotate(-90 12 ${(T + H - B) / 2})">${esc(c.y)}</text>`);
    const order = [...c.series].sort((a, b) => ({ dropped: 0, step: 1, base: 2, final: 3 }[a.style] - { dropped: 0, step: 1, base: 2, final: 3 }[b.style]));
    order.forEach((s) => {
      const d = s.pts.map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join("");
      const wide = s.style === "final" || s.style === "base";
      out.push(`<path d="${d}" fill="none" stroke="${color(s)}" stroke-width="${wide ? 2.6 : 1.7}" ${s.style === "dropped" ? 'stroke-dasharray="4 3"' : ""} stroke-linejoin="round"/>`);
      s.pts.forEach((p) => out.push(`<circle cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="${wide ? 3.4 : 2.6}" fill="${color(s)}" stroke="var(--surface)" stroke-width="1"><title>${esc(s.name)}: ${p[0].toExponential(2)} FLOPs, loss ${p[1]}</title></circle>`));
    });
    out.push("</svg>");
    const legend = c.series.map((s) => `<span class="lg"><span class="ab-sw${s.style === "dropped" ? " dash" : ""}" style="--c:${color(s)}"></span>${esc(s.name)}</span>`).join("");
    return `<div class="ab-chart">${out.join("")}</div><div class="legend-row tight">${legend}</div>`;
  }
  function ablationsBlock(m) {
    /* heat: "ratio" (default; × savings, shaded on a log scale), "delta" (signed
       differences, gains shaded, regressions grey) or "none". unit and digits may
       be per column (arrays); a row's own digits override the column's. best: per-column
       "high" | "low" bolds the best cell. */
    return (m.ablations || []).map((a) => {
      const heat = a.heat || "ratio";
      const perCol = (x, i, d) => (Array.isArray(x) ? x[i] : x) ?? d;
      const unitOf = (i) => perCol(a.unit, i, "");
      const digitsOf = (i) => perCol(a.digits, i, heat === "delta" ? 1 : 2);
      const nums = a.rows.flatMap((r) => r.v).filter((v) => typeof v === "number");
      const top = heat === "ratio" ? Math.log(Math.max(...nums.filter((v) => v > 1), 1.0001)) : Math.max(...nums.map(Math.abs), 1e-9);
      const bestOf = a.cols.map((_, i) => {
        const dir = a.best && a.best[i];
        const col = a.rows.map((r) => r.v[i]).filter((v) => typeof v === "number");
        return !dir || !col.length ? null : dir === "low" ? Math.min(...col) : Math.max(...col);
      });
      const fmt = (v, i, d) => {
        if (typeof v !== "number") return "—";
        const s = v.toFixed(d ?? digitsOf(i));
        return (heat === "delta" && v > 0 ? "+" : "") + s.replace("-", "−") + unitOf(i);
      };
      const cell = (v, i, ext, rd) => {
        if (typeof v !== "number") return `<td class="ab-v lo">—</td>`;
        let pct = 0, lo = false;
        if (heat === "ratio") { pct = v > 1 ? Math.round(8 + 52 * Math.min(Math.log(v) / top, 1)) : 0; lo = v < 1; }
        else if (heat === "delta") { pct = v > 0 ? Math.round(8 + 52 * Math.min(v / top, 1)) : 0; lo = v < 0; }
        const style = pct ? ` style="background:color-mix(in srgb, var(--accent) ${pct}%, transparent)${pct > 38 ? ";color:var(--heat-hi-ink)" : ""}"` : "";
        const best = bestOf[i] !== null && v === bestOf[i];
        return `<td class="ab-v${lo ? " lo" : ""}${ext ? " ext" : ""}${best ? " best" : ""}"${style}${ext ? ' title="Extrapolated past the end of a curve"' : ""}>${fmt(v, i, Array.isArray(rd) ? rd[i] : rd)}</td>`;
      };
      const all = a.rows.concat(a.total ? [a.total] : []);
      const hasT = all.some((r) => r.t), hasVs = all.some((r) => r.vs), hasVerdict = all.some((r) => r.verdict);
      const heads = a.heads || ["Step", "Change", "Against"];
      const row = (r, foot) => `<tr class="${r.verdict === "rejected" ? "ab-rej" : ""}"><th scope="row">${esc(r.k)}${!hasT && r.note ? `<span class="ab-note">${esc(r.note)}</span>` : ""}</th>${hasT ? `<td class="ab-t">${esc(r.t || "")}${r.note ? `<span class="ab-note">${esc(r.note)}</span>` : ""}</td>` : ""}${hasVs ? `<td class="ab-vs">${esc(r.vs || "")}</td>` : ""}${r.v.map((v, i) => foot ? `<td class="ab-v ab-tot">${fmt(v, i, heat === "ratio" ? 1 : undefined)}</td>` : cell(v, i, (r.ext || []).includes(i), r.digits)).join("")}${hasVerdict ? `<td>${r.verdict ? `<span class="ab-verdict ${r.verdict}">${r.verdict === "rejected" ? "Rejected" : "Kept"}</span>` : ""}</td>` : ""}</tr>`;
      const hasExt = a.rows.some((r) => (r.ext || []).length);
      const foot = a.cols.length === 0 ? "" : heat === "ratio"
        ? `Shading grows with the saving; grey values below 1${unitOf(0)} are losses${hasExt ? "; italic cells are extrapolated" : ""}.`
        : heat === "delta" ? "Shading grows with the gain; grey values are regressions." : (a.best ? "Bold marks the best value in each column." : "");
      return `<div class="panel pad ab"><h3>${esc(a.title)}${src(a.s)}</h3><p class="ab-setup">${esc(a.setup)}</p>
        ${a.chart ? ablationChart(a.chart) : ""}
        <div class="scroll"><table class="grid ab-table"><thead><tr><th scope="col">${esc(heads[0])}</th>${hasT ? `<th scope="col">${esc(heads[1])}</th>` : ""}${hasVs ? `<th scope="col">${esc(heads[2])}</th>` : ""}${a.cols.map((c) => `<th scope="col" class="ab-v">${esc(c)}</th>`).join("")}${hasVerdict ? `<th scope="col">Result</th>` : ""}</tr></thead>
        <tbody>${a.rows.map((r) => row(r)).join("")}</tbody>${a.total ? `<tfoot>${row(a.total, true)}</tfoot>` : ""}</table></div>
        ${foot ? `<p class="chart-note">${foot}</p>` : ""}
        ${facts(a.notes)}</div>`;
    }).join("");
  }
  const CAT_ORDER = [...new Set(window.BENCHMARKS.map((b) => b.cat))];
  const BENCH = window.BENCHMARKS.map((b, i) => ({ b, i }))
    .sort((x, y) => CAT_ORDER.indexOf(x.b.cat) - CAT_ORDER.indexOf(y.b.cat) || x.i - y.i)
    .map((x) => x.b);
  const shortName = (m) => m.name.replace("Reflection ", "").replace(" 1.0", "").replace(/ \(.*\)$/, "");

  /* ---------- Layer strip ---------- */
  function strip(m, maxDepth) {
    const L = window.LAYER_KINDS;
    const n = m.layers.length;
    if (!n) return `<p class="strip-none">Layer count not published.</p>`;
    const cells = m.layers
      .map((l, i) => {
        const a = l.mixer ? L[l.mixer].label : "no token mixer";
        const f = l.ffn ? L[l.ffn].label : "no FFN";
        return `<div class="cell ${l.mixer || ""}" data-tip="Layer ${i} · ${esc(a)}"></div><div class="cell ${l.ffn || ""}" data-tip="Layer ${i} · ${esc(f)}"></div>`;
      })
      .join("");
    const w = ((n / maxDepth) * 100).toFixed(2);
    return `<div class="strip" style="--w:${w};grid-template-columns:repeat(${n},minmax(0,1fr))" role="img" aria-label="${esc(m.name)}: ${esc(layerSummary(m))}">${cells}</div>
      <div class="strip-axis" style="--w:${w}"><span>layer 0</span><span>${n - 1}</span></div>`;
  }
  function layerSummary(m) {
    if (!m.layers.length) return "Layer count not published";
    const c = (p) => m.layers.filter(p).length;
    const parts = [];
    const add = (n, label) => n && parts.push(`${n} ${label}`);
    add(c((l) => l.mixer === "mamba"), "Mamba-2");
    add(c((l) => l.mixer === "linear"), "linear attn");
    add(c((l) => l.mixer === "conv"), "short conv");
    add(c((l) => l.mixer === "swa"), "SWA");
    add(c((l) => l.mixer === "sparse"), "sparse attn");
    add(c((l) => l.mixer === "global"), "global attn");
    add(c((l) => l.mixer === "attn"), "attention (split not published)");
    add(c((l) => l.ffn === "moe"), "MoE");
    add(c((l) => l.ffn === "dense"), "dense FFN");
    return `${m.layers.length} layers · ${parts.join(" · ")}`;
  }
  const layerLegend = (models = MODELS) =>
    `<div class="legend-row tight">${Object.entries(window.LAYER_KINDS)
      .filter(([k]) => k !== "attn" || models.some((m) => m.layers.some((l) => l.mixer === "attn")))
      .map(([k, v]) => `<span class="lg"><span class="swatch ${k}"></span>${esc(v.label)}</span>`)
      .join("")}<span class="lg muted">Top row: token mixer · bottom row: FFN</span></div>`;

  /* ---------- Whole-network stack diagram (inline SVG) ---------- */
  function stackFigure(m) {
    const S = window.STACKS && window.STACKS[m.id];
    if (!S) return "";
    const W = 800, ROW = 17, GAP = 3, PITCH = ROW + GAP;
    const colW = 270, colX = [100, 440];
    const nRows = Math.max(...S.columns.map((c) => c.to - c.from + 1));
    const top = 120;                                  // y of the highest row
    const bottom = top + nRows * PITCH - GAP;         // y of the lowest row's bottom edge
    const aid = `st-arrow-${m.id}`;
    const A = `marker-end="url(#${aid})"`;
    const out = [];
    const T = (x, y, txt, cls, anchor = "start", maxW = 0, extra = "") => {
      const per = cls === "st-d" ? 6.3 : cls === "st-note" ? 5.7 : 6.9;
      const fit = maxW && txt.length * per > maxW ? ` textLength="${maxW}" lengthAdjust="spacingAndGlyphs"` : "";
      return `<text x="${x}" y="${y}" class="${cls}" text-anchor="${anchor}"${fit}${extra}>${esc(txt)}</text>`;
    };
    // Row geometry: column c, layer i -> rectangle (bottom-to-top within the column).
    const geo = {};
    S.columns.forEach((c, ci) => {
      for (let i = c.from; i <= c.to; i++) {
        const k = i - c.from;
        const y = bottom - (k + 1) * PITCH + GAP;
        geo[i] = { x: colX[ci], y, w: colW, h: ROW, cy: y + ROW / 2, col: ci };
      }
    });
    // Column titles and notes
    S.columns.forEach((c, ci) => {
      out.push(T(colX[ci], top - 50, c.title, "st-title"));
      [].concat(c.note).forEach((line, k) => out.push(T(colX[ci], top - 34 + k * 13, line, "st-note", "start", colW - 28)));
    });
    // Rows
    S.layers.forEach((l) => {
      const g = geo[l.i];
      out.push(`<rect x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="3" class="st-row st-${l.mode}"><title>${esc("Layer " + l.i + ": " + l.t)}</title></rect>`);
      out.push(T(g.x + 7, g.y + 12.5, "L" + l.i, "st-l"));
      out.push(T(g.x + 38, g.y + 12, l.t, "st-d", "start", g.w - 46));
    });
    // Shared-KV spans: a rail on the left of each column from the source row to the last borrower.
    const kvEnd = (src) => {
      const next = S.kvSrc.find((x) => x > src);
      const col = S.columns.find((c) => src >= c.from && src <= c.to);
      return Math.min(next !== undefined ? next - 1 : col.to, col.to);
    };
    if (S.kvRails !== false) S.kvSrc.forEach((src) => {
      const a = geo[src], b = geo[kvEnd(src)];
      const x = a.x - 14;
      out.push(`<line x1="${x}" y1="${a.cy}" x2="${x}" y2="${b.y + 3}" class="st-rail"/>`);
      out.push(`<line x1="${x}" y1="${b.y + 3}" x2="${a.x}" y2="${b.y + 3}" class="st-rail"/>`);
      out.push(`<circle cx="${x}" cy="${a.cy}" r="3.5" class="st-dot"/>`);
      out.push(`<line x1="${x}" y1="${a.cy}" x2="${a.x}" y2="${a.cy}" class="st-rail"/>`);
      out.push(T(x - 5, a.cy - 6, `KV${src}`, "st-tag", "end"));
    });
    // Engram markers
    (S.engram || []).forEach((i) => {
      const g = geo[i];
      out.push(`<rect x="${g.x - 92}" y="${g.y + 1}" width="46" height="${ROW - 2}" rx="7" class="st-engram"/>`);
      out.push(T(g.x - 69, g.y + 12, "Engram", "st-tag2", "middle"));
      out.push(`<line x1="${g.x - 46}" y1="${g.cy}" x2="${g.x - 18}" y2="${g.cy}" class="st-engram-link"/>`);
    });
    // Candidate pool: from the decoder's Full layer to each Reindex layer, on the right.
    if (S.pool) {
      const src = geo[S.pool.from];
      const xr = src.x + src.w + 18;
      const last = geo[S.reindex[S.reindex.length - 1]];
      out.push(`<line x1="${src.x + src.w}" y1="${src.cy}" x2="${xr}" y2="${src.cy}" class="st-pool"/>`);
      out.push(`<line x1="${xr}" y1="${src.cy}" x2="${xr}" y2="${last.cy}" class="st-pool"/>`);
      S.reindex.forEach((r) => {
        const g = geo[r];
        out.push(`<line x1="${xr}" y1="${g.cy}" x2="${g.x + g.w + 2}" y2="${g.cy}" class="st-pool" ${A}/>`);
      });
      const ly = (src.cy + last.cy) / 2;
      out.push(`<text x="${xr + 14}" y="${ly}" class="st-note" text-anchor="middle" transform="rotate(-90 ${xr + 14} ${ly})">${esc(S.pool.label)}</text>`);
    }
    // Input box under the encoder and the bridge from encoder top to decoder bottom.
    const enc = S.columns[0], dec = S.columns[1];
    const e0 = geo[enc.from], eTop = geo[enc.to], d0 = geo[dec.from], dTop = geo[dec.to];
    const inY = bottom + 26;
    out.push(`<rect x="${e0.x}" y="${inY}" width="${colW}" height="26" rx="4" class="st-io"/>`);
    out.push(T(e0.x + colW / 2, inY + 17, S.input, "st-d", "middle", colW - 14));
    out.push(`<line x1="${e0.x + colW / 2}" y1="${inY}" x2="${e0.x + colW / 2}" y2="${e0.y + ROW + 1}" class="st-flow" ${A}/>`);
    const bx = eTop.x + eTop.w + 12;
    out.push(`<path d="M${eTop.x + colW / 2},${eTop.y} V${top - 8} H${bx} V${bottom + 14} H${d0.x + colW / 2} V${d0.y + ROW + 1}" class="st-bridge" fill="none" ${A}/>`);
    out.push(T(d0.x + colW / 2, bottom + 40, S.bridge, "st-note", "middle", colW + 40));
    // Outputs above the decoder
    const oy = top - 92;
    S.output.forEach((o, k) => {
      const w = (colW - 8) / 2, x = dTop.x + k * (w + 8);
      out.push(`<rect x="${x}" y="${oy - 4}" width="${w}" height="22" rx="4" class="st-io"/>`);
      out.push(T(x + w / 2, oy + 11, o, "st-d", "middle", w - 10));
    });
    out.push(`<line x1="${dTop.x + colW - 14}" y1="${dTop.y}" x2="${dTop.x + colW - 14}" y2="${oy + 19}" class="st-flow" ${A}/>`);
    const H = bottom + 54;
    const vb = `0 ${oy - 14} ${W} ${H - (oy - 14)}`;
    const legend = (S.legend || [["swa", "SWA only"], ["full", "Full: makes main KV and indices"], ["reindex", "Reindex: shared KV, own indices"], ["reuse", "Reuse: shared KV and indices"]])
      .map(([k, l]) => `<span class="lg"><span class="st-swatch st-${k}"></span>${esc(l)}</span>`).join("") +
      (S.engram ? `<span class="lg"><span class="st-swatch st-engram"></span>Engram n-gram memory</span>` : "");
    return `<figure class="dg">
      <div class="legend-row tight">${legend}</div>
      <div class="dg-scroll"><svg viewBox="${vb}" role="img" aria-label="${esc(S.caption)}" class="dg-svg st-svg">
        <defs><marker id="${aid}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="dg-head"/></marker></defs>
        ${out.join("\n")}
      </svg></div>
      <figcaption>${esc(S.caption)} Layer roles from config.json${src(S.s)}</figcaption>
    </figure>`;
  }

  /* ---------- Block diagram (inline SVG) ---------- */
  function diagramFigure(m) {
    const D = window.DIAGRAMS && window.DIAGRAMS[m.id];
    if (!D) return "";
    const W = 760, BOX_H = 30, BOX_HS = 44, GAP = 20, ROWGAP = 12, R = 11;
    const aid = `dg-arrow-${m.id}`;
    const out = [];
    const A = `marker-end="url(#${aid})"`;
    const t = (x, y, txt, cls, anchor = "middle", maxW = 0) => {
      // Estimated advance per character at the drawn size; squeeze text that would overflow its box.
      const per = cls === "dg-s" ? 6.35 : cls === "dg-l" ? 7.1 : 6.6;
      const fit = maxW && txt.length * per > maxW ? ` textLength="${maxW.toFixed(1)}" lengthAdjust="spacingAndGlyphs"` : "";
      return `<text x="${x}" y="${y}" class="${cls}" text-anchor="${anchor}"${fit}>${esc(txt)}</text>`;
    };

    // Draws one box; returns its geometry.
    function box(node, x, y, w) {
      const h = node.s ? BOX_HS : BOX_H;
      out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" class="dg-box${node.n ? " dg-novel" : ""}${node.c ? " dg-chg" : ""}"><title>${esc(node.l + (node.s ? " — " + node.s : "") + (node.c ? ` (${node.c} vs ${D.base})` : ""))}</title></rect>`);
      out.push(t(x + w / 2, y + (node.s ? 18 : 19.5), node.l, "dg-l", "middle", w - 12));
      if (node.s) out.push(t(x + w / 2, y + 34, node.s, "dg-s", "middle", w - 12));
      // Tag on the top edge for steps that are new or changed relative to the base model (D.base).
      if (node.c) {
        const tag = node.c.toUpperCase(), tw = tag.length * 6.2 + 10;
        out.push(`<rect x="${x + w - tw - 8}" y="${y - 7}" width="${tw}" height="14" rx="3" class="dg-tag"/>`);
        out.push(t(x + w - tw / 2 - 8, y + 3.5, tag, "dg-tag-t"));
      }
      return { cx: x + w / 2, top: y, bottom: y + h, h };
    }
    // Orthogonal connector from (x1,y1) down to (x2,y2).
    function link(x1, y1, x2, y2) {
      if (Math.abs(x1 - x2) < 0.5) { out.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2 - 1}" class="dg-edge" ${A}/>`); return; }
      const ym = y1 + (y2 - y1) / 2;
      out.push(`<path d="M${x1},${y1} V${ym} H${x2} V${y2 - 1}" class="dg-edge" fill="none" ${A}/>`);
    }
    // Lays out a vertical path of steps centred on cx; `from` is a list of attachment points.
    function path(steps, cx, w, y, from) {
      let points = from;
      for (const st of steps) {
        const items = st.row || [st];
        const iw = (w - ROWGAP * (items.length - 1)) / items.length;
        const h = Math.max(...items.map((it) => (it.s ? BOX_HS : BOX_H)));
        const top = points.length ? y + GAP : y;
        const geo = items.map((it, i) => {
          const g = box(it, cx - w / 2 + i * (iw + ROWGAP), top, iw);
          return g;
        });
        if (points.length) {
          if (points.length === 1) geo.forEach((g) => link(points[0].x, points[0].y, g.cx, g.top));
          else if (points.length === geo.length) points.forEach((p, i) => link(p.x, p.y, geo[i].cx, geo[i].top));
          else points.forEach((p) => link(p.x, p.y, cx, top));
        }
        points = geo.map((g) => ({ x: g.cx, y: g.bottom }));
        // multiple boxes stacked in a row with uneven heights: attach from the row's bottom line
        if (geo.length > 1) points = geo.map((g) => ({ x: g.cx, y: top + h }));
        y = top + h;
      }
      return { y, points };
    }
    // A branch: tap off the stream, run the steps, merge back with a bypass on the left.
    function branch(br, cx, w, y, from, bypassX) {
      const tapY = y + 12;
      link(from[0].x, from[0].y, cx, tapY);
      out.push(`<circle cx="${cx}" cy="${tapY}" r="3" class="dg-dot"/>`);
      if (br.title) out.push(t(cx + 10, tapY + 4, br.title, "dg-title", "start"));
      const p = path(br.steps, cx, w, tapY, [{ x: cx, y: tapY }]);
      const cy = p.y + GAP + R;
      p.points.forEach((pt) => link(pt.x, pt.y, cx, cy - R));
      out.push(`<circle cx="${cx}" cy="${cy}" r="${R}" class="dg-merge${br.merge.n ? " dg-novel" : ""}"/>`);
      out.push(`<line x1="${cx - 5}" y1="${cy}" x2="${cx + 5}" y2="${cy}" class="dg-plus"/><line x1="${cx}" y1="${cy - 5}" x2="${cx}" y2="${cy + 5}" class="dg-plus"/>`);
      out.push(`<path d="M${cx},${tapY} H${bypassX} V${cy} H${cx - R - 1}" class="dg-bypass" fill="none" ${A}/>`);
      out.push(t(cx + R + 8, cy - 1, br.merge.l, "dg-m", "start"));
      if (br.merge.s) out.push(t(cx + R + 8, cy + 12, br.merge.s, "dg-s", "start"));
      return { y: cy + R, points: [{ x: cx, y: cy + R }] };
    }

    const cx = W / 2 + 30, w = 460, bypassX = cx - w / 2 - 26;
    let y = 16;
    let cur = path(D.inputs, cx, w, y, []);
    const frameTop = cur.y + GAP - 6;
    const blockStart = out.length;
    y = frameTop + 30;
    // entry into the frame
    let pts = cur.points;
    if (D.block.branches) {
      // join multiple input boxes into the stream first
      const joinY = frameTop + 18;
      pts.forEach((p) => link(p.x, p.y, cx, joinY));
      out.push(`<circle cx="${cx}" cy="${joinY}" r="3" class="dg-dot"/>`);
      let from = [{ x: cx, y: joinY }];
      y = joinY + 6;
      for (const br of D.block.branches) {
        const r = branch(br, cx, w, y + 8, from, bypassX);
        from = r.points; y = r.y;
      }
      cur = { y, points: from };
    } else {
      const n = D.block.variants.length, colGap = 22;
      const colW = (W - 48 - colGap * (n - 1)) / n;
      const joinY = frameTop + 18;
      const hub = { x: W / 2, y: joinY };
      pts.forEach((p) => link(p.x, p.y, hub.x, joinY));
      out.push(`<circle cx="${hub.x}" cy="${joinY}" r="3" class="dg-dot"/>`);
      let maxY = 0; const ends = [];
      D.block.variants.forEach((v, i) => {
        const vx = 24 + i * (colW + colGap) + 14 + (colW - 14) / 2;
        const vw = colW - 14;
        const titleY = joinY + 38;
        out.push(t(24 + i * (colW + colGap) + 14, titleY, v.title, "dg-title", "start"));
        const r = branch({ ...v, title: null }, vx, vw, titleY + 4, [hub], vx - vw / 2 - 9);
        ends.push(r.points[0]); maxY = Math.max(maxY, r.y);
      });
      const outY = maxY + 20;
      ends.forEach((e) => { out.push(`<line x1="${e.x}" y1="${e.y}" x2="${e.x}" y2="${outY}" class="dg-edge"/>`); });
      out.push(`<path d="M${ends[0].x},${outY} H${ends[ends.length - 1].x}" class="dg-edge" fill="none"/>`);
      out.push(`<circle cx="${W / 2}" cy="${outY}" r="3" class="dg-dot"/>`);
      cur = { y: outY, points: [{ x: W / 2, y: outY }] };
    }
    const frameBottom = cur.y + (D.block.note ? 30 : 14);
    // frame drawn behind the block content
    const label = `${D.block.title} ${D.block.repeat}`;
    out.splice(blockStart, 0,
      `<rect x="10" y="${frameTop}" width="${W - 20}" height="${frameBottom - frameTop}" rx="8" class="dg-frame"/>`,
      t(W - 22, frameTop + 18, label, "dg-repeat", "end"),
      t(22, frameTop + 18, D.block.stream, "dg-stream", "start"));
    let yb = frameBottom;
    if (D.block.note) { out.splice(blockStart + 3, 0, t(22, frameBottom - 10, D.block.note, "dg-s", "start", cx - 40)); }
    const o = path(D.outputs, cx, w, yb + 6, [{ x: cur.points[0].x, y: frameBottom }]);
    const H = o.y + 16;
    const novelCount = JSON.stringify(D).split('"n":true').length - 1;
    const chgCount = JSON.stringify(D).split('"c":"').length - 1;
    const chgKey = chgCount && D.base ? ` <span class="dg-key"><span class="dg-swatch dg-swatch-chg"></span>Tagged (${chgCount}): new or changed from ${esc(D.base)}.</span>` : "";
    return `<figure class="dg">
      <div class="dg-scroll"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(D.caption)}" class="dg-svg">
        <defs><marker id="${aid}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="dg-head"/></marker></defs>
        ${out.join("\n")}
      </svg></div>
      <figcaption>${esc(D.caption)} <span class="dg-key"><span class="dg-swatch"></span>Highlighted (${novelCount}): departs from a standard Llama-style block.</span>${chgKey} Built from the published model code${src(D.s)}</figcaption>
    </figure>`;
  }

  /* ---------- KV cache ---------- */
  function kvFor(m, ctx) {
    const k = m.kv;
    if (!k) return null;
    if (k.perTokenBytes) {
      // Published per-token size in the model's native cache precision (e.g. FP4 latent KV).
      const fixedOnly = k.fixedBytes || 0;
      return { growing: k.perTokenBytes * ctx, fixed: fixedOnly, total: k.perTokenBytes * ctx + fixedOnly, perTok: k.perTokenBytes };
    }
    const perLayerTok = 2 * k.kvHeads * k.headDim * 2;
    const swaPerLayerTok = 2 * (k.swaKvHeads || k.kvHeads) * k.headDim * 2;
    const growing = k.globalLayers * perLayerTok * ctx;
    const fixed = k.swaLayers * swaPerLayerTok * Math.min(k.window, ctx) + k.stateBytes;
    return { growing, fixed, total: growing + fixed, perTok: k.globalLayers * perLayerTok };
  }
  // Models whose context stops short of the chart's length are drawn at their maximum, not past it.
  const ctxMax = (m) => {
    const t = m.contextShort.split(" ")[0];
    return parseFloat(t) * (t.endsWith("M") ? 1048576 : 1024);
  };
  const ctxFor = (m) => Math.min(kvCtx, ctxMax(m));
  const capTag = (m, c, full) => (c < full ? `<small data-tip="Context is capped at ${esc(m.contextShort.split(" ")[0])}">@${esc(m.contextShort.split(" ")[0])}</small>` : "");
  function kvBars(models, byTier = false) {
    const missing = models.filter((m) => !m.kv);
    models = models.filter((m) => m.kv);
    const max = Math.max(...models.map((m) => kvFor(m, ctxFor(m)).total));
    const ctxLabel = kvCtx === 1048576 ? "1M" : "128K";
    const bar = (m) => {
        const c = ctxFor(m);
        const d = kvFor(m, c);
        const fixedName = m.kv.stateBytes ? m.kv.stateLabel : "SWA ring buffers";
        const tip = `${m.name} at ${ctxLabel}: ${fmtBytes(d.growing)} global KV + ${fmtBytes(d.fixed)} ${fixedName}`;
        return `<div class="hbar" data-tip="${esc(tip)}"><span>${esc(shortName(m))}</span>
          <div class="track"><div class="fill"><span style="width:${((d.growing / max) * 100).toFixed(2)}%"></span>${d.fixed ? `<span class="fixed" style="width:${Math.max((d.fixed / max) * 100, 0.4).toFixed(2)}%"></span>` : ""}</div></div>
          <span class="val">${fmtBytes(d.total)}${capTag(m, c, kvCtx)}</span></div>`;
      };
    const rows = byTier
      ? tiered(models).map((g) => `<h3 class="tier-h">${tierHead(g)}</h3>${g.models.map(bar).join("")}`).join("")
      : models.map(bar).join("");
    const gap = missing.length ? `<p class="chart-note">Not shown: ${missing.map((m) => esc(m.name)).join(", ")} (attention layout not published).</p>` : "";
    return `<div class="kv-top">
        <div class="legend-row tight"><span class="lg"><span class="swatch" style="background:var(--accent)"></span>Grows with context</span><span class="lg"><span class="swatch" style="background:var(--bar)"></span>Fixed per sequence</span></div>
        <div class="seg" role="group" aria-label="Context length">
          <button type="button" data-kv="131072" aria-pressed="${kvCtx === 131072}">128K</button>
          <button type="button" data-kv="1048576" aria-pressed="${kvCtx === 1048576}">1M</button>
        </div></div>${rows}${gap}`;
  }
  function kvCard(m) {
    if (!m.kv) return `<div class="panel pad"><h3>Memory per sequence</h3><p class="chart-note">Not computable yet: the KV heads, head size and local/global split are not published.</p></div>`;
    const cMax = Math.min(1048576, ctxMax(m));
    const a = kvFor(m, Math.min(131072, cMax)), b = kvFor(m, cMax);
    const maxLabel = m.contextShort.split(" ")[0];
    const fixedName = m.kv.stateBytes ? m.kv.stateLabel : m.kv.swaLayers ? `SWA ring (${m.kv.swaLayers} layers × ${m.kv.window} tokens)` : "none";
    return `<div class="panel pad">
      <h3>Memory per sequence <span class="src src-D" data-tip="${esc(KINDS.D.long)}">D</span></h3>
      <div class="statgrid">
        <div><span class="n">${fmtBytes(a.perTok)}</span><span class="l">${m.kv.perTokLabel ? esc(m.kv.perTokLabel) : `KV per token (${m.kv.globalLayers} global layers)`}</span></div>
        <div><span class="n">${fmtBytes(a.fixed)}</span><span class="l">Fixed state: ${esc(m.kv.fixedLabel || fixedName)}</span></div>
        <div><span class="n">${fmtBytes(a.total)}</span><span class="l">Total at ${cMax < 131072 ? esc(maxLabel) : "128K"}</span></div>
        <div><span class="n">${fmtBytes(b.total)}</span><span class="l">Total at ${esc(maxLabel)}${cMax < 1048576 ? " (max context)" : ""}</span></div>
      </div>
      <p class="chart-note">${m.kv.note ? esc(m.kv.note) : "BF16 values. FP8 KV halves the context-dependent part."}</p>
    </div>`;
  }

  /* ---------- Model families ----------
   * A family released as one suite (e.g. Olmicro) gets one page. The page's specs, diagram and
   * memory card describe the size named by `hl`; this table gives every size side by side.
   * T = { head, cols, hl, rows: [{ g?, k, v: [...], s?, note? }], note?, s? } */
  function sizeTable(T) {
    const n = T.cols.length;
    const hl = (i) => (i === T.hl ? " hl" : "");
    let group = null, body = "";
    for (const r of T.rows) {
      if (r.g && r.g !== group) { group = r.g; body += `<tr class="group"><th colspan="${n + 1}" scope="colgroup">${esc(group)}</th></tr>`; }
      body += `<tr><th scope="row">${esc(r.k)}${r.s ? src(r.s) : ""}${r.note ? `<span class="sz-note">${esc(r.note)}</span>` : ""}</th>${r.v
        .map((v, i) => `<td class="num${hl(i)}">${v == null || v === "" ? `<span class="dash">—</span>` : esc(String(v))}</td>`)
        .join("")}</tr>`;
    }
    return `<div class="scroll"><table class="grid sizes"><thead><tr><th scope="col">${esc(T.head || "")}</th>${T.cols
      .map((c, i) => `<th scope="col" class="num${hl(i)}">${esc(c)}</th>`)
      .join("")}</tr></thead><tbody>${body}</tbody></table></div>${T.note ? `<p class="chart-note">${esc(T.note)}${T.s ? src(T.s) : ""}</p>` : ""}`;
  }
  const phaseTables = (p) => (p.tables || []).map((t) => `<div class="subhead"><h4>${esc(t.title)}${t.s ? src(t.s) : ""}</h4>${sizeTable({ ...t, s: "" })}</div>`).join("");

  /* ---------- Spec sheet ---------- */
  function specTable(models) {
    let html = `<table class="grid spec"><thead><tr><th scope="col">Property</th>${models.map((m) => `<th scope="col">${esc(m.name)}</th>`).join("")}</tr></thead><tbody>`;
    let group = null;
    for (const row of window.SPEC_ROWS) {
      if (row.group !== group) {
        group = row.group;
        html += `<tr class="group"><th colspan="${models.length + 1}" scope="colgroup">${esc(group)}</th></tr>`;
      }
      html += `<tr><th scope="row">${esc(row.label)}</th>${models
        .map((m) => {
          const c = m.specs[row.key];
          return !c || c.v === "—" ? `<td><span class="dash">—</span></td>` : `<td>${esc(c.v)}${src(c.s)}</td>`;
        })
        .join("")}</tr>`;
    }
    return `<div class="panel scroll">${html}</tbody></table></div>`;
  }

  function paramBlock(m) {
    if (!m.paramBreakdown) return "";
    const pb = m.paramBreakdown;
    const max = Math.max(...pb.parts.map((p) => p.b));
    return `<div class="panel pad"><h3>Where the parameters are${src(pb.s)}</h3><div class="mix">${pb.parts
      .map((p) => `<div class="mix-row"><span class="ml">${esc(p.label)}</span><span class="mv">${p.b}B</span><span class="mb"><span style="width:${Math.max((p.b / max) * 100, 0.6).toFixed(2)}%"></span></span></div>`)
      .join("")}</div><p class="chart-note">${esc(pb.note)}</p></div>`;
  }

  /* ---------- Training phases ---------- */
  function stagesBlock(stages, seq) {
    if (!stages || !stages.length) return "";
    const max = Math.max(...stages.map((s) => s.tokensB || 0));
    return `<div class="subhead"><h4>Stages</h4><div class="stages ${seq ? "stage-seq" : ""}">${stages
      .map((s) => {
        const bar = s.tokensB && max ? `<span class="sb"><span style="width:${Math.max((s.tokensB / max) * 100, 0.8).toFixed(2)}%"></span></span>` : "";
        return `<div class="stage"><span class="sn">${esc(s.name)}</span><span class="st">${esc(s.tokens)}</span>${bar}<span class="sd">${esc(s.detail)}${src(s.s)}</span></div>`;
      })
      .join("")}</div></div>`;
  }
  function mixesBlock(mixes) {
    if (!mixes || !mixes.length) return "";
    return mixes
      .map((mx) => {
        if (mx.list) return `<div class="subhead"><h4>${esc(mx.title)}${src(mx.s)}</h4><ul class="mix-list">${mx.list.map((li) => `<li>${li}</li>`).join("")}</ul></div>`;
        const unit = mx.unit || "%";
        const max = Math.max(...mx.parts.map((p) => p.pct));
        return `<div class="subhead"><h4>${esc(mx.title)}${src(mx.s)}</h4><div class="mix">${mx.parts
          .map((p) => `<div class="mix-row"><span class="ml">${esc(p.label)}</span><span class="mv">${p.pct}${unit === "%" ? "%" : ""}</span><span class="mb"><span style="width:${((p.pct / (unit === "%" ? 100 : max)) * 100).toFixed(2)}%"></span></span></div>`)
          .join("")}</div>${unit !== "%" ? `<p class="chart-note">Values in ${esc(unit)}.</p>` : ""}</div>`;
      })
      .join("");
  }
  function methodsBlock(methods, wide) {
    if (!methods || !methods.length) return "";
    return `<div class="subhead"><h4>Methods</h4><div class="methods ${wide ? "methods-grid" : ""}">${methods
      .map((x) => `<div class="method"><div class="mn">${esc(x.name)}${src(x.s)}</div><div class="mt">${x.t}</div></div>`)
      .join("")}</div></div>`;
  }
  const notesBlock = (notes) => (notes && notes.length ? `<div class="subhead"><h4>Notes</h4>${facts(notes)}</div>` : "");
  const phaseLabel = { pretrain: "Pretrain", sft: "SFT", rl: "RL" };

  // Full-width layout for one model: facts and stages on the left, mixes and notes on the right.
  function phaseOne(m, key) {
    const p = m[key];
    const st = m.disclosure[key];
    const left = [kvList(p.stats), stagesBlock(p.stages, key === "pretrain")].join("");
    const right = [mixesBlock(p.mixes), notesBlock(p.notes)].join("");
    const nothing = !p.stages?.length && !p.mixes?.length && !p.methods?.length;
    return `<div class="panel pad phase">
      <div class="phase-head">${pill(st, phaseLabel[key])}<p class="headline">${esc(p.headline)}</p></div>
      <div class="two">
        <div class="stackv">${left}${nothing && st === "none" ? `<p class="empty-state">No stage breakdown or data mix is published for this phase.</p>` : ""}</div>
        <div class="stackv">${right}</div>
      </div>
      ${methodsBlock(p.methods, true)}${phaseTables(p)}
    </div>`;
  }
  // Column layout for comparing two models.
  function phaseCol(m, key) {
    const p = m[key];
    const st = m.disclosure[key];
    return `<article class="panel col">
      <div class="col-head"><h3>${esc(m.name)}</h3><div class="disc">${pill(st, phaseLabel[key])}</div></div>
      <p class="headline">${esc(p.headline)}</p>
      ${kvList(p.stats)}${stagesBlock(p.stages, key === "pretrain")}${mixesBlock(p.mixes)}${methodsBlock(p.methods, false)}${notesBlock(p.notes)}
    </article>`;
  }

  /* ---------- Benchmarks ---------- */
  function benchOne(m) {
    const rows = BENCH.filter((b) => b.scores[m.id]);
    let html = "", group = null;
    for (const b of rows) {
      if (b.cat !== group) {
        if (group) html += `</div>`;
        group = b.cat;
        html += `<h4 class="bgroup">${esc(group)}</h4><div class="blist">`;
      }
      const s = b.scores[m.id];
      const val = b.unit === "elo" ? Math.round(s.v).toLocaleString("en-US") : s.v;
      const bar = b.unit === "%" ? `<span class="sbar"><span style="width:${Math.min(100, Math.max(s.v, 0.5)).toFixed(2)}%"></span></span>` : `<span class="sbar none"></span>`;
      html += `<div class="brow"><span class="bn">${esc(b.name)}${b.unit === "elo" ? " " : ""}</span>${bar}<span class="bv">${val}</span><span class="bnote">${s.n ? esc(s.n) : ""}</span></div>`;
    }
    if (group) html += `</div>`;
    const base = m.baseBench ? modelBaseTable(m.baseBench) : window.BASE_BENCHMARKS.models.includes(m.id) ? baseTable([m.id]) : "";
    const safety = window.SAFETY.find((x) => x.id === m.id);
    const safetyBlock = safety ? `<div class="panel pad" style="margin-top:1rem"><h4>Safety</h4><p class="mt0">${esc(safety.t)}${src(safety.s)}</p></div>` : "";
    // A base-only release (no post-trained scores) leads with its base table.
    if (!rows.length && base) return `<p class="chart-note">${esc(m.benchSource.t)}${src(m.benchSource.s)}</p><div class="panel scroll">${base}</div>${safetyBlock}`;
    return `<div class="panel pad">
      <p class="chart-note">${esc(m.benchSource.t)}${src(m.benchSource.s)}</p>
      ${html}</div>
      ${base ? `<details class="more"><summary>Base model, before post-training</summary><div class="panel scroll">${base}</div></details>` : ""}
      ${safetyBlock}`;
  }

  let benchShared = true;
  function benchTwo(a, b) {
    const rows = BENCH.filter((r) => {
      const n = [a, b].filter((m) => r.scores[m.id]).length;
      return benchShared ? n === 2 : n > 0;
    });
    let html = `<table class="grid bench"><colgroup><col style="width:34%"><col><col><col style="width:12%"></colgroup>
      <thead><tr><th scope="col">Benchmark</th><th scope="col">${esc(a.name)}</th><th scope="col">${esc(b.name)}</th><th scope="col">A − B</th></tr></thead><tbody>`;
    let group = null;
    for (const r of rows) {
      if (r.cat !== group) { group = r.cat; html += `<tr class="group"><th colspan="4" scope="colgroup">${esc(group)}</th></tr>`; }
      const sa = r.scores[a.id], sb = r.scores[b.id];
      const comparable = r.cmp !== false && sa && sb;
      const cell = (s, other) => {
        if (!s) return `<td><span class="nc">—</span></td>`;
        const best = comparable && s.v > other.v;
        const val = r.unit === "elo" ? Math.round(s.v).toLocaleString("en-US") : s.v;
        const bar = r.unit === "%" ? `<span class="sbar"><span style="width:${Math.min(100, Math.max(s.v, 0.5)).toFixed(2)}%"></span></span>` : "";
        return `<td><div class="score${best ? " best" : ""}"><span class="sv">${val}</span>${bar}${s.n ? `<span class="sn">${esc(s.n)}</span>` : ""}</div></td>`;
      };
      const delta = comparable ? (sa.v - sb.v) : null;
      const dtxt = delta === null ? (sa && sb ? `<span class="flag">settings differ</span>` : "") : `<span class="delta ${delta > 0 ? "pos" : delta < 0 ? "neg" : ""}">${delta > 0 ? "+" : ""}${(Math.round(delta * 100) / 100).toLocaleString("en-US")}</span>`;
      html += `<tr><th scope="row">${esc(r.name)}</th>${cell(sa, sb)}${cell(sb, sa)}<td>${dtxt}</td></tr>`;
    }
    if (!rows.length) html += `<tr><td colspan="4">These two models report no benchmark in common. Turn off “Only shared benchmarks” to see all rows.</td></tr>`;
    html += `</tbody></table>`;
    return `<div class="bench-controls"><label for="bench-shared"><input type="checkbox" id="bench-shared" ${benchShared ? "checked" : ""}> Only shared benchmarks</label></div>
      <div class="panel scroll">${html}</div>
      <p class="chart-note" style="margin-top:0.75rem">${esc(a.name)}: ${esc(a.benchSource.t)}${src(a.benchSource.s)}<br>${esc(b.name)}: ${esc(b.benchSource.t)}${src(b.benchSource.s)}</p>`;
  }

  /* A model's own base-model table (m.baseBench): its lab's comparison, with
     the lab's baselines as extra columns. rows: { cat?, k, set, v: [...], fromOwn: [col idx] }. */
  function modelBaseTable(B) {
    let group = null, html = "";
    for (const r of B.rows) {
      if (r.cat && r.cat !== group) { group = r.cat; html += `<tr class="group"><th colspan="${B.cols.length + 2}" scope="colgroup">${esc(group)}</th></tr>`; }
      const nums = r.v.filter((v) => typeof v === "number");
      const best = nums.length > 1 ? (B.lower ? Math.min : Math.max)(...nums) : null;
      html += `<tr><th scope="row">${esc(r.k)}</th><td class="bset">${esc(r.set || "")}</td>${r.v.map((v, i) => typeof v !== "number" ? `<td><span class="nc">—</span></td>`
        : `<td><div class="score${v === best ? " best" : ""}"><span class="sv">${B.digits != null ? v.toFixed(B.digits) : v}${(r.fromOwn || []).includes(i) ? "†" : ""}</span>${B.bars === false ? "" : `<span class="sbar"><span style="width:${Math.min(100, Math.max(v, 0.5)).toFixed(2)}%"></span></span>`}</div></td>`).join("")}</tr>`;
    }
    // Wide tables (many baselines) scroll inside their panel instead of squeezing the columns.
    const minW = B.cols.length > 5 ? ` style="min-width:${14 + B.cols.length * 6}rem"` : "";
    return `<table class="grid bench"${minW}><thead><tr><th scope="col">Benchmark</th><th scope="col">Setting</th>${B.cols.map((c, i) => `<th scope="col">${esc(c)}${B.sizes ? `<span class="bsize">${esc(B.sizes[i])}</span>` : ""}</th>`).join("")}</tr></thead><tbody>${html}</tbody></table>
      <p class="chart-note pad">${esc(B.t)}${src(B.s)}</p>`;
  }

  function baseTable(ids) {
    const B = window.BASE_BENCHMARKS;
    const idx = ids.map((id) => B.models.indexOf(id));
    return `<table class="grid bench"><thead><tr><th scope="col">Benchmark</th>${ids.map((id) => `<th scope="col">${esc(byId(id).name)} Base</th>`).join("")}</tr></thead><tbody>${B.rows
      .map((r) => `<tr><th scope="row">${esc(r[0])}</th>${idx.map((i) => `<td><div class="score"><span class="sv">${r[i + 1]}</span><span class="sbar"><span style="width:${r[i + 1]}%"></span></span></div></td>`).join("")}</tr>`)
      .join("")}</tbody></table>`;
  }

  /* ---------- Sources ---------- */
  function sourcesBlock(m) {
    const groups = PRIORITY.map((k) => ({ k, docs: m.docs.filter((d) => d.kind === k) })).filter((g) => g.docs.length);
    return groups
      .map((g) => `<div class="subhead"><h4>${src(g.k)} ${esc(KINDS[g.k].long)}</h4><ul class="srclist">${g.docs
        .map((d) => `<li><a href="${esc(d.url)}" target="_blank" rel="noopener">${esc(d.label)}</a></li>`)
        .join("")}</ul></div>`)
      .join("");
  }

  /* ---------- Hero ---------- */
  function heroFacts(m) {
    const ps = primarySource(m);
    return `<dl class="kv">
      <dt>Released</dt><dd>${esc(m.released)}</dd>
      <dt>I/O</dt><dd>${esc(m.modalitiesShort)}</dd>
      <dt>License</dt><dd>${esc(m.license)}</dd>
      <dt>Primary source</dt><dd>${esc(ps.t)}${src(ps.s)}</dd>
    </dl>
    <div class="disc">${pill(m.disclosure.arch, "Arch")}${pill(m.disclosure.pretrain, "Pretrain")}${pill(m.disclosure.sft, "SFT")}${pill(m.disclosure.rl, "RL")}</div>`;
  }
  const bigNums = (m) => {
    const F = (m.family && m.family.big) || {};
    return `<div class="bignums">
      <div class="bignum"><span class="n">${esc(F.total || m.params.total)}</span><span class="l">${F.total ? "Params, " + m.family.cols.length + " sizes" : "Total params"}</span></div>
      <div class="bignum"><span class="n">${esc(F.active || m.params.active)}</span><span class="l">Active</span></div>
      <div class="bignum"><span class="n">${esc(F.layers || String(m.layers.length || "n/d"))}</span><span class="l">Layers</span></div>
      <div class="bignum"><span class="n">${esc(m.contextShort.split(" ")[0])}</span><span class="l">Context</span></div>
    </div>`;
  };

  /* ---------- Views ---------- */
  function viewOne(m) {
    const maxDepth = m.layers.length || 1;
    const noLayers = !m.layers.length;
    return [
      sec("sec-overview", esc(m.name), "", `<div class="panel pad hero">
          <div class="hero-main"><p class="org">${esc(m.org)}</p>${bigNums(m)}<p class="tagline">${esc(m.tagline)}</p></div>
          <div class="hero-side">${heroFacts(m)}</div>
        </div>${keyRefs(m)}`),
      sec("sec-architecture", "Architecture", noLayers ? "The layer count and widths are not published, so this section shows the published design and the spec sheet only." : `Each column of the strip is one layer${m.layers.some((l) => l.mixer === "attn") ? "" : " from config.json"}: token mixer on top, FFN below. Hover a cell for its index.`,
        `${refsLine(m, "arch")}${m.family ? `<h3 class="mini first">${esc(m.family.title || "Sizes")}</h3><div class="panel pad">${sizeTable(m.family)}</div>` : ""}${window.STACKS && window.STACKS[m.id] ? `<h3 class="mini${m.family ? "" : " first"}">Layer stack</h3><div class="panel pad">${stackFigure(m)}</div><h3 class="mini">One layer</h3>` : window.DIAGRAMS[m.id] ? `<h3 class="mini${m.family ? "" : " first"}">Block diagram</h3>` : ""}${window.DIAGRAMS[m.id] ? `<div class="panel pad">${diagramFigure(m)}</div>` : ""}
         <h3 class="mini${window.DIAGRAMS[m.id] ? "" : " first"}">Layer layout</h3><div class="panel pad">${noLayers ? "" : layerLegend([m])}${strip(m, maxDepth)}<p class="strip-note">${esc(m.layersNote)}</p></div>
         <div class="arch-grid">
           <div class="arch-main"><h3 class="mini">Spec sheet</h3>${specTable([m])}</div>
           <div class="arch-side">${kvCard(m)}${paramBlock(m)}
             <div class="panel pad"><h3>What is distinctive</h3>${facts(m.highlights)}</div></div>
         </div>`),
      sec("sec-pretrain", "Pretraining", "Token budgets per stage (bars to scale within the model) and published data mixes.", refsLine(m, "pretrain") + phaseOne(m, "pretrain")),
      sec("sec-sft", "Fine-tuning", "Supervised stages, data sources and teacher models.", refsLine(m, "sft") + phaseOne(m, "sft")),
      sec("sec-rl", "Reinforcement learning", "Scale, environments, algorithms and new methods.", refsLine(m, "rl") + phaseOne(m, "rl")),
      sec("sec-tricks", "Training tricks", "Specific choices in optimization, numerics, data, distillation and RL that the report, blog or code make explicit.", refsLine(m, "tricks") + `<div class="panel pad stackv">${tricksBlock(m, false)}</div>`),
      m.ablations && m.ablations.length ? sec("sec-ablations", "Ablations", "Controlled comparisons the lab published: one change at a time, measured on the lab's own setup.", refsLine(m, "ablations") + ablationsBlock(m)) : "",
      sec("sec-bench", "Benchmarks", BENCH.some((b) => b.scores[m.id]) ? "Post-trained scores with the evaluation setting next to each number." : "Base-model scores: no post-trained model was released.", refsLine(m, "bench") + benchOne(m)),
      sec("sec-sources", "Sources", "Grouped in priority order. Each fact on this page cites the highest group that states it.", `<div class="panel pad srcgrid">${sourcesBlock(m)}</div>`),
    ].join("");
  }

  function viewTwo(a, b) {
    const ms = [a, b];
    const maxDepth = Math.max(a.layers.length, b.layers.length);
    const heroCol = (m, tag) => `<article class="panel col"><div class="col-head"><span class="abtag">${tag}</span><h3>${esc(m.name)}</h3><span class="org">${esc(m.org)}</span></div>${bigNums(m)}<p class="tagline sm">${esc(m.tagline)}</p>${heroFacts(m)}</article>`;
    const pc = (key) => `<div class="cols" style="--n:2">${phaseCol(a, key)}${phaseCol(b, key)}</div>`;
    const refs2 = (key) => `<div class="cols refs2" style="--n:2">${ms.map((m) => `<div>${refsLine(m, key)}</div>`).join("")}</div>`;
    return [
      sec("sec-overview", `${esc(shortName(a))} <span class="vs">vs</span> ${esc(shortName(b))}`, "", `<div class="cols" style="--n:2">${heroCol(a, "A")}${heroCol(b, "B")}</div><div class="cols" style="--n:2">${keyRefs(a)}${keyRefs(b)}</div>`),
      sec("sec-architecture", "Architecture", "Strips are drawn to the same depth scale. Each column is one layer: token mixer on top, FFN below.",
        `${refs2("arch")}<div class="panel pad stacks">${layerLegend(ms)}${ms
          .map((m) => `<div class="stack-row"><div class="stack-label"><div class="name">${esc(m.name)}</div><div class="meta">${esc(layerSummary(m))}</div></div><div class="strip-wrap">${strip(m, maxDepth)}<p class="strip-note">${esc(m.layersNote)}</p></div></div>`)
          .join("")}</div>
         <h3 class="mini">Block diagrams</h3>
         <div class="cols" style="--n:2">${ms.map((m) => `<article class="panel col"><h3>${esc(m.name)}</h3>${stackFigure(m)}${diagramFigure(m) || `<p class="chart-note">No block diagram: the model code is not published yet.</p>`}</article>`).join("")}</div>
         <h3 class="mini">Spec sheet</h3>${specTable(ms)}
         <h3 class="mini">Memory per sequence (BF16, derived)</h3><div class="panel pad kv-chart" id="kv-chart">${kvBars(ms)}</div>
         <h3 class="mini">What is distinctive</h3>
         <div class="cols" style="--n:2">${ms.map((m) => `<article class="panel col"><h3>${esc(m.name)}</h3>${facts(m.highlights)}${m.paramBreakdown ? paramBlock(m).replace('class="panel pad"', 'class="subpanel"') : ""}</article>`).join("")}</div>`),
      sec("sec-pretrain", "Pretraining", "Token budgets per stage, with bars scaled within each model.", refs2("pretrain") + pc("pretrain")),
      sec("sec-sft", "Fine-tuning", "", refs2("sft") + pc("sft")),
      sec("sec-rl", "Reinforcement learning", "", refs2("rl") + pc("rl")),
      sec("sec-tricks", "Training tricks", "", refs2("tricks") + `<div class="cols" style="--n:2">${ms.map((m) => `<article class="panel col"><h3>${esc(m.name)}</h3>${tricksBlock(m, true)}</article>`).join("")}</div>`),
      ms.some((m) => m.ablations && m.ablations.length) ? sec("sec-ablations", "Ablations", "Controlled comparisons each lab published, on its own setup.", ms.map((m) => m.ablations && m.ablations.length ? `<h3 class="mini first">${esc(m.name)}</h3>${refsLine(m, "ablations")}${ablationsBlock(m)}` : `<h3 class="mini first">${esc(m.name)}</h3><p class="chart-note">No published ablations recorded.</p>`).join("")) : "",
      sec("sec-bench", "Benchmarks", "Scores as each lab reported them; harnesses often differ or are unspecified, so read gaps as indicative. ▲ marks the higher reported score. Rows marked settings differ use different protocols (for example with vs without tools), so no winner is shown.", `<div id="bench-two">${benchTwo(a, b)}</div>`),
      sec("sec-sources", "Sources", "Grouped in priority order.", `<div class="cols" style="--n:2">${ms.map((m) => `<article class="panel col"><h3>${esc(m.name)}</h3>${sourcesBlock(m)}</article>`).join("")}</div>`),
    ].join("");
  }

  /* ---------- Home: the field at a glance ---------- */
  const HEAT_ROWS = [
    "Terminal-Bench 2.1", "SWE-bench Verified", "SWE-bench Pro", "DeepSWE v1.1", "Toolathlon-Verified",
    "τ³-Bench Banking", "GDPval-AA v2 (Elo)", "BrowseComp", "MCP-Atlas", "Agents' Last Exam",
    "GPQA Diamond", "HLE, text, no tools", "HLE, with tools", "SciCode", "CritPt", "AIME 2026",
    "AA-LCR", "IFBench", "MMMU-Pro",
  ];
  let homeSort = { key: "date", dir: -1 };

  const parseParams = (t) => {
    const n = parseFloat(t);
    return /T/i.test(t) ? n * 1000 : n;
  };
  const sortVal = (m, key) => {
    if (key === "date") return m.glance.date;
    if (key === "total") return parseParams(m.params.total);
    if (key === "active") return parseParams(m.params.active);
    if (key === "layers") return m.layers.length || -1;
    if (key === "kv") return m.kv ? kvFor(m, Math.min(1048576, ctxMax(m))).total : -1;
    if (key === "name") return m.name.toLowerCase();
    return 0;
  };

  /* Size tiers by total parameters, used to group the home-page comparisons. */
  const TIERS = [
    { k: "t1", label: "1T and up", min: 1000 },
    { k: "t2", label: "400B to 1T", min: 400 },
    { k: "t3", label: "100B to 400B", min: 100 },
    { k: "t4", label: "Under 100B", min: 0 },
  ];
  const tierOf = (m) => TIERS.find((t) => parseParams(m.params.total) >= t.min);
  const bySize = (a, b) => parseParams(b.params.total) - parseParams(a.params.total) || parseParams(b.params.active) - parseParams(a.params.active) || a.name.localeCompare(b.name);
  /* [{ tier, models }] in tier order; empty tiers dropped. */
  const tiered = (models, cmp = bySize) => TIERS.map((t) => ({ tier: t, models: models.filter((m) => tierOf(m) === t).sort(cmp) })).filter((g) => g.models.length);
  const tierHead = (g) => `${esc(g.tier.label)}<span class="tier-n">${g.models.length} ${g.models.length === 1 ? "model" : "models"}</span>`;

  function paramsBar(m) {
    // Log scale from 1B to 3T so 3B and 2.8T are both readable.
    const lo = Math.log10(1), hi = Math.log10(3000);
    const pct = (b) => ((Math.log10(Math.max(b, 1)) - lo) / (hi - lo)) * 100;
    const tot = parseParams(m.params.total), act = parseParams(m.params.active);
    return `<div class="pbar" data-tip="${esc(m.params.total)} total, ${esc(m.params.active)} active (log scale, 1B–3T)">
      <span class="pbar-tot" style="width:${pct(tot).toFixed(1)}%"></span>
      <span class="pbar-act" style="width:${pct(act).toFixed(1)}%"></span>
    </div>
    <div class="pnum"><b>${esc(m.params.total)}</b><span>${m.params.total === m.params.active ? "dense" : esc(m.params.active) + " active"}</span></div>`;
  }

  function glanceTable() {
    const cmp = (a, b) => {
      const x = sortVal(a, homeSort.key), y = sortVal(b, homeSort.key);
      return (x > y ? 1 : x < y ? -1 : 0) * homeSort.dir || bySize(a, b);
    };
    const maxKv = Math.max(...MODELS.filter((m) => m.kv).map((m) => kvFor(m, Math.min(1048576, ctxMax(m))).total));
    const th = (key, label, cls = "") => {
      const on = homeSort.key === key;
      const arrow = on ? (homeSort.dir > 0 ? "↑" : "↓") : "";
      return `<th scope="col" class="${cls}" aria-sort="${on ? (homeSort.dir > 0 ? "ascending" : "descending") : "none"}"><button type="button" class="sortbtn" data-sort="${key}">${label}<span class="arr">${arrow}</span></button></th>`;
    };
    const reportPill = (r) => {
      const cls = r === "Report" ? "detailed" : r === "Safety report" ? "partial" : "none";
      return `<span class="pill ${cls}">${esc(r)}</span>`;
    };
    const row = (m) => {
        const c = Math.min(1048576, ctxMax(m));
        const kv = kvFor(m, c);
        return `<tr class="grow" data-open="${m.id}">
          <th scope="row"><a class="gname" href="${esc(hrefFor(m))}" data-open="${m.id}">${esc(m.name)}</a><span class="glab">${esc(m.org)}</span></th>
          <td class="num">${esc(m.glance.date)}</td>
          <td class="pcell">${paramsBar(m)}</td>
          <td class="num">${m.layers.length || "n/d"}</td>
          <td><span class="gchip">${esc(m.glance.attn)}</span></td>
          <td><span class="gchip ghost">${esc(m.glance.moe)}</span></td>
          <td class="num">${esc(m.contextShort.split(" ")[0])}</td>
          <td class="kvcell">${kv ? `<div class="kvmini"><span style="width:${Math.max((kv.total / maxKv) * 100, 1.5).toFixed(1)}%"></span></div><span class="kvnum">${fmtBytes(kv.total)}${capTag(m, c, 1048576)}</span>` : `<span class="kvnum">n/d</span>`}</td>
          <td class="num">${esc(m.glance.tokens)}</td>
          <td>${reportPill(m.glance.report)}<span class="lic">${esc(m.license.split(" (")[0])}</span></td>
        </tr>`;
      };
    const body = tiered(MODELS, cmp)
      .map((g) => `<tr class="group tier"><th colspan="10" scope="colgroup">${tierHead(g)}</th></tr>${g.models.map(row).join("")}`)
      .join("");
    return `<div class="panel scroll"><table class="grid glance-table">
      <thead><tr>${th("name", "Model")}${th("date", "Released")}${th("total", "Params")}${th("layers", "Layers")}<th scope="col">Attention</th><th scope="col">Experts</th><th scope="col">Context</th>${th("kv", "Cache @ 1M")}<th scope="col">Pretrain</th><th scope="col">Sources</th></tr></thead>
      <tbody>${body}</tbody></table></div>
      <p class="chart-note">Models are grouped by total parameters. Click a row to open the model. Click a header to sort within each group. Summaries of each model's cited spec sheet. Cache is per sequence at 1M tokens (or the model's maximum), in BF16 unless the model's memory card says otherwise. "+" tokens are added on top of an earlier base; * GLM-5's base, which GLM-5.3 inherits.</p>`;
  }

  function fingerprints() {
    const maxDepth = Math.max(...MODELS.map((m) => m.layers.length));
    return `<div class="panel pad fp">${layerLegend()}${tiered(MODELS).map((g) => `<h3 class="tier-h">${tierHead(g)}</h3>${g.models.map(
      (m) => `<div class="fp-row" data-open="${m.id}">
        <div class="fp-label"><a class="gname" href="${esc(hrefFor(m))}" data-open="${m.id}">${esc(shortName(m))}</a><span class="glab">${m.layers.length ? `${m.layers.length} layers` : "layers n/d"} · ${esc(m.glance.attn)}</span></div>
        <div class="fp-strip">${strip(m, maxDepth)}</div>
        <p class="fp-sig">${esc(m.glance.sig)}</p>
      </div>`
    ).join("")}`).join("")}</div>`;
  }

  function heatmap() {
    const rows = HEAT_ROWS.map((n) => BENCH.find((b) => b.name === n)).filter(Boolean);
    const groups = tiered(MODELS);
    const cols = groups.flatMap((g) => g.models.map((m, i) => ({ m, g, first: i === 0 })));
    const tcls = (c) => (c.first ? ' class="tier-start"' : "");
    const head = `<tr class="tier-row"><th scope="col" rowspan="2" class="hc-first">Benchmark</th>${groups.map((g, i) => `<th scope="colgroup" colspan="${g.models.length}" class="tier-cap${i ? " tier-start" : ""}"><span class="tier-lab">${tierHead(g)}</span></th>`).join("")}</tr>
      <tr>${cols.map((c) => `<th scope="col"${tcls(c)}><a class="linkbtn" href="${esc(hrefFor(c.m))}" data-open="${c.m.id}">${esc(shortName(c.m))}</a></th>`).join("")}</tr>`;
    const body = rows
      .map((b) => {
        const range = new Map(groups.map((g) => {
          const v = g.models.map((m) => b.scores[m.id]?.v).filter((x) => typeof x === "number");
          return [g.tier.k, { lo: Math.min(...v), hi: Math.max(...v), n: v.length }];
        }));
        const cells = cols.map(({ m, g, first }) => {
          const { lo, hi, n } = range.get(g.tier.k);
          const s = b.scores[m.id];
          const ts = first ? " tier-start" : "";
          if (!s) return `<td class="heat empty${ts}"><span>—</span></td>`;
          const t = hi > lo ? (s.v - lo) / (hi - lo) : 0.5;
          const pct = (10 + t * 62).toFixed(0);
          const top = s.v === hi && n > 1;
          const tip = `${m.name} · ${b.name}: ${s.v}${s.n ? " — " + s.n : ""}`;
          return `<td class="heat${t > 0.62 ? " hi" : ""}${top ? " top" : ""}${ts}" style="--h:${pct}%" data-tip="${esc(tip)}"><span>${s.v}</span></td>`;
        }).join("");
        return `<tr><th scope="row" class="hc-first">${esc(b.name)}${b.cmp === false ? `<span class="flag" data-tip="Labs used different protocols for this benchmark">≠</span>` : ""}</th>${cells}</tr>`;
      })
      .join("");
    return `<div class="panel scroll"><table class="grid heat-table" style="min-width:calc(11.5rem + ${MODELS.length} * 4.4rem)"><colgroup><col class="hc0">${MODELS.map(() => "<col>").join("")}</colgroup><thead>${head}</thead><tbody>${body}</tbody></table></div>
      <p class="chart-note">Self-reported scores. Columns are grouped by total parameters; shading is relative within each size group, and the boxed cell is the group's highest in that row. Harnesses differ between labs (rows marked ≠ differ most), so treat gaps as indicative. Hover a cell for its setting.</p>`;
  }

  function viewHome() {
    const labs = new Set(MODELS.map((m) => m.org)).size;
    const factCount = (JSON.stringify(MODELS).match(/"s":"[A-Z+]+"/g) || []).length;
    const reports = MODELS.filter((m) => m.glance.report === "Report").length;
    const key = Object.entries(KINDS).map(([k, v]) => `<dt><span class="src src-${k}">${k}</span></dt><dd>${esc(v.long)}</dd>`).join("");
    return `<section class="home-hero" id="sec-home">
        <div class="wrap hero-inner">
          <div class="hero-text">
            <h1>Frontier LLM Catalogue</h1>
            <p class="lede">The current open-weight models, read down to the config file: layer layouts, attention and routing, training stages and data, RL methods, training tricks and benchmarks. Each fact carries a mark for its source, and the lab's technical report is used first.</p>
            <p class="edition"><span><b>${MODELS.length}</b> models</span><span><b>${labs}</b> labs</span><span><b>${reports}</b> with a technical report</span><span><b>${window.BENCHMARKS.length}</b> benchmarks</span><span><b>${factCount}</b> sourced facts</span><span>Compiled 1 Dec 2026</span></p>
            <div class="hero-cta">
              <label class="sr-only" for="hero-pick">Open a model</label>
              <select id="hero-pick" class="pick-select big"><option value="" selected disabled>Open a model…</option>${modelOptions(null, null)}</select>
              <button type="button" class="btn" id="hero-compare">Compare two models</button>
            </div>
          </div>
          <aside class="hero-key" aria-labelledby="key-h">
            <h2 id="key-h">Key to source marks</h2>
            <dl>${key}</dl>
          </aside>
        </div>
      </section>
      ${sec("sec-glance", "The field at a glance", "Scale, attention design, expert layout, memory and how much each lab published.", glanceTable())}
      ${sec("sec-fingerprints", "Architecture fingerprints", "Every layer of every model, drawn to the same depth scale: token mixer on top, FFN below. Click a row to open the model.", fingerprints())}
      ${sec("sec-heat", "Benchmarks at a glance", `${HEAT_ROWS.length} benchmarks that several labs report.`, heatmap())}
      ${sec("sec-memory", "Memory per sequence", "KV cache plus fixed state for one sequence. This is what limits batch size at long context.", `<div class="panel pad kv-chart" id="kv-chart">${kvBars(MODELS, true)}</div>`)}`;
  }

  /* ---------- Controls ---------- */
  function modelOptions(sel, disabled) {
    const orgs = [...new Set(MODELS.map((m) => m.org))];
    return orgs
      .map((o) => `<optgroup label="${esc(o)}">${MODELS.filter((m) => m.org === o)
        .map((m) => `<option value="${m.id}" ${m.id === sel ? "selected" : ""} ${m.id === disabled ? "disabled" : ""}>${esc(m.name)} (${esc(m.params.total)}${m.params.active !== m.params.total ? " / " + esc(m.params.active) + " active" : " dense"})</option>`)
        .join("")}</optgroup>`)
      .join("");
  }

  function renderPicker() {
    const home = state.mode === "home";
    $("#subbar").hidden = home;
    $("#compare-pick").hidden = state.mode !== "two";
    $("#rail-title").hidden = state.mode !== "one";
    $("#nav-home").setAttribute("aria-current", home ? "page" : "false");
    $("#mode-two").setAttribute("aria-current", state.mode === "two" ? "page" : "false");
    $("#pick-one").innerHTML = `<option value="" ${state.mode !== "one" ? "selected" : ""} disabled>Open a model…</option>` + modelOptions(state.mode === "one" ? state.one : null, null);
    $("#pick-one").classList.toggle("active", state.mode === "one");
    $("#pick-a").innerHTML = modelOptions(state.a, state.b);
    $("#pick-b").innerHTML = modelOptions(state.b, state.a);
    $("#rail-title").textContent = state.mode === "one" ? byId(state.one).name : "";
  }

  function render(scrollTop, replace) {
    renderPicker();
    const v = $("#view");
    v.innerHTML = state.mode === "home" ? viewHome() : state.mode === "one" ? viewOne(byId(state.one)) : viewTwo(byId(state.a), byId(state.b));
    v.dataset.mode = state.mode;
    document.querySelectorAll("#rail-nav [data-go]").forEach((b) => { b.hidden = state.mode !== "home" && !document.getElementById(b.dataset.go); });
    document.title = state.mode === "home" ? "Frontier LLM Catalogue" : state.mode === "one" ? `${byId(state.one).name} · Frontier LLM Catalogue` : `${shortName(byId(state.a))} vs ${shortName(byId(state.b))} · Frontier LLM Catalogue`;
    writeRoute(!replace);
    if (scrollTop) window.scrollTo({ top: 0 });
  }

  function openModel(id) {
    state.mode = "one";
    state.one = id;
    if (state.one !== state.b) state.a = state.one;
    render(true);
  }
  function openCompare() {
    state.mode = "two";
    if (state.a === state.b) state.b = MODELS.find((m) => m.id !== state.a).id;
    render(true);
  }

  function bind() {
    $("#go-home").onclick = () => { state.mode = "home"; render(true); };
    $("#nav-home").onclick = () => { state.mode = "home"; render(true); };
    $("#mode-two").onclick = openCompare;
    $("#pick-one").onchange = (e) => { if (e.target.value) openModel(e.target.value); };
    $("#pick-a").onchange = (e) => { state.a = e.target.value; render(); };
    $("#pick-b").onchange = (e) => { state.b = e.target.value; render(); };
    $("#swap").onclick = () => { [state.a, state.b] = [state.b, state.a]; render(); };
    $("#rail-nav").onclick = (e) => {
      const b = e.target.closest("[data-go]");
      if (b) document.getElementById(b.dataset.go)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    };
    // Delegated handlers for controls rendered inside the view.
    const v = $("#view");
    v.addEventListener("click", (e) => {
      const k = e.target.closest("[data-kv]");
      if (k) {
        kvCtx = +k.dataset.kv;
        $("#kv-chart").innerHTML = (state.mode === "home" ? kvBars(MODELS, true) : kvBars([byId(state.a), byId(state.b)]));
        return;
      }
      const srt = e.target.closest("[data-sort]");
      if (srt) {
        const key = srt.dataset.sort;
        homeSort = { key, dir: homeSort.key === key ? -homeSort.dir : key === "name" ? 1 : -1 };
        const wrap = $("#sec-glance");
        wrap.querySelector(".scroll").outerHTML = glanceTable().split('<p class="chart-note">')[0];
        return;
      }
      if (e.target.id === "hero-compare") { openCompare(); return; }
      const o = e.target.closest("[data-open]");
      if (!o) return;
      // Model names are real links: let the browser handle new-tab and copy-link gestures.
      if (e.target.closest("a[href]") && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)) return;
      e.preventDefault();
      openModel(o.dataset.open);
    });
    v.addEventListener("change", (e) => {
      if (e.target.id === "bench-shared") { benchShared = e.target.checked; $("#bench-two").innerHTML = benchTwo(byId(state.a), byId(state.b)); }
      if (e.target.id === "hero-pick" && e.target.value) openModel(e.target.value);
    });
    window.addEventListener("hashchange", () => { readRoute(); render(true, true); });
    window.addEventListener("popstate", () => { readRoute(); render(true, true); });
  }

  function initTooltip() {
    const tip = $("#tip");
    let current = null;
    const place = (x, y) => {
      const r = tip.getBoundingClientRect();
      let left = x + 12, top = y + 14;
      if (left + r.width > innerWidth - 8) left = x - r.width - 12;
      if (top + r.height > innerHeight - 8) top = y - r.height - 12;
      tip.style.left = Math.max(8, left) + "px";
      tip.style.top = Math.max(8, top) + "px";
    };
    document.addEventListener("pointermove", (e) => {
      const t = e.target.closest && e.target.closest("[data-tip]");
      if (!t) { if (current) { tip.hidden = true; current = null; } return; }
      if (t !== current) { current = t; tip.textContent = t.dataset.tip; tip.hidden = false; }
      place(e.clientX, e.clientY);
    });
    document.addEventListener("focusin", (e) => {
      const t = e.target.closest && e.target.closest("[data-tip]");
      if (!t) return;
      const r = t.getBoundingClientRect();
      tip.textContent = t.dataset.tip; tip.hidden = false; place(r.left, r.bottom);
    });
    document.addEventListener("focusout", () => { tip.hidden = true; });
    addEventListener("scroll", () => { tip.hidden = true; current = null; }, { passive: true });
  }

  function initRail() {
    const onScroll = () => {
      const btns = [...document.querySelectorAll("#rail-nav [data-go]")];
      let on = 0;
      btns.forEach((b, i) => { const s = document.getElementById(b.dataset.go); if (s && s.getBoundingClientRect().top < 140) on = i; });
      btns.forEach((b, i) => b.classList.toggle("on", i === on));
    };
    addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  // Inside a frame (the artifact viewer) the site links can't load in place, so open them in a new tab.
  if (window.top !== window.self) document.querySelectorAll("a.ext").forEach((a) => { a.target = "_blank"; a.rel = "noopener"; });
  $("#src-legend").innerHTML =
    `<span>Source key, in priority order:</span>` +
    Object.entries(KINDS).map(([k, v]) => `<span class="lg"><span class="src src-${k}" style="margin:0">${k}</span>${esc(v.long)}</span>`).join("");

  readRoute();
  bind();
  render(false, true);
  initTooltip();
  initRail();
})();
