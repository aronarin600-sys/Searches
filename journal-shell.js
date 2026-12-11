/* ==========================================================================
   Eshow Trades — journal shell (shared by every journal page)
   Draws the left icon row, the left menu panel and the top bar, and the
   "Coming soon" pages. The journal's own code (journal.html) connects to the
   same element ids it always used: importBtn, addBtn, acctBtn, setBtn,
   sideTools, sideNav, dlWrap/dlBtn/dlMenu, acctSel, unitSeg, title,
   userInitial, userName, lastup.
   ========================================================================== */
(function () {
  "use strict";
  // Menu panel: [view id, label, lucide icon, soon badge?]
  var MENU = [
    ["dash", "Dashboard", "layout-dashboard"],
    ["journal", "Day View", "calendar"],
    ["trades", "Trades", "candlestick-chart"],
    ["notebook", "Notebook", "notebook"],
    ["reports", "Reports", "bar-chart"],
    ["strategies", "Strategies", "clipboard-check"],
    "divider",
    ["replay", "Trade Replay", "play-circle", true],
    ["progress", "Progress Tracker", "line-chart", true],
    ["resources", "Resources", "book", true]
  ];
  // Icon row pages
  var RAIL = [
    ["dash", "Journal", "pencil"],
    ["backtesting", "Backtesting", "flask-conical"],
    ["mentor", "Mentor", "users"],
    ["university", "University", "graduation-cap"]
  ];
  // Pages that are not built yet
  var SOON = {
    notebook: ["Notebook", "notebook"], strategies: ["Strategies", "clipboard-check"],
    replay: ["Trade Replay", "play-circle"], progress: ["Progress Tracker", "line-chart"], resources: ["Resources", "book"],
    backtesting: ["Backtesting", "flask-conical"], mentor: ["Mentor", "users"], university: ["University", "graduation-cap"]
  };
  var TITLES = { dash: "Dashboard", journal: "Day View", trades: "Trades", reports: "Reports" };
  Object.keys(SOON).forEach(function (k) { TITLES[k] = SOON[k][0]; });
  var JOURNAL_VIEWS = ["dash", "journal", "trades", "reports", "notebook", "strategies", "replay", "progress", "resources"];

  var ic = function (name, cls) { return '<i data-lucide="' + name + '"' + (cls ? ' class="' + cls + '"' : "") + ' aria-hidden="true"></i>'; };
  var $ = function (id) { return document.getElementById(id); };

  // ---------- 1) icon row ----------
  var rail = '<a class="jlogo" href="index.html" aria-label="Eshow Trades home"><img src="eshow-mark.svg" alt="" width="34" height="34"></a>' +
    RAIL.map(function (r) { return '<a class="jrail-btn" href="#' + r[0] + '" data-v="' + r[0] + '" data-rail="' + r[0] + '" data-tip="' + r[1] + '" aria-label="' + r[1] + '">' + ic(r[2]) + "</a>"; }).join("") +
    '<div class="jrail-bottom">' +
      '<a class="jrail-btn" href="index.html" data-tip="Back to website" aria-label="Back to website">' + ic("house") + "</a>" +
      '<button class="jrail-btn" type="button" id="acctBtn" data-tip="Accounts" aria-label="Accounts">' + ic("settings") + "</button>" +
      '<button class="jrail-btn" type="button" id="setBtn" data-tip="Name &amp; Colours" aria-label="Name and colours">' + ic("palette") + "</button>" +
      '<button class="jrail-btn" type="button" id="bellBtn" data-tip="Notifications" aria-label="Notifications">' + ic("bell") + '<span class="jbadge" aria-hidden="true"></span></button>' +
      '<div class="javatar" id="userAvatar" title="Private journal">T</div><div class="jname" id="railName"></div><span id="userName" hidden>Trader</span>' +
    "</div>";

  // ---------- 2) menu panel ----------
  var menu = '<div class="jmenu-top"><div><div class="jbrand" aria-label="Eshow Trades">eshowtrades</div><div class="jbrand-sub">TRADING JOURNAL</div></div>' +
      '<button class="jcollapse" type="button" id="jCollapse" aria-label="Hide menu" data-tip="Hide menu">' + ic("chevrons-left") + "</button></div>" +
    '<div class="jadd" id="sideTools" hidden>' +
      '<button class="jadd-btn jadd-primary" type="button" id="jAddBtn" aria-haspopup="true" aria-expanded="false">' + ic("plus", "jadd-ic") + "<span>Add Trade</span>" + ic("chevron-down", "jchev") + "</button>" +
      '<div class="jpop jadd-menu" id="jAddMenu" hidden role="menu">' +
        '<button type="button" role="menuitem" id="importBtn">' + ic("download") + "Import MT5 Report</button>" +
        '<button type="button" role="menuitem" id="addBtn">' + ic("pencil") + "Add trade manually</button>" +
      "</div>" +
    "</div>" +
    '<nav class="nav jnav" aria-label="Journal sections" id="sideNav" hidden>' +
      MENU.map(function (m) {
        if (m === "divider") return '<div class="jdivider" role="separator"></div>';
        return '<a href="#' + m[0] + '" data-v="' + m[0] + '">' + ic(m[2]) + '<span>' + m[1] + "</span>" + (m[3] ? '<em class="jsoon">SOON</em>' : "") + "</a>";
      }).join("") +
    "</nav>";

  // ---------- 3) top bar ----------
  var ranges = [["today", "Today"], ["week", "This week"], ["month", "This month"], ["lastmonth", "Last month"], ["year", "This year"], ["all", "All time"], ["custom", "Custom"]];
  var top = '<h1 id="title">Dashboard</h1><span id="lastup" hidden></span>' +
    '<div class="jtools">' +
      // a) $ / % pill (drives the journal's existing $/% buttons)
      '<button class="jctl jpillunit" type="button" id="unitPill" aria-label="Show results in $ or %" data-tip="Show $ or %"><b id="unitPillDot">$</b>' + ic("chevron-down", "jchev") + "</button>" +
      '<div class="seg" id="unitSeg" hidden><button type="button" data-unit="usd">$</button><button type="button" data-unit="pct">%</button></div>' +
      // b) joined group: Filters · Date range · Account
      '<div class="jgroup">' +
        '<div class="jdrop"><button class="jctl jg" type="button" id="fltBtn" aria-haspopup="true" aria-expanded="false">' + ic("filter") + '<span id="fltLabel">Filters</span>' + ic("chevron-down", "jchev") + "</button>" +
          '<div class="jpop jfilter" id="fltPop" hidden>' +
            '<label>Symbol<select id="fltSym"><option value="">All symbols</option></select></label>' +
            '<label>Side<select id="fltSide"><option value="">Buy &amp; Sell</option><option value="Buy">Buy</option><option value="Sell">Sell</option></select></label>' +
            '<label>Result<select id="fltRes"><option value="">Win &amp; Loss</option><option value="win">Win</option><option value="loss">Loss</option><option value="be">Break-even</option></select></label>' +
            '<label>Session (entry)<select id="fltSes"><option value="">All sessions</option><option value="Asia">Asia</option><option value="London">London</option><option value="New York">New York</option></select></label>' +
            '<div class="jpop-actions"><button type="button" class="jlink" id="fltClear">Clear</button><button type="button" class="jok" id="fltApply">Apply</button></div>' +
          "</div></div>" +
        '<div class="jdrop"><button class="jctl jg" type="button" id="drBtn" aria-haspopup="true" aria-expanded="false">' + ic("calendar") + '<span id="drLabel">Date range</span>' + ic("chevron-down", "jchev") + "</button>" +
          '<div class="jpop jrange" id="drPop" hidden>' +
            ranges.map(function (r) { return '<label class="jradio"><input type="radio" name="jdr" value="' + r[0] + '"' + (r[0] === "all" ? " checked" : "") + "> " + r[1] + "</label>"; }).join("") +
            '<div class="jcustom" id="drCustom" hidden><label>From<input type="date" id="drFrom"></label><label>To<input type="date" id="drTo"></label></div>' +
            '<div class="jpop-actions"><button type="button" class="jok" id="drApply">Apply</button></div>' +
          "</div></div>" +
        '<div class="jdrop jacct">' + ic("wallet", "jacct-ic") + '<select class="acctsel jctl jg" id="acctSel" aria-label="Trading account" hidden></select><span class="jacct-empty" id="acctEmpty">All accounts</span>' + ic("chevron-down", "jchev jacct-chev") + "</div>" +
      "</div>" +
      // dark / light journal switch
      '<button class="jctl jsq" type="button" id="modeBtn" aria-label="Switch dark or light mode" data-tip="Dark / light">' + ic("moon", "jmode-light") + ic("sun", "jmode-dark") + "</button>" +
      // c) Download (same function as before)
      '<div class="dl jdl" id="dlWrap" hidden>' +
        '<button class="jctl jsq" type="button" id="dlBtn" aria-haspopup="true" aria-expanded="false" aria-label="Download" data-tip="Download">' + ic("download") + "</button>" +
        '<div class="dlmenu" id="dlMenu" hidden role="menu">' +
          '<div class="dlgrp"><div class="dlgt">&#128247; Full dashboard photo (PNG)<small>Stats, charts, recent trades and calendar</small></div><div class="dlpair"><button type="button" role="menuitem" data-dl="image" class="dlmain">&#9728;&#65039; Light</button><button type="button" role="menuitem" data-dl="image-dark" class="dlnight">&#127769; Dark</button></div></div>' +
          '<div class="dlgrp"><div class="dlgt">&#128197; Calendar only photo (PNG)<small>Daily P&amp;L calendar with week results</small></div><div class="dlpair"><button type="button" role="menuitem" data-dl="calendar">&#9728;&#65039; Light</button><button type="button" role="menuitem" data-dl="calendar-dark" class="dlnight">&#127769; Dark</button></div></div>' +
          '<button type="button" role="menuitem" data-dl="trades">Trades<small>Spreadsheet (CSV) · every trade with notes</small></button>' +
          '<button type="button" role="menuitem" data-dl="days">Daily summary<small>Spreadsheet (CSV) · one row per day</small></button>' +
        "</div>" +
      "</div>" +
      // d) Ask Eshow AI (name only for now)
      '<button class="jai" type="button" id="aiBtn">' + ic("sparkles") + "Ask Eshow AI</button>" +
    "</div>";

  $("jsRail").innerHTML = rail;
  $("jsMenu").innerHTML = menu;
  $("jsTopbar").innerHTML = top;

  // ---------- small helpers ----------
  var say = function (msg) { if (window.__jToast) window.__jToast(msg); };
  var closePops = function (except) {
    ["jAddMenu", "fltPop", "drPop"].forEach(function (id) { if (id !== except) { $(id).hidden = true; } });
    ["jAddBtn", "fltBtn", "drBtn"].forEach(function (id) { var b = $(id); if (b && (!except || b.parentNode.querySelector("#" + except) === null)) b.setAttribute("aria-expanded", "false"); });
  };
  var toggle = function (btnId, popId) {
    $(btnId).addEventListener("click", function (e) { e.stopPropagation(); var p = $(popId), open = p.hidden; closePops(popId); p.hidden = !open; $(btnId).setAttribute("aria-expanded", String(open)); });
  };
  toggle("jAddBtn", "jAddMenu");
  toggle("fltBtn", "fltPop");
  toggle("drBtn", "drPop");
  document.addEventListener("click", function (e) { if (!e.target.closest(".jpop") && !e.target.closest(".jadd-btn") && !e.target.closest(".jg")) closePops(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closePops(); });
  $("importBtn").addEventListener("click", function () { closePops(); });
  $("addBtn").addEventListener("click", function () { closePops(); });

  // collapse the menu panel (remembered)
  var app = document.querySelector(".app");
  var setCollapsed = function (on) {
    app.classList.toggle("jcollapsed", on);
    try { localStorage.setItem("ESHOW_JOURNAL_MENU", on ? "collapsed" : "open"); } catch (e) { /* optional */ }
  };
  try { if (localStorage.getItem("ESHOW_JOURNAL_MENU") === "collapsed") app.classList.add("jcollapsed"); } catch (e) { /* optional */ }
  $("jCollapse").addEventListener("click", function () { setCollapsed(true); });
  // in the icon row, clicking Journal while the menu is hidden opens it again
  // (on small screens it shows / hides the menu panel instead)
  document.querySelector('[data-rail="dash"]').addEventListener("click", function () {
    if (window.innerWidth <= 900) { app.classList.toggle("jopen"); return; }
    if (app.classList.contains("jcollapsed")) setCollapsed(false);
  });
  $("sideNav").addEventListener("click", function () { if (window.innerWidth <= 900) app.classList.remove("jopen"); });

  // $ / % pill → the journal's existing buttons
  $("unitPill").addEventListener("click", function () { document.dispatchEvent(new CustomEvent("jshell:toggleunit")); });
  $("modeBtn").addEventListener("click", function () { document.dispatchEvent(new CustomEvent("jshell:togglemode")); });

  // filters + date range → tell the journal
  var send = function () {
    var r = document.querySelector('input[name="jdr"]:checked');
    document.dispatchEvent(new CustomEvent("jshell:filters", { detail: {
      sym: $("fltSym").value, side: $("fltSide").value, res: $("fltRes").value, ses: $("fltSes").value,
      range: r ? r.value : "all", from: $("drFrom").value, to: $("drTo").value } }));
  };
  document.querySelectorAll('input[name="jdr"]').forEach(function (i) { i.addEventListener("change", function () { $("drCustom").hidden = i.value !== "custom" || !i.checked; }); });
  $("fltApply").addEventListener("click", function () { closePops(); send(); });
  $("fltClear").addEventListener("click", function () { $("fltSym").value = ""; $("fltSide").value = ""; $("fltRes").value = ""; $("fltSes").value = ""; closePops(); send(); });
  $("drApply").addEventListener("click", function () { closePops(); send(); });

  $("aiBtn").addEventListener("click", function () { say("Eshow AI – coming soon"); });
  $("bellBtn").addEventListener("click", function () { say("No notifications yet."); });

  // ---------- public helpers for journal.html ----------
  window.JShell = {
    titles: TITLES,
    isSoon: function (v) { return !!SOON[v]; },
    // highlight the menu item + icon row for the page being shown
    setActive: function (v) {
      document.querySelectorAll("#sideNav a").forEach(function (a) { a.classList.toggle("on", a.getAttribute("data-v") === v); });
      var railKey = JOURNAL_VIEWS.indexOf(v) >= 0 ? "dash" : v;
      document.querySelectorAll("[data-rail]").forEach(function (a) { a.classList.toggle("on", a.getAttribute("data-rail") === railKey); });
      $("title").textContent = TITLES[v] || "Dashboard";
    },
    // the "Coming soon" card for a page
    soonHtml: function (v) {
      var s = SOON[v] || ["Coming soon", "sparkles"];
      return '<div class="jsoon-card">' + ic(s[1], "jsoon-ic") + "<h2>" + s[0] + "</h2><p>Coming soon. This feature is under development.</p></div>";
    },
    setSymbols: function (list) {
      var sel = $("fltSym"), keep = sel.value;
      sel.innerHTML = '<option value="">All symbols</option>' + list.map(function (s) { var e = String(s).replace(/[&<>"]/g, ""); return '<option value="' + e + '">' + e + "</option>"; }).join("");
      sel.value = list.indexOf(keep) >= 0 ? keep : "";
    },
    setLabels: function (filterCount, rangeLabel) {
      $("fltLabel").textContent = filterCount ? "Filters (" + filterCount + ")" : "Filters";
      $("drLabel").textContent = rangeLabel || "Date range";
    },
    setUnit: function (unit, pctReady) { $("unitPillDot").textContent = unit === "pct" ? "%" : "$"; $("unitPill").classList.toggle("jdim", !pctReady && unit !== "pct"); },
    icons: function () { if (window.lucide && window.lucide.createIcons) window.lucide.createIcons(); }
  };
  window.JShell.icons();
})();
