/* viz.js 1.1 · readiness results charts, shared by the client pages and the IFS Copperleaf Hub.
   Pure functions that return SVG or HTML strings; no dependencies, no build step. Spec: "Readiness
   benchmark visuals" (2026-12-02). Colours come from the page's CSS tokens (--ifs-*, --ink*, --paper)
   through the .vz classes injected below, never from literals in the drawing code.
   Marks: filled circle = you (area mean); open diamond = peer mean; dashed diamond + bracket = peer
   estimate with a caveat (upper bound); pips = one peer organization at that level (dist, Hub only).
   An area with no matching peer question gets no mark and no per-row text: the page says once, in
   the chart's footnote, where peer means appear, and the card shows where peers would invest next.
   Rows: { key, label, you, peer (null = none), n, focus, dist ([count at L1..L5]) }. bench:false =
   the benchmark file did not load, so every peer column and peer claim is left out. */
(function () {
  'use strict';
  const VERSION = '1.1';
  const CONTRACT = '1.0';   // the benchmarks.json shape this file reads (meta.viz_contract); dist and hub_context are optional
  const LEVELS = ['Ad hoc', 'Emerging', 'Defined', 'Integrated', 'Optimized'];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f1 = v => (Math.round(v * 10) / 10).toFixed(1);
  const clamp = v => Math.min(5, Math.max(1, v));
  const lvl = v => Math.round(clamp(v));
  let uid = 0;

  const CSS = `
:root{--vz-band:#F3EEFB;--vz-band-you:#E6D4FB}
.vz{display:block;width:100%;height:auto}
.vz text{font-family:var(--ifs-font);fill:var(--ink)}
.vz .t-lab{font-size:13px;font-weight:600;fill:var(--ifs-dark-purple)}
.vz .t-axis{font-size:11px;fill:var(--ink-2)}
.vz .t-axisn{font-size:11px;font-weight:600;fill:var(--ifs-dark-purple)}
.vz .t-val{font-size:13px;font-weight:600;fill:var(--ifs-purple)}
.vz .t-peer{font-size:12px;fill:var(--ink-2)}
.vz .t-focus{font-size:10px;font-weight:600;fill:var(--paper)}
.vz .band{fill:var(--vz-band)}
.vz .band-you{fill:var(--vz-band-you)}
.vz .axis{stroke:var(--ifs-grey-3);stroke-width:1.5;stroke-linecap:round}
.vz .tick{stroke:var(--ifs-grey-3);stroke-width:1}
.vz .link{stroke:var(--ifs-dark-purple);stroke-width:1.5;stroke-linecap:round}
.vz .you{fill:var(--ifs-purple);stroke:var(--paper);stroke-width:1.5}
.vz .peer{fill:none;stroke:var(--ifs-dark-purple);stroke-width:2;stroke-linejoin:round}
.vz .peer-weak{fill:none;stroke:var(--ifs-dark-purple);stroke-width:1.75;stroke-dasharray:3 2.5;stroke-linejoin:round}
.vz .bracket{fill:none;stroke:var(--ifs-dark-purple);stroke-width:1.25;stroke-dasharray:3 2.5;stroke-linecap:round}
.vz .pip{fill:var(--ink-2)}
.vz .focus{fill:var(--ifs-fuchsia)}
.vz-prio{font-size:14px;max-width:560px}
.vz-prio-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:3px 12px;align-items:baseline;margin-top:8px;color:var(--ink)}
.vz-prio-val{color:var(--ink-2);font-variant-numeric:tabular-nums;white-space:nowrap}
.vz-prio-track{grid-column:1/-1;display:block;height:6px;border-radius:3px;background:var(--vz-band)}
.vz-prio-bar{display:block;height:100%;border-radius:3px;background:var(--ifs-purple)}
.vz-prio .vz-prio-basis{font-size:12px;line-height:1.4;color:var(--ink-2);margin:8px 0 0}
.vz-legend{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:13px;color:var(--ink-2);margin-top:10px}
.vz-legend span{display:inline-flex;align-items:center;gap:6px}
.vz-legend svg{width:26px;height:22px;flex:none}
.vz-stacked,.vz-num{display:none}
@media(max-width:520px){.vz-full,.vz-names{display:none}.vz-stacked,.vz-num{display:block}}
.vz-table{border-collapse:collapse;width:100%;font-size:14px;margin-top:8px;font-variant-numeric:tabular-nums}
.vz-table th,.vz-table td{text-align:left;padding:6px 8px;border-bottom:1px solid var(--ifs-grey-4);vertical-align:top}
.vz-table th{font-weight:600;color:var(--ink-2)}
@media print{.vz-full,.vz-names{display:block!important}.vz-stacked,.vz-num{display:none!important}.vz-tablewrap{display:none!important}.vz-legend{font-size:9px;gap:3px 12px;margin-top:6px}.vz-legend svg{width:16px;height:14px}.vz-prio{font-size:10px}.vz-prio-row{margin-top:4px;gap:3px 8px}.vz-prio-track{height:4px}.vz-prio .vz-prio-basis{font-size:9px;margin-top:4px}}`;
  if (typeof document !== 'undefined' && !document.getElementById('vz-style')) {
    const st = document.createElement('style'); st.id = 'vz-style'; st.textContent = CSS; document.head.appendChild(st);
  }

  const diamond = (x, y, r, cls) => `<path class="${cls}" d="M${x} ${y - r} L${x + r} ${y} L${x} ${y + r} L${x - r} ${y} Z"/>`;
  const scaleX = (x0, x1) => v => x0 + (clamp(v) - 0.5) / 5 * (x1 - x0);   // columns k-0.5..k+0.5, so the column a dot sits in is its rounded level

  function header(sx, y, names) {
    let s = '';
    for (let k = 1; k <= 5; k++) {
      s += `<text class="t-axisn" x="${sx(k)}" y="${y}" text-anchor="middle">${k}</text>`;
      if (names) s += `<text class="t-axis" x="${sx(k)}" y="${y + 14}" text-anchor="middle">${LEVELS[k - 1]}</text>`;
    }
    return s;
  }

  function scaleRow(sx, y, h, you, peer, o) {
    o = o || {};
    const L = lvl(you);
    let s = '';
    for (let k = 1; k <= 5; k++) {
      const a = sx(k - 0.5), b = sx(k + 0.5);
      s += `<rect class="${k === L ? 'band-you' : 'band'}" x="${a + 1}" y="${y - h / 2}" width="${b - a - 2}" height="${h}" rx="${Math.min(8, h / 2)}"/>`;
    }
    s += `<line class="axis" x1="${sx(0.6)}" y1="${y}" x2="${sx(5.4)}" y2="${y}"/>`;
    for (let k = 1; k <= 5; k++) s += `<line class="tick" x1="${sx(k)}" y1="${y - 3}" x2="${sx(k)}" y2="${y + 3}"/>`;
    if (o.pips) {   // V6: one pip per peer organization above its level column, wrapping upward when a column fills
      for (let k = 1; k <= 5; k++) {
        const c = o.pips[k - 1] || 0, per = Math.max(1, Math.floor((sx(k + 0.5) - sx(k - 0.5) - 8) / 6));
        for (let i = 0; i < c; i++) {
          const row = Math.floor(i / per), inRow = Math.min(per, c - row * per), j = i % per;
          s += `<circle class="pip" cx="${sx(k) + (j - (inRow - 1) / 2) * 6}" cy="${y - h / 2 - 5 - row * 5.5}" r="2.2"/>`;
        }
      }
    }
    if (peer != null) {
      if (o.low != null) { const yb = y - h / 2 - 2; s += `<path class="bracket" d="M${sx(o.low)} ${yb + 4} V${yb} H${sx(peer)} V${yb + 4}"/>`; }
      s += `<line class="link" x1="${sx(you)}" y1="${y}" x2="${sx(peer)}" y2="${y}"/>`;
      s += diamond(sx(peer), y, o.r || 9, o.weak ? 'peer-weak' : 'peer');
    }
    s += `<circle class="you" cx="${sx(you)}" cy="${y}" r="${o.dot || 6.5}"/>`;
    return s;
  }

  /* V1: your overall mean on the 1-5 scale, against the peer overall where there is one.
     peer: { mean, n, areas_mean?, self_placed? } or null; names: level names in the header (else numerals). */
  function overallStrip({ you, peer, title, names = true, width = 640, scale = 1 }) {
    const id = 'vz' + (++uid), W = width, top = names ? 40 : 26, H = top + 40;
    const sx = scaleX(14, W - 14);
    const weak = !!(peer && (peer.self_placed || peer.areas_mean != null));
    const desc = `You: ${f1(you)}, level ${lvl(you)}.` + (peer ? ` Peers${peer.self_placed ? ', self-placed' : ''}: ${f1(peer.mean)}, level ${lvl(peer.mean)}, ${peer.n} organizations` +
      (peer.areas_mean != null ? `; their area scores average ${f1(peer.areas_mean)}.` : '.') : '');
    let s = `<svg class="vz ${names ? 'vz-names' : 'vz-num'}" viewBox="0 0 ${W} ${H}" style="max-height:${Math.round(H * scale)}px" role="img" aria-labelledby="${id}t ${id}d"><title id="${id}t">${esc(title)}</title><desc id="${id}d">${esc(desc)}</desc>`;
    s += header(sx, 12, names);
    s += scaleRow(sx, top + 16, 24, you, peer ? peer.mean : null, { low: peer ? peer.areas_mean : null, weak, r: 11, dot: 8 });
    return s + '</svg>';
  }

  // wraps a label to two lines at about `max` characters (Century Gothic runs wider than Euclid)
  function wrap(label, max) {
    if (label.length <= max) return [label];
    const w = label.split(' '); let a = '';
    for (let i = 0; i < w.length; i++) { const t = (a + ' ' + w[i]).trim(); if (t.length > max && a) return [a, w.slice(i).join(' ')]; a = t; }
    return [label];
  }

  /* V2/V5 (mode 'full' and 'stacked') and V3 card strips (mode 'compact'). */
  function levelRows({ rows, mode = 'full', width = 900, bench = true, title = 'Level by area' }) {
    const id = 'vz' + (++uid);
    const peerOf = r => bench ? r.peer : null, anyPeer = rows.some(r => peerOf(r) != null);
    const desc = rows.map(r => `${r.label}: you ${f1(r.you)}, level ${lvl(r.you)}` + (peerOf(r) != null ? `; peers ${f1(r.peer)}, ${r.n} organizations` : '')).join('. ') + '.';
    const open = (W, H, cls) => `<svg class="vz ${cls}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="${id}t ${id}d"><title id="${id}t">${esc(title + (anyPeer ? ', with peer means where the peer survey matches' : ''))}</title><desc id="${id}d">${esc(desc)}</desc>`;
    if (mode === 'stacked') {
      const W = width, rh = 80, H = 26 + rows.length * rh, sx = scaleX(10, W - 10);
      let s = open(W, H, 'vz-stacked') + header(sx, 14, false);
      rows.forEach((r, i) => {
        const y = 26 + i * rh;
        s += `<text class="t-lab" x="2" y="${y + 14}">${esc(r.label)}</text>`;
        s += scaleRow(sx, y + 36, 20, r.you, peerOf(r), { dot: 6, r: 8 });
        const pt = peerOf(r) != null ? `. Peers ${f1(r.peer)}, n=${r.n}` : '';
        s += `<text class="t-val" x="2" y="${y + 66}">L${lvl(r.you)} (${f1(r.you)})<tspan class="t-peer" font-weight="400">${esc(pt)}</tspan></text>`;
      });
      return s + '</svg>';
    }
    const compact = mode === 'compact', pipRoom = !compact && bench && rows.some(r => r.dist) ? 12 : 0;
    const W = width, Lw = compact ? 0 : 210, R = compact ? 0 : (bench ? 170 : 74), rh = (compact ? 30 : 42) + pipRoom, top = compact ? 4 : 44, H = top + rows.length * rh + 4;
    const sx = scaleX(Lw + 8, W - R - 8);
    let s = open(W, H, compact ? 'vz-compact' : 'vz-full');
    if (!compact) s += header(sx, 14, true);
    rows.forEach((r, i) => {
      const y = top + i * rh + rh / 2 + pipRoom / 2;
      if (!compact) {
        const x0 = r.focus ? 52 : 0;
        if (r.focus) s += `<rect class="focus" x="0" y="${y - 9}" width="44" height="18" rx="9"/><text class="t-focus" x="22" y="${y + 4}" text-anchor="middle">Focus</text>`;
        const l = wrap(r.label, r.focus ? 17 : 24);
        s += l.length > 1 ? `<text class="t-lab" x="${x0}" y="${y - 3}">${esc(l[0])}</text><text class="t-lab" x="${x0}" y="${y + 12}">${esc(l[1])}</text>`
                          : `<text class="t-lab" x="${x0}" y="${y + 4}">${esc(l[0])}</text>`;
      }
      s += scaleRow(sx, y, compact ? 20 : 26, r.you, peerOf(r), { pips: pipRoom ? r.dist : null });
      if (!compact) {
        const x = W - R + 6, p = peerOf(r) != null;
        s += `<text class="t-val" x="${x}" y="${p ? y - 3 : y + 4}">L${lvl(r.you)} (${f1(r.you)})</text>`;
        if (p) s += `<text class="t-peer" x="${x}" y="${y + 13}">Peers ${f1(r.peer)}, n=${r.n}</text>`;
      }
    });
    return s + '</svg>';
  }

  /* V4: where peers would invest next. Each peer split 100 points across improvement themes; a bar is the
     average share, drawn on the full 0 to 100 scale so a bar's length is its share of the 100 points (the label says
     "of 100"), thin and quiet so it reads as context, not a score. The page shows the basis line once.
     HTML rather than SVG, so the text stays at reading size when the card narrows. */
  function priorityBars({ items, max = 100 }) {
    const n = items.length && items[0].n;
    return '<div class="vz-prio">' + items.map(it =>
      `<div class="vz-prio-row"><span>${esc(it.label)}</span><span class="vz-prio-val">${Math.round(it.points)} of 100</span>` +
      `<span class="vz-prio-track" aria-hidden="true"><span class="vz-prio-bar" style="width:${Math.max(2, Math.min(1, it.points / max) * 100).toFixed(1)}%"></span></span></div>`).join('') +
      (n ? `<p class="vz-prio-basis">Average share of 100 points, ${n} peer submissions</p>` : '') + '</div>';
  }

  /* The text alternative: a real table, screen only (the chart prints every value). */
  function valuesTable(rows, bench = true) {
    return `<table class="vz-table"><thead><tr><th>Area</th><th>Your score</th><th>Your level</th>${bench ? '<th>Peer mean</th><th>Peers (n)</th>' : ''}</tr></thead><tbody>` +
      rows.map(r => `<tr><td>${esc(r.label)}</td><td>${f1(r.you)}</td><td>${lvl(r.you)} ${LEVELS[lvl(r.you) - 1]}</td>` +
        (bench ? `<td>${r.peer != null ? f1(r.peer) : 'No matching peer question'}</td><td>${r.peer != null ? r.n : ''}</td>` : '') + '</tr>').join('') + '</tbody></table>';
  }

  /* peers: the peer marks this chart draws; pips: the V6 spread pips */
  function legend({ peers = true, weak = false, pips = false } = {}) {
    const sw = inner => `<svg class="vz" viewBox="0 0 26 22" aria-hidden="true">${inner}</svg>`;
    return `<div class="vz-legend"><span>${sw('<circle class="you" cx="13" cy="11" r="6.5"/>')}You (your mean)</span>` +
      (peers ? `<span>${sw(diamond(13, 11, 8, 'peer'))}Peers (mean, n shown)</span>` : '') +
      (peers && weak ? `<span>${sw(diamond(13, 11, 8, 'peer-weak'))}Peer estimate, upper bound</span>` : '') +
      (pips ? `<span>${sw('<circle class="pip" cx="8" cy="11" r="2.2"/><circle class="pip" cx="14" cy="11" r="2.2"/><circle class="pip" cx="20" cy="11" r="2.2"/>')}One peer organization each</span>` : '') +
      `<span>${sw('<rect class="band-you" x="1" y="3" width="24" height="16" rx="8"/>')}Your rounded level</span></div>`;
  }

  /* benchmarks.json is usable only if it is the contract this file draws */
  const usable = b => !!(b && b.meta && b.meta.viz_contract === CONTRACT && b.areas);

  /* The sentence that always travels with the overall strip (never only in a tooltip). */
  const overallText = ob => 'Peers' + (ob.self_placed ? ', self-placed' : '') + ': level ' + ob.level + ' (' + f1(ob.mean) + ', ' + ob.n + ' organizations).' + (ob.caveat ? ' ' + ob.caveat : '');

  /* V3/V4 for one area card: the compact strip, the peer caption, and the priority bars (or '').
     peer: the area's benchmark entry or undefined; prio: its priorities or undefined; bench: the file loaded. */
  function cardParts({ row, peer, prio, bench, width = 420 }) {
    // no caption where there is no peer score: the chart footnote says once where peer means appear
    const caption = bench && peer ? 'Peers: level ' + peer.level + ' (' + f1(peer.mean) + ', ' + peer.n + ' organizations).' : '';
    return {
      strip: levelRows({ rows: [row], mode: 'compact', width, bench, title: row.label }),
      caption,
      prio: bench && prio ? priorityBars({ items: prio, width }) : ''
    };
  }

  const api = { VERSION, CONTRACT, LEVELS, f1, overallStrip, levelRows, priorityBars, valuesTable, legend, usable, overallText, cardParts };
  if (typeof window !== 'undefined') window.VZ = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
