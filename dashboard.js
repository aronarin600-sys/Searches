/**
 * ==============================================================================
 * Eshow Trades Trading Performance Dashboard
 * ==============================================================================
 * Results (pips, trades, R, day result) come from the records you publish in
 * the Admin Portal (admin.html), read through get_published_performance().
 *
 * USD IS ADMIN-ONLY AND ENFORCED BY THE DATABASE:
 *  - get_published_performance() returns daily_net_pnl = NULL to visitors
 *    (unless the admin turns on public USD), and this dashboard only shows USD
 *    after is_admin() confirms a signed-in admin.
 *  - Visitors see USD only when the admin switches "Public USD Returns" on.
 *
 * Day colour follows the Trading Status set in the Admin Portal.
 */
(function () {
    "use strict";

    const $ = (id) => document.getElementById(id);
    if (!$("tpd")) return;

    const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const MONTHS_SHORT = MONTHS.map((m) => m.slice(0, 3));
    const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const MINUS = "−";
    const REDUCED_MOTION = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // ------------------------------------------------------------------
    // PUBLIC DATA — clean, merge same-date rows, sort, add running total
    // ------------------------------------------------------------------
    const toNum = (v) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
    const round2 = (x) => Math.round(x * 100) / 100;
    const pad2 = (n) => String(n).padStart(2, "0");

    // Filled from the database (published records entered in admin.html)
    let byDate = new Map();
    let days = [];
    const RESULT_OF = { "Profit": "win", "Loss": "loss", "Break-even": "even" };

    // Daily % for every published date (from the database; includes "No Trading" days)
    let pctByDate = new Map();
    let noTradeDates = new Set(); // published "No Trading" days (shown dark in the export image)
    const pctList = (dates) => dates.map((ds) => (pctByDate.has(ds) ? pctByDate.get(ds) : null));
    const anyPct = () => Array.from(pctByDate.values()).some((v) => v !== null);
    const pctTone = (v) => (v > 0.0049 ? "pos" : v < -0.0049 ? "neg" : "flat");

    // Return figures now live inside the six summary cards; this row stays empty.
    function renderReturns() {
        const el = $("tpdReturns");
        if (el) el.innerHTML = "";
    }

    function setRecords(rows) {
        byDate = new Map();
        pctByDate = new Map();
        noTradeDates = new Set();
        (rows || []).forEach((rec) => {
            const date = String(rec.trading_date || "").slice(0, 10);
            if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
            pctByDate.set(date, pctOf(rec));
            const result = RESULT_OF[rec.trading_status];
            if (!result) { noTradeDates.add(date); return; } // "No Trading" days are not trading days
            byDate.set(date, {
                date,
                result,
                pips: round2(toNum(rec.net_pips)),
                trades: toNum(rec.num_trades),
                r: round2(toNum(rec.net_r)),
                pct: pctOf(rec),
                wins: rec.winning_trades, losses: rec.losing_trades, be: rec.be_trades,
                winRate: rec.win_rate, rr: rec.risk_reward, notes: rec.market_notes || "",
                status: rec.trading_status,
            });
        });
        days = Array.from(byDate.values()).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
        let running = 0;
        days.forEach((d) => { running = round2(running + d.pips); d.cum = running; });
    }

    // ------------------------------------------------------------------
    // ADMIN-ONLY USD STATE (empty unless the database confirms an admin)
    // ------------------------------------------------------------------
    let loaded = false;   // true once the database answered
    let isAdmin = false;
    let showUsd = false;   // USD shown: admins always; visitors only when the admin allows it
    let usdByDate = new Map();
    let hideUsd = typeof HIDE_USD !== "undefined" ? !!HIDE_USD : false;
    const usdOf = (date) => usdByDate.get(date) || 0;

    // ------------------------------------------------------------------
    // FORMATTING
    // ------------------------------------------------------------------
    const sign = (v) => (v > 0 ? "+" : v < 0 ? MINUS : "");
    const num = (v, dp) => Math.abs(v).toLocaleString("en-US", { maximumFractionDigits: dp });
    const fPips = (v) => sign(v) + num(v, 1);
    const fR = (v) => sign(v) + num(v, 2) + "R";
    const fUsd = (v) => (hideUsd ? "$•••" : sign(v) + "$" + num(v, 2));
    const tone = (v) => (v > 0 ? "pos" : v < 0 ? "neg" : "flat");
    const usdHtml = (v) => `<span class="${hideUsd ? "masked" : tone(v)}">${fUsd(v)}</span>`;

    const parseDate = (s) => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
    const fDateShort = (s) => { const d = parseDate(s); return `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}`; };
    const fDateDow = (s) => { const d = parseDate(s); return `${DOW[d.getDay()]}, ${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}`; };
    const fDateFull = (s) => `${fDateDow(s)}, ${s.slice(0, 4)}`;
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
    const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

    // Count-up helper: whole numbers stay whole while animating
    const tween = (v, t) => {
        if (t >= 1) return v;
        const scale = Number.isInteger(v) ? 1 : 100;
        return Math.round(v * t * scale) / scale;
    };

    // ------------------------------------------------------------------
    // SUMMARY STATISTICS
    // ------------------------------------------------------------------
    function computeStats() {
        const n = days.length;
        const sum = (k) => round2(days.reduce((s, d) => s + d[k], 0));
        const winDays = days.filter((d) => d.result === "win").length;
        const lossDays = days.filter((d) => d.result === "loss").length;
        const winsR = days.filter((d) => d.r > 0);
        const lossesR = days.filter((d) => d.r < 0);
        const grossWon = winsR.reduce((s, d) => s + d.r, 0);
        const grossLost = -lossesR.reduce((s, d) => s + d.r, 0);
        const avgWin = winsR.length ? grossWon / winsR.length : 0;
        const avgLoss = lossesR.length ? grossLost / lossesR.length : 0;
        let best = null, worst = null;
        days.forEach((d) => {
            if (!best || d.pips > best.pips) best = d;
            if (!worst || d.pips < worst.pips) worst = d;
        });
        return {
            n,
            pips: sum("pips"),
            r: sum("r"),
            trades: sum("trades"),
            winDays,
            lossDays,
            evenDays: n - winDays - lossDays,
            winPct: n ? (winDays / n) * 100 : 0,
            avgWin,
            avgLoss,
            rr: avgLoss > 0 ? avgWin / avgLoss : null,
            pf: grossLost > 0 ? grossWon / grossLost : (grossWon > 0 ? Infinity : null),
            best,
            worst,
        };
    }

    let S = computeStats();
    let statsT = REDUCED_MOTION ? 1 : 0;

    function renderStats(t) {
        statsT = t;
        renderReturns(t);
        const el = $("tpdStats");
        el.classList.toggle("has-usd", showUsd);
        if (!S.n) {
            el.innerHTML = `<div class="tpd-stat" style="grid-column: 1 / -1;"><div class="tpd-stat-label">${loaded ? "No published days yet" : "Loading…"}</div><div class="tpd-stat-sub">${loaded ? "Results appear here once trading days are published." : "&nbsp;"}</div></div>`;
            return;
        }
        const card = (label, valueHtml, sub) =>
            `<div class="tpd-stat"><div class="tpd-stat-label">${label}</div><div class="tpd-stat-value">${valueHtml}</div><div class="tpd-stat-sub">${sub}</div></div>`;

        const dayBreak = `${S.winDays}W · ${S.lossDays}L${S.evenDays ? ` · ${S.evenDays}BE` : ""}`;
        const rrText = S.rr === null ? "—" : `1:${(S.rr * Math.min(t, 1)).toFixed(2)}`;
        const pfText = S.pf === null ? "—" : (S.pf === Infinity ? "∞" : (S.pf * t).toFixed(2));

        // Six cards only (3 × 2 on computers, 2 × 3 on phones).
        // Details of the removed cards live in the small grey lines underneath.
        const k = Math.min(t, 1);
        const has = anyPct();
        const allDates = Array.from(pctByDate.keys()).sort();
        const total = has ? compoundPct(pctList(allDates)) : null;
        const dd = has ? maxDrawdownPct(pctList(allDates)) : null;
        const monthPrefix = todayStr.slice(0, 7);
        const monthDates = allDates.filter((ds) => ds.startsWith(monthPrefix));
        const month = has ? (monthDates.length ? compoundPct(pctList(monthDates)) : 0) : null;
        const pctCard = (label, v, sub, neg) => card(label,
            v === null ? "—" : `<span class="${neg ? (v > 0.0049 ? "neg" : "flat") : pctTone(v)}">${neg ? (v > 0.0049 ? fmtPct(-v * k) : "0.00%") : fmtPct(v * k)}</span>`,
            v === null ? "Shown once capital is set" : sub);

        const cards = [
            card("Net pips", `<span class="${tone(S.pips)}">${fPips(tween(S.pips, t))}</span>`,
                `${fR(S.r)} · best ${fPips(S.best.pips)} · worst ${fPips(S.worst.pips)}`),
            pctCard("Total return", total, `Compounded · ${plural(S.n, "trading day")}`),
            card("Day win %", `${(S.winPct * t).toFixed(1)}%`, `${dayBreak} · ${plural(Math.round(S.trades), "trade")}`),
            card("Profit factor", pfText, `Avg R:R ${rrText}`),
            pctCard("Max drawdown", dd, "Largest fall from a peak", true),
        ];
        // 6th card: Net USD when USD may be shown (admin, or public switch on); otherwise This month %
        if (showUsd) {
            const totalUsd = round2(days.reduce((s, d) => s + usdOf(d.date), 0));
            cards.splice(2, 0, card("Net USD",
                `<span class="${hideUsd ? "masked" : tone(totalUsd)}">${fUsd(tween(totalUsd, t))}</span>`,
                hideUsd ? "Hidden" : (month === null ? `avg ${fUsd(round2(totalUsd / S.n))} / day` : `This month ${fmtPct(month)}`)));
        } else {
            cards.splice(2, 0, pctCard("This month", month,
                `${MONTHS[+monthPrefix.slice(5, 7) - 1]} ${monthPrefix.slice(0, 4)} · ${plural(monthDates.length, "day")}`));
        }
        el.innerHTML = cards.join("");
        renderScore();
    }

    // ------------------------------------------------------------------
    // Eshow Trades SCORE — six 0-100 ratings from public data only (pips, R, %)
    // ------------------------------------------------------------------
    const clamp100 = (v) => Math.max(0, Math.min(100, v));
    function computeScore() {
        if (!days.length) return null;
        // Profit factor & average win/loss: from R, or from pips when R was not entered
        const useR = days.some((d) => d.r !== 0);
        const val = (d) => (useR ? d.r : d.pips);
        const wins = days.filter((d) => val(d) > 0), losses = days.filter((d) => val(d) < 0);
        const won = wins.reduce((s, d) => s + val(d), 0), lost = -losses.reduce((s, d) => s + val(d), 0);
        const pf = lost > 0 ? won / lost : (won > 0 ? Infinity : 0);
        const avgW = wins.length ? won / wins.length : 0, avgL = losses.length ? lost / losses.length : 0;
        const ratio = avgL > 0 ? avgW / avgL : (avgW > 0 ? Infinity : 0);

        // Growth path: % when the account capital is set, otherwise pips
        const usePct = anyPct();
        const allDates = Array.from(pctByDate.keys()).sort();
        let total, maxDd;
        if (usePct) {
            const list = pctList(allDates);
            total = compoundPct(list);
            maxDd = maxDrawdownPct(list);
        } else {
            let cum = 0, peak = 0; maxDd = 0;
            days.forEach((d) => { cum += d.pips; peak = Math.max(peak, cum); maxDd = Math.max(maxDd, peak - cum); });
            total = cum;
        }
        const recovery = maxDd > 0 ? total / maxDd : (total > 0 ? Infinity : 0);

        // Consistency: share of weeks that ended positive
        const weeks = new Map();
        days.forEach((d) => {
            const dt = parseDate(d.date);
            dt.setDate(dt.getDate() - dt.getDay());
            const key = `${dt.getFullYear()}-${dt.getMonth()}-${dt.getDate()}`;
            const v = usePct ? (d.pct || 0) : d.pips;
            weeks.set(key, (weeks.get(key) || 0) + v);
        });
        const wk = Array.from(weeks.values());
        const consistency = wk.length ? (wk.filter((v) => v > 0).length / wk.length) * 100 : 0;

        const m = [
            { key: "Win %", v: clamp100(S.winPct) },
            { key: "Profit factor", v: pf === Infinity ? 100 : clamp100((pf / 3) * 100) },
            { key: "Avg win/loss", v: ratio === Infinity ? 100 : clamp100((ratio / 2.5) * 100) },
            { key: "Recovery", v: recovery === Infinity ? 100 : clamp100((recovery / 3) * 100) },
            { key: "Drawdown", v: usePct ? clamp100(100 - maxDd * 5) : (maxDd > 0 && total > 0 ? clamp100(100 - (maxDd / (total + maxDd)) * 100) : (total > 0 ? 100 : 0)) },
            { key: "Consistency", v: clamp100(consistency) },
        ].map((x) => ({ ...x, v: Math.round(x.v) }));
        const score = Math.round(m.reduce((s, x) => s + x.v, 0) / m.length);
        return { score, metrics: m };
    }

    function renderScore() {
        const box = $("tpdRadar");
        if (!box) return;
        const res = computeScore();
        $("tpdScoreNum").textContent = res ? String(res.score) : "—";
        $("tpdScoreBar").style.width = res ? `${res.score}%` : "0%";
        const W = 300, H = 178, cx = 150, cy = 90, R = 54;
        const n = 6;
        const pt = (i, r) => {
            const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
            return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
        };
        const poly = (r) => Array.from({ length: n }, (_, i) => pt(i, r).map((v) => v.toFixed(1)).join(",")).join(" ");
        let svg = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">`;
        [1, 2 / 3, 1 / 3].forEach((f) => { svg += `<polygon class="rd-grid" points="${poly(R * f)}"/>`; });
        for (let i = 0; i < n; i++) { const [x, y] = pt(i, R); svg += `<line class="rd-grid" x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }
        const metrics = res ? res.metrics : ["Win %", "Profit factor", "Avg win/loss", "Recovery", "Drawdown", "Consistency"].map((key) => ({ key, v: 0 }));
        if (res) {
            const shape = metrics.map((m, i) => pt(i, R * Math.max(0.04, m.v / 100)).map((v) => v.toFixed(1)).join(",")).join(" ");
            svg += `<polygon class="rd-shape" points="${shape}"/>`;
            metrics.forEach((m, i) => {
                const [x, y] = pt(i, R * Math.max(0.04, m.v / 100));
                const cls = m.v >= 70 ? "rd-good" : m.v >= 50 ? "rd-mid" : "rd-low";
                svg += `<circle class="rd-dot ${cls}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2"/>`;
            });
        }
        metrics.forEach((m, i) => {
            const [x, y] = pt(i, R + 16);
            const anchor = Math.abs(x - cx) < 4 ? "middle" : (x > cx ? "start" : "end");
            const dy = y < cy - 10 ? -2 : (y > cy + 10 ? 9 : 4);
            svg += `<text class="rd-label" x="${x.toFixed(1)}" y="${(y + dy).toFixed(1)}" text-anchor="${anchor}">${m.key} <tspan class="rd-val">${res ? m.v : "—"}</tspan></text>`;
        });
        svg += `</svg>`;
        box.innerHTML = svg;
        box.setAttribute("aria-label", res
            ? `Eshow Trades score ${res.score} out of 100. ` + metrics.map((m) => `${m.key} ${m.v}`).join(", ")
            : "Eshow Trades score not available yet");
    }

    // ------------------------------------------------------------------
    // CANVAS CHARTS (pips only — no USD)
    // ------------------------------------------------------------------
    const tok = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    const FONT = '11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    let chartP = REDUCED_MOTION ? 1 : 0; // draw-in progress 0..1
    const hover = { cum: -1, bar: -1 };
    const geom = { cum: null, bar: null };

    function prepCanvas(cv) {
        const box = cv.parentElement;
        const w = box.clientWidth, h = box.clientHeight;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.round(w * dpr), H = Math.round(h * dpr);
        if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
        const ctx = cv.getContext("2d");
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        return { ctx, w, h };
    }

    function niceTicks(min, max, count) {
        if (min === max) { min -= 1; max += 1; }
        const raw = (max - min) / count;
        const mag = Math.pow(10, Math.floor(Math.log10(raw)));
        const norm = raw / mag;
        const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
        const lo = Math.floor(min / step) * step;
        const hi = Math.ceil(max / step) * step;
        const ticks = [];
        for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
        return ticks;
    }

    // Shared frame: y-axis ticks + grid; returns scale helpers
    function frame(ctx, w, h, values) {
        const ticks = niceTicks(Math.min(0, ...values), Math.max(0, ...values), 4);
        const lo = ticks[0], hi = ticks[ticks.length - 1];
        ctx.font = FONT;
        const labelW = Math.max(...ticks.map((t) => ctx.measureText(fPips(t)).width));
        const pad = { t: 10, r: 8, b: 24, l: Math.ceil(labelW) + 12 };
        const pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
        const y = (v) => pad.t + ph - ((v - lo) / (hi - lo)) * ph;

        ctx.lineWidth = 1;
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ticks.forEach((t) => {
            const yy = Math.round(y(t)) + 0.5;
            ctx.strokeStyle = t === 0 ? tok("--chart-axis") : tok("--chart-grid");
            ctx.globalAlpha = t === 0 ? 0.55 : 1;
            ctx.beginPath(); ctx.moveTo(pad.l, yy); ctx.lineTo(w - pad.r, yy); ctx.stroke();
            ctx.globalAlpha = 1;
            ctx.fillStyle = tok("--chart-axis");
            ctx.fillText(fPips(t), pad.l - 8, yy);
        });
        return { pad, pw, ph, y };
    }

    function dateLabels(ctx, w, h, pad, xAt) {
        if (!days.length) return;
        ctx.font = FONT;
        ctx.fillStyle = tok("--chart-axis");
        ctx.textBaseline = "alphabetic";
        const idx = days.length > 2 ? [0, Math.floor((days.length - 1) / 2), days.length - 1] : days.map((_, i) => i);
        idx.forEach((i, k) => {
            ctx.textAlign = k === 0 ? "left" : (k === idx.length - 1 ? "right" : "center");
            let x = xAt(i);
            if (k === 0) x = Math.max(pad.l, x - 4);
            if (k === idx.length - 1) x = Math.min(w - pad.r, x + 4);
            ctx.fillText(fDateShort(days[i].date), x, h - 6);
        });
    }

    function noData(ctx, w, h) {
        ctx.font = '13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillStyle = tok("--text-dim");
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("No days entered yet", w / 2, h / 2);
    }

    function drawCumulative() {
        const cv = $("tpdCumChart");
        const { ctx, w, h } = prepCanvas(cv);
        if (!days.length) { noData(ctx, w, h); geom.cum = null; return; }

        const vals = days.map((d) => d.cum);
        const { pad, pw, y } = frame(ctx, w, h, vals);
        const n = days.length;
        const x = (i) => (n === 1 ? pad.l + pw / 2 : pad.l + (i / (n - 1)) * pw);
        geom.cum = { pad, pw, n, x, y };
        dateLabels(ctx, w, h, pad, x);

        const base = y(0); // fill toward the zero line

        // Reveal from left to right while animating
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, pad.l + pw * chartP + 3, h);
        ctx.clip();

        // Rising = green, falling = red, flat (break-even) = blue
        const UP = tok("--profit-green"), DOWN = tok("--loss-red"), FLAT = tok("--be-blue") || "#60a5fa";
        const segColor = (i) => {
            const prev = i > 0 ? days[i - 1].cum : 0;
            const ch = days[i].cum - prev;
            return ch > 0.0001 ? UP : (ch < -0.0001 ? DOWN : FLAT);
        };
        const fillSeg = (x0, y0, x1, y1, c) => {
            const g = ctx.createLinearGradient(0, pad.t, 0, base);
            g.addColorStop(0, hexA(c, 0.24));
            g.addColorStop(1, hexA(c, 0.02));
            ctx.beginPath();
            ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x1, base); ctx.lineTo(x0, base);
            ctx.closePath();
            ctx.fillStyle = g;
            ctx.fill();
        };
        if (n === 1) {
            fillSeg(x(0) - 1, y(days[0].cum), x(0) + 1, y(days[0].cum), segColor(0));
        }
        for (let i = 1; i < n; i++) fillSeg(x(i - 1), y(days[i - 1].cum), x(i), y(days[i].cum), segColor(i));

        ctx.lineWidth = 2;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        for (let i = 1; i < n; i++) {
            ctx.beginPath();
            ctx.moveTo(x(i - 1), y(days[i - 1].cum));
            ctx.lineTo(x(i), y(days[i].cum));
            ctx.strokeStyle = segColor(i);
            ctx.stroke();
        }
        ctx.restore();

        if (chartP >= 1) dot(ctx, x(n - 1), y(days[n - 1].cum), segColor(n - 1));

        const hi = hover.cum;
        if (hi >= 0 && hi < n) {
            const hx = x(hi), hy = y(days[hi].cum);
            ctx.strokeStyle = tok("--chart-axis");
            ctx.globalAlpha = 0.5;
            ctx.setLineDash([3, 3]);
            ctx.beginPath(); ctx.moveTo(Math.round(hx) + 0.5, pad.t); ctx.lineTo(Math.round(hx) + 0.5, h - pad.b); ctx.stroke();
            ctx.setLineDash([]);
            ctx.globalAlpha = 1;
            dot(ctx, hx, hy, segColor(hi));
        }
    }

    function drawBars() {
        const cv = $("tpdBarChart");
        const { ctx, w, h } = prepCanvas(cv);
        if (!days.length) { noData(ctx, w, h); geom.bar = null; return; }

        const vals = days.map((d) => d.pips);
        const { pad, pw, y } = frame(ctx, w, h, vals);
        const n = days.length;
        const slot = pw / n;
        const bw = Math.max(2, Math.min(28, slot - Math.max(2, slot * 0.28)));
        const cx = (i) => pad.l + slot * i + slot / 2;
        geom.bar = { pad, slot, n, cx, y };
        dateLabels(ctx, w, h, pad, cx);

        const ease = 1 - Math.pow(1 - chartP, 3);
        const up = tok("--profit-green"), down = tok("--loss-red");
        const y0 = y(0);
        days.forEach((d, i) => {
            if (!d.pips) return;
            ctx.globalAlpha = hover.bar >= 0 && hover.bar !== i ? 0.4 : 1;
            ctx.fillStyle = d.pips > 0 ? up : down;
            roundedBar(ctx, cx(i) - bw / 2, y0, bw, y(d.pips * ease), Math.min(4, bw / 2));
        });
        ctx.globalAlpha = 1;
    }

    function roundedBar(ctx, x, y0, bw, y1, r) {
        const top = Math.min(y0, y1), bot = Math.max(y0, y1);
        const hgt = bot - top;
        if (hgt < 0.5) return;
        const rr = Math.min(r, hgt);
        ctx.beginPath();
        if (y1 < y0) { // positive: round the top (data end)
            ctx.moveTo(x, bot);
            ctx.lineTo(x, top + rr);
            ctx.quadraticCurveTo(x, top, x + rr, top);
            ctx.lineTo(x + bw - rr, top);
            ctx.quadraticCurveTo(x + bw, top, x + bw, top + rr);
            ctx.lineTo(x + bw, bot);
        } else {       // negative: round the bottom (data end)
            ctx.moveTo(x, top);
            ctx.lineTo(x, bot - rr);
            ctx.quadraticCurveTo(x, bot, x + rr, bot);
            ctx.lineTo(x + bw - rr, bot);
            ctx.quadraticCurveTo(x + bw, bot, x + bw, bot - rr);
            ctx.lineTo(x + bw, top);
        }
        ctx.closePath();
        ctx.fill();
    }

    function dot(ctx, x, y, color) {
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fillStyle = tok("--bg-card");
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
    }

    function hexA(hex, a) {
        const m = /^#?([0-9a-f]{6})$/i.exec(hex);
        if (!m) return hex;
        const v = parseInt(m[1], 16);
        return `rgba(${(v >> 16) & 255}, ${(v >> 8) & 255}, ${v & 255}, ${a})`;
    }

    function drawCharts() {
        drawCumulative();
        drawBars();
    }

    function chartMeta() {
        if (!days.length) { $("tpdCumMeta").textContent = ""; $("tpdBarMeta").textContent = ""; return; }
        $("tpdCumMeta").innerHTML = `Total <b class="${tone(S.pips)}">${fPips(S.pips)}</b> pips`;
        $("tpdBarMeta").textContent = `${S.winDays} up · ${S.lossDays} down`;
    }

    function placeTip(tip, cv, px, py) {
        const bw = cv.clientWidth, bh = cv.clientHeight;
        const tw = tip.offsetWidth, th = tip.offsetHeight;
        let left = px + 14;
        if (left + tw > bw) left = px - tw - 14;
        left = Math.max(0, left);
        const top = Math.max(0, Math.min(bh - th, py - th - 12));
        tip.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
    }

    function hideTips() {
        hover.cum = hover.bar = -1;
        $("tpdCumTip").classList.remove("show");
        $("tpdBarTip").classList.remove("show");
    }

    function bindHover(cv, tip, key, indexAt, describe) {
        let touchTimer;
        const clear = () => {
            hover[key] = -1;
            tip.classList.remove("show");
            drawCharts();
        };
        const move = (e) => {
            const g = geom[key];
            if (!g) return;
            const rect = cv.getBoundingClientRect();
            const i = indexAt(g, e.clientX - rect.left);
            if (i < 0 || i >= days.length) { if (hover[key] !== -1) clear(); return; }
            if (hover[key] !== i) {
                hover[key] = i;
                tip.innerHTML = describe(days[i]);
                drawCharts();
            }
            tip.classList.add("show");
            const anchorX = key === "cum" ? g.x(i) : g.cx(i);
            const anchorY = key === "cum" ? g.y(days[i].cum) : g.y(Math.max(0, days[i].pips));
            placeTip(tip, cv, anchorX, anchorY);
            if (e.pointerType && e.pointerType !== "mouse") {
                clearTimeout(touchTimer);
                touchTimer = setTimeout(clear, 2500);
            }
        };
        cv.addEventListener("pointermove", move);
        cv.addEventListener("pointerdown", move);
        cv.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") clear(); });
    }

    bindHover($("tpdCumChart"), $("tpdCumTip"), "cum",
        (g, px) => (g.n === 1 ? 0 : Math.max(0, Math.min(g.n - 1, Math.round(((px - g.pad.l) / g.pw) * (g.n - 1))))),
        (d) => `<strong>${fDateDow(d.date)}</strong>Total <span class="${tone(d.cum)}">${fPips(d.cum)}</span> pips<br>Day <span class="${tone(d.pips)}">${fPips(d.pips)}</span> pips`);

    bindHover($("tpdBarChart"), $("tpdBarTip"), "bar",
        (g, px) => Math.floor((px - g.pad.l) / g.slot),
        (d) => `<strong>${fDateDow(d.date)}</strong><span class="${tone(d.pips)}">${fPips(d.pips)}</span> pips · <span class="${tone(d.r)}">${fR(d.r)}</span><br>${plural(d.trades, "trade")}` +
            (showUsd ? ` · ${usdHtml(usdOf(d.date))}` : ""));

    // ------------------------------------------------------------------
    // MONTHLY CALENDAR (main journal view)
    // ------------------------------------------------------------------
    const view = { y: now.getFullYear(), m: now.getMonth() };
    function jumpToLatest() {
        const anchor = days.length ? days[days.length - 1].date : todayStr;
        view.y = +anchor.slice(0, 4);
        view.m = +anchor.slice(5, 7) - 1;
    }

    function renderCalendar() {
        const { y, m } = view;
        const prefix = `${y}-${pad2(m + 1)}`;
        $("tpdMonth").textContent = `${MONTHS[m]} ${y}`;

        const inMonth = days.filter((d) => d.date.startsWith(prefix));
        const mp = round2(inMonth.reduce((s, d) => s + d.pips, 0));
        const mr = round2(inMonth.reduce((s, d) => s + d.r, 0));
        const monthDates = Array.from(pctByDate.keys()).filter((ds) => ds.startsWith(prefix));
        const mPct = anyPct() && monthDates.length ? compoundPct(pctList(monthDates)) : null;
        let sumHtml =
            (mPct !== null ? `<span>Return <b class="${pctTone(mPct)}">${fmtPct(mPct)}</b></span>` : "") +
            `<span>Pips <b class="${tone(mp)}">${fPips(mp)}</b></span>` +
            `<span>R <b class="${tone(mr)}">${fR(mr)}</b></span>`;
        if (showUsd) {
            const mu = round2(inMonth.reduce((s, d) => s + usdOf(d.date), 0));
            sumHtml += `<span>USD <b>${usdHtml(mu)}</b></span>`;
        }
        sumHtml += `<span>Trading days <b>${inMonth.length}</b></span>`;
        $("tpdMonthSum").innerHTML = sumHtml;

        let html = DOW.map((d) => `<div class="tpd-dow">${d}</div>`).join("") + `<div class="tpd-dow wk">Week</div>`;
        const startOffset = new Date(y, m, 1).getDay();
        const dim = new Date(y, m + 1, 0).getDate();
        let i = 0, week = 0;

        for (let first = 1 - startOffset; first <= dim; first += 7) {
            week++;
            const wk = { pips: 0, r: 0, usd: 0, n: 0, dates: [] };
            for (let k = 0; k < 7; k++, i++) {
                const dn = first + k;
                if (dn < 1 || dn > dim) { html += `<div class="tpd-day out" aria-hidden="true"></div>`; continue; }
                const ds = `${prefix}-${pad2(dn)}`;
                if (pctByDate.has(ds)) wk.dates.push(ds);
                const d = byDate.get(ds);
                const today = ds === todayStr ? " today" : "";
                if (!d) {
                    html += `<div class="tpd-day none${today}" style="--i:${i}"><span class="dnum">${dn}</span></div>`;
                    continue;
                }
                wk.pips += d.pips; wk.r += d.r; wk.n++;
                if (showUsd) wk.usd += usdOf(ds);
                const cls = d.result;
                const sel = ds === selectedDate ? " selected" : "";
                html += `<div class="tpd-day ${cls}${today}${sel}" style="--i:${i}" title="${fDateFull(ds)}" data-date="${ds}" role="button" tabindex="0" aria-label="${fDateFull(ds)}: show details">` +
                    `<span class="dnum">${dn}</span>` +
                    `<span class="dpips ${tone(d.pips)}">${fPips(d.pips)}<small>pips</small></span>` +
                    (d.pct !== null ? `<span class="dpct ${pctTone(d.pct)}">${fmtPct(d.pct)}</span>` : "") +
                    `<span class="dmeta"><span class="dr">${fR(d.r)}</span><span class="dt">${d.trades}<span class="dt-w"> trade${d.trades === 1 ? "" : "s"}</span><span class="dt-s"> tr</span></span></span>` +
                    (showUsd ? `<span class="dusd">${usdHtml(usdOf(ds))}</span>` : "") +
                    `</div>`;
            }
            wk.pips = round2(wk.pips); wk.r = round2(wk.r); wk.usd = round2(wk.usd);
            const wPct = anyPct() && wk.dates.length ? compoundPct(pctList(wk.dates)) : null;
            html += `<div class="tpd-week" style="--i:${i}"><span class="wlabel">Week ${week}</span>` +
                (wk.n
                    ? `<span class="wpips ${tone(wk.pips)}">${fPips(wk.pips)}<small>pips</small></span>` +
                      (wPct !== null ? `<span class="wpct ${pctTone(wPct)}">${fmtPct(wPct)}</span>` : "") +
                      `<span class="wmeta">${fR(wk.r)} · ${plural(wk.n, "day")}</span>` +
                      (showUsd ? `<span>${usdHtml(wk.usd)}</span>` : "")
                    : `<span class="wmeta">No trading</span>`) +
                `</div>`;
        }
        $("tpdCal").innerHTML = html;

        // Phones: keep a day selected (latest trading day of this month) and show its details
        const monthDays = days.filter((x) => x.date.startsWith(prefix));
        if (!selectedDate || !selectedDate.startsWith(prefix) || !byDate.has(selectedDate)) {
            selectedDate = monthDays.length ? monthDays[monthDays.length - 1].date : null;
            if (selectedDate) {
                const cell = $("tpdCal").querySelector(`[data-date="${selectedDate}"]`);
                if (cell) cell.classList.add("selected");
            }
        }
        renderDayDetail();
    }

    // ------------------------------------------------------------------
    // DAY DETAILS (shown under the compact calendar on phones)
    // ------------------------------------------------------------------
    let selectedDate = null;
    const escHtml = (s) => String(s == null ? "" : s)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

    function renderDayDetail() {
        const box = $("tpdDayDetail");
        if (!box) return;
        const d = selectedDate ? byDate.get(selectedDate) : null;
        if (!d) {
            box.innerHTML = `<div class="tdd-empty">${days.length ? "No trading days this month. Use ‹ › to change month." : "No published days yet."}</div>`;
            return;
        }
        const has = (v) => v !== null && v !== undefined && v !== "";
        const statusText = d.status === "Break-even" ? "Break-even" : (d.result === "win" ? "Profit" : d.result === "loss" ? "Loss" : "Break-even");
        // Win rate: from winning / total trades when entered, else the manual win rate
        let winRate = null;
        if (has(d.wins) && d.trades > 0) winRate = (Number(d.wins) / d.trades) * 100;
        else if (has(d.winRate)) winRate = Number(d.winRate);
        const wlb = [d.wins, d.losses, d.be].some(has)
            ? `${has(d.wins) ? d.wins : 0}W · ${has(d.losses) ? d.losses : 0}L${has(d.be) && Number(d.be) ? ` · ${d.be}BE` : ""}` : "";

        // Week so far (Sunday → this day)
        const dt = parseDate(d.date);
        const ws = new Date(dt); ws.setDate(dt.getDate() - dt.getDay());
        const wsStr = `${ws.getFullYear()}-${pad2(ws.getMonth() + 1)}-${pad2(ws.getDate())}`;
        const weekDays = days.filter((x) => x.date >= wsStr && x.date <= d.date);
        const weekPips = round2(weekDays.reduce((s, x) => s + x.pips, 0));
        const weekDates = Array.from(pctByDate.keys()).filter((x) => x >= wsStr && x <= d.date);
        const weekPct = anyPct() && weekDates.length ? compoundPct(pctList(weekDates)) : null;

        const item = (label, value, cls) => `<div class="tdd-item"><span>${label}</span><strong class="${cls || ""}">${value}</strong></div>`;
        const items = [
            item("Pips", fPips(d.pips), tone(d.pips)),
            showUsd ? item("Profit (USD)", hideUsd ? "$•••" : fUsd(usdOf(d.date)), hideUsd ? "masked" : tone(usdOf(d.date))) : "",
            item("Win rate", winRate === null ? "—" : `${winRate.toFixed(0)}%`, ""),
            item("Trades", `${d.trades}${wlb ? ` <small>(${wlb})</small>` : ""}`, ""),
            item("Net R", fR(d.r), tone(d.r)),
            has(d.rr) ? item("Avg R:R", escHtml(d.rr), "") : "",
            item("Week so far", `${weekPct === null ? "" : fmtPct(weekPct) + " · "}${fPips(weekPips)} pips`, weekPct === null ? tone(weekPips) : pctTone(weekPct)),
        ].join("");

        box.innerHTML =
            `<div class="tdd-head">` +
                `<div><div class="tdd-date">${fDateFull(d.date)}</div><span class="tdd-badge ${d.result}">${statusText}</span></div>` +
                `<div class="tdd-ret"><span>Daily return</span><strong class="${d.pct === null ? "flat" : pctTone(d.pct)}">${d.pct === null ? "—" : fmtPct(d.pct)}</strong></div>` +
            `</div>` +
            `<div class="tdd-grid">${items}</div>` +
            (d.notes ? `<div class="tdd-notes"><span>Notes</span>${escHtml(d.notes)}</div>` : "");
    }

    function selectDay(ds) {
        if (!byDate.has(ds)) return;
        selectedDate = ds;
        $("tpdCal").querySelectorAll(".tpd-day.selected").forEach((c) => c.classList.remove("selected"));
        const cell = $("tpdCal").querySelector(`[data-date="${ds}"]`);
        if (cell) cell.classList.add("selected");
        renderDayDetail();
        const box = $("tpdDayDetail");
        if (box && window.matchMedia && window.matchMedia("(max-width: 768px)").matches) {
            box.scrollIntoView({ behavior: REDUCED_MOTION ? "auto" : "smooth", block: "nearest" });
        }
    }
    $("tpdCal").addEventListener("click", (e) => {
        const cell = e.target.closest("[data-date]");
        if (cell) selectDay(cell.getAttribute("data-date"));
    });
    $("tpdCal").addEventListener("keydown", (e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        const cell = e.target.closest("[data-date]");
        if (cell) { e.preventDefault(); selectDay(cell.getAttribute("data-date")); }
    });

    function shiftMonth(delta) {
        view.m += delta;
        if (view.m < 0) { view.m = 11; view.y--; }
        if (view.m > 11) { view.m = 0; view.y++; }
        renderCalendar();
    }

    $("tpdPrev").addEventListener("click", () => shiftMonth(-1));
    $("tpdNext").addEventListener("click", () => shiftMonth(1));

    // ------------------------------------------------------------------
    // HEADER: date range + admin-only USD controls
    // ------------------------------------------------------------------
    function renderRange() {
        $("tpdRange").textContent = days.length
            ? `${fDateShort(days[0].date)}, ${days[0].date.slice(0, 4)} – ${fDateShort(days[days.length - 1].date)}, ${days[days.length - 1].date.slice(0, 4)} · ${plural(days.length, "trading day")}`
            : (loaded ? "No published days yet" : "Loading…");
    }

    // Admin tools on this page: only "Download Image". Showing or hiding USD for
    // visitors is done with the "Public USD Returns" switch in the Admin Portal.
    function syncAdminTools() {
        $("tpdAdminTools").hidden = !isAdmin;
    }

    function rerender() {
        hideTips();
        renderRange();
        renderStats(statsT);
        chartMeta();
        renderCalendar();
        drawCharts();
    }

    // ------------------------------------------------------------------
    // ADMIN CHECK — the database decides; the page only asks
    // ------------------------------------------------------------------
    function setPublicMode() {
        if (!isAdmin && !showUsd && usdByDate.size === 0) return;
        isAdmin = false;
        showUsd = false;
        usdByDate = new Map();
        hideUsd = typeof HIDE_USD !== "undefined" ? !!HIDE_USD : false;
        syncAdminTools();
        rerender();
    }

    // ------------------------------------------------------------------
    // DOWNLOAD IMAGE — a clean 1080 × 1350 report (saved at 2× = 2160 × 2700)
    // built from a hidden export template for the month shown in the calendar.
    // Visitors get percentages only; an admin may tick "Include USD".
    // ------------------------------------------------------------------
    let lastRows = [];
    const H2C_URL = "https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js";
    function loadHtml2Canvas() {
        if (window.html2canvas) return Promise.resolve();
        return new Promise((resolve, reject) => {
            const s = document.createElement("script");
            s.src = H2C_URL;
            // the browser refuses the file if it was changed on the CDN
            s.integrity = "sha384-ZZ1pncU3bQe8y31yfZdMFdSpttDoPmOZg2wguVK9almUodir1PghgT0eY7Mrty8H";
            s.crossOrigin = "anonymous";
            s.onload = () => resolve();
            s.onerror = () => reject(new Error("Could not load the picture tool. Check your internet connection."));
            document.head.appendChild(s);
        });
    }

    const X = {
        bg: "#0a0d14", panel: "#121722", panel2: "#0e121b", line: "rgba(217, 189, 122, 0.22)",
        gold: "#d9bd7a", goldSoft: "#b89a5e", head: "#eef0f4", text: "#a3a9b6", dim: "#6c7383",
        green: "#22c55e", red: "#f05252", blue: "#60a5fa",
        winBg: "rgba(34, 197, 94, 0.14)", winBd: "rgba(34, 197, 94, 0.45)",
        lossBg: "rgba(240, 82, 82, 0.14)", lossBd: "rgba(240, 82, 82, 0.45)",
        beBg: "rgba(96, 165, 250, 0.14)", beBd: "rgba(96, 165, 250, 0.45)",
        noneBg: "#0c1018", noneBd: "rgba(255, 255, 255, 0.06)",
        font: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    };
    const xEsc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const xPct = (v) => (v === null || !Number.isFinite(v) ? "—" : fmtPct(v));
    const xTone = (v) => (v > 0.0049 ? X.green : v < -0.0049 ? X.red : X.blue);

    // Small cumulative % area chart for the month, drawn on a canvas (coloured by direction)
    function drawExportChart(cv, monthDates) {
        const w = 380, h = 150, k = 2;
        cv.width = w * k; cv.height = h * k;
        const ctx = cv.getContext("2d");
        ctx.scale(k, k);
        const pts = [0];
        let g = 1;
        monthDates.forEach((ds) => { const p = pctByDate.get(ds); if (p !== null && Number.isFinite(p)) g *= 1 + p / 100; pts.push((g - 1) * 100); });
        if (pts.length < 2) return;
        const lo = Math.min(0, ...pts), hi = Math.max(0, ...pts), rng = hi - lo || 1;
        const pad = 10;
        const x = (i) => pad + (i / (pts.length - 1)) * (w - pad * 2);
        const y = (v) => pad + (h - pad * 2) - ((v - lo) / rng) * (h - pad * 2);
        const zero = y(0);
        const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
        ctx.setLineDash([4, 5]);
        ctx.strokeStyle = "rgba(184,154,94,0.5)";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(pad, zero); ctx.lineTo(w - pad, zero); ctx.stroke();
        ctx.setLineDash([]);
        for (let i = 1; i < pts.length; i++) {
            const c = xTone(pts[i] - pts[i - 1]);
            const grad = ctx.createLinearGradient(0, pad, 0, h - pad);
            grad.addColorStop(0, rgba(c, 0.28)); grad.addColorStop(1, rgba(c, 0.02));
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(x(i - 1), y(pts[i - 1])); ctx.lineTo(x(i), y(pts[i])); ctx.lineTo(x(i), zero); ctx.lineTo(x(i - 1), zero);
            ctx.closePath(); ctx.fill();
            ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.lineCap = "round";
            ctx.beginPath(); ctx.moveTo(x(i - 1), y(pts[i - 1])); ctx.lineTo(x(i), y(pts[i])); ctx.stroke();
        }
        pts.forEach((v, i) => {
            ctx.beginPath(); ctx.arc(x(i), y(v), i ? 4.5 : 4, 0, Math.PI * 2);
            ctx.fillStyle = X.bg; ctx.fill();
            ctx.beginPath(); ctx.arc(x(i), y(v), i ? 3.2 : 2.8, 0, Math.PI * 2);
            ctx.fillStyle = i ? xTone(v - pts[i - 1]) : X.gold; ctx.fill();
        });
    }

    function buildExportNode(includeUsd) {
        const { y: yr, m } = view;
        const prefix = `${yr}-${pad2(m + 1)}`;
        const monthName = `${MONTHS[m]} ${yr}`;
        const traded = days.filter((d) => d.date.startsWith(prefix));
        const monthDates = Array.from(pctByDate.keys()).filter((ds) => ds.startsWith(prefix)).sort();
        const hasPct = monthDates.some((ds) => pctByDate.get(ds) !== null);
        const net = hasPct ? compoundPct(pctList(monthDates)) : null;
        const wins = traded.filter((d) => d.result === "win").length;
        const losses = traded.filter((d) => d.result === "loss").length;
        const evens = traded.length - wins - losses;
        const winRate = traded.length ? (wins / traded.length) * 100 : 0;
        const pips = round2(traded.reduce((s, d) => s + d.pips, 0));
        const usdTotal = round2(traded.reduce((s, d) => s + usdOf(d.date), 0));
        const usd = (v) => (v > 0 ? "+" : v < 0 ? MINUS : "") + "$" + Math.abs(v).toLocaleString("en-US", { maximumFractionDigits: 2 });
        const host = /^https?:$/.test(location.protocol) && !/^(localhost|127\.)/.test(location.hostname) ? location.hostname.replace(/^www\./, "") : "spacfx.com";
        const generated = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

        // Calendar grid
        const startOffset = new Date(yr, m, 1).getDay();
        const dim = new Date(yr, m + 1, 0).getDate();
        const weeks = Math.ceil((startOffset + dim) / 7);
        const gap = 10;
        const rowH = Math.min(118, Math.floor((560 - (weeks - 1) * gap) / weeks));
        let cells = "";
        for (let i = 0; i < weeks * 7; i++) {
            const dn = i - startOffset + 1;
            if (dn < 1 || dn > dim) { cells += `<div></div>`; continue; }
            const ds = `${prefix}-${pad2(dn)}`;
            const d = byDate.get(ds);
            if (!d) {
                cells += `<div class="xc none"><span class="xn">${dn}</span>${noTradeDates.has(ds) ? `<span class="xt">No trading</span>` : ""}</div>`;
                continue;
            }
            const main = d.pct !== null ? fmtPct(d.pct) : `${fPips(d.pips)} pips`;
            const col = d.result === "win" ? X.green : d.result === "loss" ? X.red : X.blue;
            cells += `<div class="xc ${d.result}"><span class="xn">${dn}</span>` +
                `<span class="xp" style="color:${col}">${main}</span>` +
                ((d.trades || includeUsd)
                    ? `<span class="xt">${d.trades ? `${d.trades} trade${d.trades === 1 ? "" : "s"}` : ""}` +
                      `${includeUsd ? `${d.trades ? " · " : ""}<b style="color:${col}">${usd(usdOf(ds))}</b>` : ""}</span>`
                    : "") +
                `</div>`;
        }

        const node = document.createElement("div");
        node.id = "spxExport";
        node.setAttribute("aria-hidden", "true");
        node.style.cssText = "position:fixed;left:0;top:0;width:1080px;height:1350px;z-index:-1;pointer-events:none;visibility:hidden;overflow:hidden;";
        node.innerHTML = `
<style>
#spxExport *{box-sizing:border-box;margin:0;padding:0}
#spxExport .xw{width:1080px;height:1350px;padding:54px 56px 44px;background:radial-gradient(ellipse at 15% 0%,rgba(217,189,122,0.10),transparent 45%),linear-gradient(170deg,#0d111a 0%,${X.bg} 60%,#080a10 100%);font-family:${X.font};color:${X.text};display:flex;flex-direction:column}
#spxExport .xh{display:flex;justify-content:space-between;align-items:flex-end;padding-bottom:22px;border-bottom:1px solid ${X.line}}
#spxExport .xlogo{font-size:38px;font-weight:800;letter-spacing:6px;text-transform:uppercase;color:${X.gold};line-height:1}
#spxExport .xtag{font-size:13px;letter-spacing:5px;color:${X.text};margin-top:10px}
#spxExport .xhr{text-align:right}
#spxExport .xlab{font-size:13px;font-weight:700;letter-spacing:3.5px;color:${X.gold};text-transform:uppercase}
#spxExport .xmonth{font-size:34px;font-weight:800;color:${X.head};margin-top:8px}
#spxExport .xhero{display:flex;justify-content:space-between;align-items:center;margin-top:30px;padding:28px 34px;background:${X.panel};border:1px solid ${X.line};border-radius:18px}
#spxExport .xbig{font-size:104px;font-weight:800;line-height:1;margin-top:10px;letter-spacing:-2px}
#spxExport .xsub{font-size:16px;color:${X.dim};margin-top:12px}
#spxExport .xstats{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-top:22px}
#spxExport .xs{background:${X.panel2};border:1px solid ${X.line};border-radius:14px;padding:18px 20px}
#spxExport .xs .xlab{font-size:12px;letter-spacing:2.5px}
#spxExport .xs b{display:block;font-size:34px;font-weight:800;color:${X.head};margin-top:10px;white-space:nowrap}
#spxExport .xcal{margin-top:22px;flex:1;display:flex;flex-direction:column}
#spxExport .xdow{display:grid;grid-template-columns:repeat(7,1fr);gap:${gap}px;margin-bottom:10px}
#spxExport .xdow span{text-align:center;font-size:13px;font-weight:700;letter-spacing:2px;color:${X.dim}}
#spxExport .xgrid{display:grid;grid-template-columns:repeat(7,1fr);grid-auto-rows:${rowH}px;gap:${gap}px}
#spxExport .xc{border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;border:1px solid ${X.noneBd};background:${X.noneBg};position:relative}
#spxExport .xc.win{background:${X.winBg};border-color:${X.winBd}}
#spxExport .xc.loss{background:${X.lossBg};border-color:${X.lossBd}}
#spxExport .xc.even{background:${X.beBg};border-color:${X.beBd}}
#spxExport .xn{font-size:15px;font-weight:700;color:${X.text}}
#spxExport .xp{font-size:24px;font-weight:800;margin-top:auto;white-space:nowrap}
#spxExport .xt{font-size:12.5px;color:${X.dim};margin-top:3px;white-space:nowrap}
#spxExport .xu{font-size:13px;font-weight:700;margin-top:2px;white-space:nowrap}
#spxExport .xleg{display:flex;gap:26px;margin-top:16px;font-size:14px;color:${X.text}}
#spxExport .xleg i{display:inline-block;width:14px;height:14px;border-radius:4px;margin-right:8px;vertical-align:-2px;border:1px solid}
#spxExport .xf{display:flex;justify-content:space-between;align-items:flex-end;margin-top:22px;padding-top:18px;border-top:1px solid ${X.line};font-size:13px;color:${X.dim}}
#spxExport .xf b{display:block;font-size:13px;letter-spacing:3.5px;color:${X.gold};margin-bottom:6px}
#spxExport .xf .r{text-align:right}
#spxExport .xf .site{font-size:15px;font-weight:700;color:${X.head};margin-bottom:6px}
</style>
<div class="xw">
  <div class="xh">
    <div><div class="xlogo">Eshow Trades</div><div class="xtag">MARKET MASTERY</div></div>
    <div class="xhr"><div class="xlab">Monthly Performance · XAU/USD</div><div class="xmonth">${xEsc(monthName)}</div></div>
  </div>
  <div class="xhero">
    <div>
      <div class="xlab">Net Return</div>
      <div class="xbig" style="color:${net === null ? X.head : xTone(net)}">${net === null ? `${fPips(pips)} pips` : xPct(net)}</div>
      <div class="xsub">Compounded · ${plural(traded.length, "trading day")}${includeUsd ? ` · <span style="color:${xTone(usdTotal)};font-weight:700">${usd(usdTotal)}</span>` : ""}</div>
    </div>
    <canvas id="spxChart" style="width:380px;height:150px;display:block"></canvas>
  </div>
  <div class="xstats">
    <div class="xs"><div class="xlab">Day Win Rate</div><b>${winRate.toFixed(1)}%</b></div>
    <div class="xs"><div class="xlab">Win / Loss / BE</div><b><span style="color:${X.green}">${wins}</span> / <span style="color:${X.red}">${losses}</span> / <span style="color:${X.blue}">${evens}</span></b></div>
    <div class="xs"><div class="xlab">Trading Days</div><b>${traded.length}</b></div>
    <div class="xs"><div class="xlab">Net Pips</div><b style="color:${xTone(pips)}">${fPips(pips)}</b></div>
  </div>
  <div class="xcal">
    <div class="xdow">${DOW.map((d) => `<span>${d.toUpperCase()}</span>`).join("")}</div>
    <div class="xgrid">${cells}</div>
    <div class="xleg">
      <span><i style="background:${X.winBg};border-color:${X.winBd}"></i>Profit</span>
      <span><i style="background:${X.lossBg};border-color:${X.lossBd}"></i>Loss</span>
      <span><i style="background:${X.beBg};border-color:${X.beBd}"></i>Break-even</span>
      <span><i style="background:${X.noneBg};border-color:${X.noneBd}"></i>No trading</span>
    </div>
  </div>
  <div class="xf">
    <div><b>VERIFIED DAILY JOURNAL</b>Net realized results after costs · Generated ${xEsc(generated)}</div>
    <div class="r"><div class="site">${xEsc(host)}</div>Past performance does not guarantee future results.</div>
  </div>
</div>`;
        drawExportChart(node.querySelector("#spxChart"), monthDates);
        return { node, monthName };
    }

    async function downloadSnapshot() {
        const btn = $("tpdJournalBtn");
        const label = btn.querySelector("span");
        const usdBox = $("tpdExportUsd");
        const includeUsd = !!(isAdmin && usdBox && usdBox.checked && usdByDate.size);
        label.textContent = "Preparing image…";
        btn.disabled = true;
        btn.setAttribute("aria-busy", "true");
        let node = null;
        try {
            await loadHtml2Canvas();
            const built = buildExportNode(includeUsd);
            node = built.node;
            document.body.appendChild(node);
            // Make sure fonts are ready so text is never cut off or blurry
            if (document.fonts && document.fonts.ready) {
                try {
                    await Promise.all([
                        document.fonts.load(`800 104px ${X.font}`),
                        document.fonts.load(`700 16px ${X.font}`),
                        document.fonts.load(`400 16px ${X.font}`),
                    ]);
                    await document.fonts.ready;
                } catch (e) { /* system fonts: nothing to load */ }
            }
            await new Promise((r) => setTimeout(r, 60));

            const canvas = await window.html2canvas(node, {
                scale: 2,
                width: 1080,
                height: 1350,
                windowWidth: 1080,
                windowHeight: 1350,
                scrollX: 0,
                scrollY: 0,
                backgroundColor: X.bg,
                logging: false,
                useCORS: true,
                onclone: (doc) => { const c = doc.getElementById("spxExport"); if (c) c.style.visibility = "visible"; },
            });
            const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
            if (!blob) throw new Error("The picture could not be created.");
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `EshowTrades-PnL-${MONTHS[view.m]}-${view.y}.png`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 4000);
            label.textContent = "Saved ✓";
        } catch (err) {
            console.warn("Picture download failed:", err);
            label.textContent = "Download failed";
        } finally {
            if (node) node.remove();
            btn.disabled = false;
            btn.removeAttribute("aria-busy");
            setTimeout(() => { label.textContent = "Download Image"; }, 2500);
        }
    }
    if ($("tpdJournalBtn")) $("tpdJournalBtn").addEventListener("click", downloadSnapshot);

    // Loads published days (pips, R, trades, status) for everyone. USD is used only
    // when the database sends it (admins, or everyone if the admin allows it).
    let checkSeq = 0;
    async function loadData() {
        const seq = ++checkSeq;
        const supabase = window.SPACFX && window.SPACFX.getClient ? window.SPACFX.getClient() : null;
        if (!supabase) { loaded = true; rerender(); return; }
        try {
            const { data: rows, error } = await supabase.rpc("get_published_performance");
            if (seq !== checkSeq) return;
            if (error) throw error;
            const first = !loaded;
            lastRows = rows || [];
            setRecords(rows);
            S = computeStats();
            loaded = true;
            if (first) jumpToLatest();

            let admin = false;
            const { data: { session } } = await supabase.auth.getSession();
            if (session) {
                const res = await supabase.rpc("is_admin");
                if (seq !== checkSeq) return;
                admin = !res.error && res.data === true;
            }
            // The database sends USD only to admins, or to everyone when the admin
            // has switched "Public USD Returns" on (amounts_visible = true).
            const publicUsd = !admin && (rows || []).length > 0 && rows.every((r) => r.amounts_visible === true);
            if (admin || publicUsd) {
                usdByDate = new Map((rows || [])
                    .filter((r) => r.daily_net_pnl !== null && r.daily_net_pnl !== undefined)
                    .map((r) => [String(r.trading_date).slice(0, 10), toNum(r.daily_net_pnl)]));
            } else {
                usdByDate = new Map();
            }
            isAdmin = admin;
            showUsd = admin || publicUsd;
            if (!admin) hideUsd = false;
            syncAdminTools();
            rerender();
        } catch (err) {
            console.warn("Eshow Trades dashboard: could not load published days.", err && err.message ? err.message : err);
            loaded = true;
            setPublicMode();
            rerender();
        }
    }

    // ------------------------------------------------------------------
    // ENTRANCE ANIMATIONS (count-up stats, chart draw-in)
    // ------------------------------------------------------------------
    let finishNow = false; // set while a picture is taken: jump every animation to its end
    function animate(duration, step) {
        const t0 = performance.now();
        const frameFn = (t) => {
            const p = finishNow ? 1 : Math.min(1, (t - t0) / duration);
            step(1 - Math.pow(1 - p, 3));
            if (p < 1) requestAnimationFrame(frameFn);
        };
        requestAnimationFrame(frameFn);
    }

    function onFirstView(el, fn) {
        if (REDUCED_MOTION || !("IntersectionObserver" in window)) { fn(); return; }
        const io = new IntersectionObserver((entries) => {
            if (entries.some((e) => e.isIntersecting)) { io.disconnect(); fn(); }
        }, { threshold: 0.2 });
        io.observe(el);
    }

    // Initial render ("Loading…"); data arrives from loadData()
    syncAdminTools();
    renderRange();
    renderStats(statsT);
    chartMeta();
    drawCharts();
    renderCalendar();

    onFirstView($("tpdStats"), () => {
        if (REDUCED_MOTION) { renderStats(1); return; }
        animate(1000, (t) => renderStats(t));
    });

    onFirstView(document.querySelector(".tpd-top"), () => {
        if (REDUCED_MOTION) { chartP = 1; drawCharts(); return; }
        animate(1200, (t) => { chartP = t; drawCharts(); });
    });

    // Admin detection: now, and whenever the sign-in state changes (e.g. logout in admin.html)
    loadData();
    try {
        const client = window.SPACFX && window.SPACFX.getClient ? window.SPACFX.getClient() : null;
        if (client) client.auth.onAuthStateChange(() => { setTimeout(loadData, 0); });
    } catch (e) { /* auth listener is optional */ }

    let resizeTimer;
    window.addEventListener("resize", () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(drawCharts, 100);
    });
    document.addEventListener("spacfx:themechange", drawCharts);
    // The dashboard starts collapsed on performance.html; size the charts once it is opened
    document.addEventListener("spacfx:dashboardshown", () => requestAnimationFrame(drawCharts));
})();
