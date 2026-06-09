/* Studios EDRA — site behaviour.
   Modules are independent: a failure in one never breaks the others. */
(function () {
  "use strict";

  var CFG = window.EDRA_CONFIG || {};
  var TZ = CFG.timezone || "Europe/Athens";

  /* ================= date helpers (all in Athens time) ================= */

  var ymdFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

  function athensYMD(date) { return ymdFmt.format(date); } // "YYYY-MM-DD"

  function parts(ymd) {
    var p = ymd.split("-");
    return { y: +p[0], m: +p[1], d: +p[2] };
  }

  // UTC-noon anchor makes day arithmetic immune to DST shifts.
  function ymdToDate(ymd) {
    var p = parts(ymd);
    return new Date(Date.UTC(p.y, p.m - 1, p.d, 12));
  }

  function dateToYMD(date) {
    return date.getUTCFullYear() + "-" +
      String(date.getUTCMonth() + 1).padStart(2, "0") + "-" +
      String(date.getUTCDate()).padStart(2, "0");
  }

  function addDays(ymd, n) {
    var d = ymdToDate(ymd);
    d.setUTCDate(d.getUTCDate() + n);
    return dateToYMD(d);
  }

  function nightsBetween(a, b) {
    return Math.round((ymdToDate(b) - ymdToDate(a)) / 86400000);
  }

  var displayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
  function fmtDisplay(ymd) { return displayFmt.format(ymdToDate(ymd)); }

  var ariaFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });
  function fmtAria(ymd) { return ariaFmt.format(ymdToDate(ymd)); }

  var monthFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "long", year: "numeric" });

  var TODAY = athensYMD(new Date());

  /* ================= nav toggle ================= */

  try {
    var toggle = document.getElementById("nav-toggle");
    var nav = document.getElementById("site-nav");
    if (toggle && nav) {
      toggle.addEventListener("click", function () {
        var open = nav.classList.toggle("open");
        toggle.setAttribute("aria-expanded", open ? "true" : "false");
      });
      nav.addEventListener("click", function (e) {
        if (e.target.tagName === "A") {
          nav.classList.remove("open");
          toggle.setAttribute("aria-expanded", "false");
        }
      });
    }
  } catch (e) { console.error("nav:", e); }

  /* ================= footer year ================= */

  try {
    var yearEl = document.getElementById("year");
    if (yearEl) yearEl.textContent = String(new Date().getFullYear());
  } catch (e) { console.error("year:", e); }

  /* ================= gallery lightbox ================= */

  try {
    var items = Array.prototype.slice.call(document.querySelectorAll(".gallery-item"));
    var lightbox = document.getElementById("lightbox");
    var lbImg = document.getElementById("lb-img");
    var lbCount = document.getElementById("lb-count");
    var lbIndex = 0;

    function showLB(i) {
      lbIndex = (i + items.length) % items.length;
      var btn = items[lbIndex];
      var thumb = btn.querySelector("img");
      lbImg.src = btn.getAttribute("data-full");
      lbImg.alt = thumb ? thumb.alt : "";
      lbCount.textContent = (lbIndex + 1) + " / " + items.length;
    }

    if (lightbox && lbImg && items.length && typeof lightbox.showModal === "function") {
      var lbTrigger = null;
      items.forEach(function (btn, i) {
        btn.addEventListener("click", function () { lbTrigger = btn; showLB(i); lightbox.showModal(); });
      });
      document.getElementById("lb-close").addEventListener("click", function () { lightbox.close(); });
      document.getElementById("lb-prev").addEventListener("click", function () { showLB(lbIndex - 1); });
      document.getElementById("lb-next").addEventListener("click", function () { showLB(lbIndex + 1); });
      lightbox.addEventListener("keydown", function (e) {
        if (e.key === "ArrowLeft") showLB(lbIndex - 1);
        if (e.key === "ArrowRight") showLB(lbIndex + 1);
      });
      lightbox.addEventListener("click", function (e) {
        if (e.target === lightbox) lightbox.close(); // backdrop click
      });
      lightbox.addEventListener("close", function () {
        lbImg.src = "";
        if (lbTrigger) { lbTrigger.focus(); lbTrigger = null; }
      });
    }
  } catch (e) { console.error("lightbox:", e); }

  /* ================= availability calendar ================= */

  var cal = {
    blocked: new Set(),   // "YYYY-MM-DD" nights that are taken
    haveLive: false,      // true once real (or demo) data is loaded
    selStart: null,
    selEnd: null,         // checkout day (exclusive night-wise)
    view: 0,              // index of first visible month, 0 = current month
    focusYmd: null        // roving-tabindex position
  };

  var MONTHS_AHEAD = Math.max(2, CFG.monthsAhead || 12);
  var MAX_VIEW = MONTHS_AHEAD - 2;

  var calGrids = document.getElementById("cal-grids");
  var calTitle = document.getElementById("cal-title");
  var calStatus = document.getElementById("cal-status");
  var calNotice = document.getElementById("cal-notice");
  var btnPrev = document.getElementById("cal-prev");
  var btnNext = document.getElementById("cal-next");

  function firstOfMonthOffset(n) { // ymd of day 1, n months from current Athens month
    var t = parts(TODAY);
    var d = new Date(Date.UTC(t.y, t.m - 1 + n, 1, 12));
    return dateToYMD(d);
  }

  function notice(msg) {
    if (!calNotice) return;
    if (msg) { calNotice.textContent = msg; calNotice.hidden = false; }
    else { calNotice.hidden = true; }
  }

  function isBlocked(ymd) { return cal.blocked.has(ymd); }

  function rangeFree(a, b) { // nights [a, b)
    for (var d = a; d < b; d = addDays(d, 1)) {
      if (isBlocked(d)) return false;
    }
    return true;
  }

  function renderMonth(monthFirst) {
    var p = parts(monthFirst);
    var daysInMonth = new Date(Date.UTC(p.y, p.m, 0, 12)).getUTCDate();
    var startDow = (ymdToDate(monthFirst).getUTCDay() + 6) % 7; // Monday-first

    var html = '<div class="cal-month"><table><caption>' + monthFmt.format(ymdToDate(monthFirst)) + "</caption><thead><tr>";
    ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].forEach(function (w) { html += "<th scope=\"col\">" + w + "</th>"; });
    html += "</tr></thead><tbody><tr>";

    var cell = 0;
    for (; cell < startDow; cell++) html += "<td></td>";

    for (var day = 1; day <= daysInMonth; day++) {
      if (cell > 0 && cell % 7 === 0) html += "</tr><tr>";
      var ymd = monthFirst.slice(0, 8) + String(day).padStart(2, "0");
      var past = ymd < TODAY;
      var busy = isBlocked(ymd) && cal.haveLive;
      var cls = "day";
      var state = busy ? "booked" : "available";

      if (past) cls += " past";
      if (ymd === TODAY) cls += " today";
      if (busy) cls += " busy";

      // mid-selection, a booked day can still be a valid check-out (turnover day)
      if (busy && cal.selStart && !cal.selEnd && ymd > cal.selStart && rangeFree(cal.selStart, ymd)) {
        state = "booked, but available as your check-out day";
      }

      if (cal.selStart) {
        var end = cal.selEnd || cal.selStart;
        if (ymd === cal.selStart || ymd === cal.selEnd) { cls += " sel-edge"; state = "selected"; }
        else if (ymd > cal.selStart && ymd < end) { cls += " in-range"; state = "selected"; }
      }

      html += '<td><button type="button" class="' + cls + '" data-ymd="' + ymd + '"' +
        (past ? " disabled" : ' tabindex="' + (ymd === cal.focusYmd ? "0" : "-1") + '"') +
        ' aria-label="' + fmtAria(ymd) + " — " + state + '">' + day + "</button></td>";
      cell++;
    }
    while (cell % 7 !== 0) { html += "<td></td>"; cell++; }
    html += "</tr></tbody></table></div>";
    return html;
  }

  function visibleRange() {
    var first = firstOfMonthOffset(cal.view);
    var lastExcl = firstOfMonthOffset(cal.view + 2);
    return { first: first, lastExcl: lastExcl };
  }

  function renderCal() {
    if (!calGrids) return;
    var m1 = firstOfMonthOffset(cal.view);
    var m2 = firstOfMonthOffset(cal.view + 1);

    // keep the roving-tabindex position inside the rendered, non-past window
    var vr = visibleRange();
    if (!cal.focusYmd || cal.focusYmd < vr.first || cal.focusYmd >= vr.lastExcl || cal.focusYmd < TODAY) {
      cal.focusYmd = TODAY >= vr.first && TODAY < vr.lastExcl ? TODAY : vr.first;
    }

    var hadFocus = document.activeElement && calGrids.contains(document.activeElement);
    calGrids.innerHTML = renderMonth(m1) + renderMonth(m2);
    if (hadFocus) {
      var btn = calGrids.querySelector('button.day[data-ymd="' + cal.focusYmd + '"]');
      if (btn) btn.focus();
    }

    if (calTitle) {
      calTitle.textContent = monthFmt.format(ymdToDate(m1)) + " – " + monthFmt.format(ymdToDate(m2));
    }
    if (btnPrev) btnPrev.disabled = cal.view <= 0;
    if (btnNext) btnNext.disabled = cal.view >= MAX_VIEW;
  }

  function moveFocus(deltaDays) {
    var target = addDays(cal.focusYmd || TODAY, deltaDays);
    if (target < TODAY) target = TODAY;
    var vr = visibleRange();
    if (target < vr.first) {
      if (cal.view > 0) { cal.view--; cal.focusYmd = target; renderCal(); focusCurrent(); }
      return;
    }
    if (target >= vr.lastExcl) {
      if (cal.view < MAX_VIEW) { cal.view++; cal.focusYmd = target; renderCal(); focusCurrent(); }
      return;
    }
    cal.focusYmd = target;
    // no re-render needed: just shuffle tabindex and move focus
    var prev = calGrids.querySelector('button.day[tabindex="0"]');
    if (prev) prev.setAttribute("tabindex", "-1");
    focusCurrent();
  }

  function focusCurrent() {
    var btn = calGrids.querySelector('button.day[data-ymd="' + cal.focusYmd + '"]');
    if (btn) { btn.setAttribute("tabindex", "0"); btn.focus(); }
  }

  function announce(msg) { if (calStatus) calStatus.textContent = msg; }

  function selectionChanged(fromCalendar) {
    var ci = document.getElementById("checkin");
    var co = document.getElementById("checkout");
    if (fromCalendar) {
      if (ci) ci.value = cal.selStart || "";
      if (co) co.value = cal.selEnd || "";
    }
    var datesEl = document.getElementById("form-dates");
    if (datesEl) {
      if (cal.selStart && cal.selEnd) {
        var n = nightsBetween(cal.selStart, cal.selEnd);
        var txt = fmtDisplay(cal.selStart) + " → " + fmtDisplay(cal.selEnd) + " · " + n + (n === 1 ? " night" : " nights");
        if (cal.haveLive && !rangeFree(cal.selStart, cal.selEnd)) {
          txt += " — heads up: some of those nights look booked";
        }
        datesEl.textContent = txt;
      } else if (cal.selStart) {
        datesEl.textContent = "Check-in " + fmtDisplay(cal.selStart) + " — now pick your check-out day";
      } else {
        datesEl.textContent = "";
      }
    }
    updateWhatsApp();
    renderCal();
  }

  function onDayClick(ymd) {
    if (ymd < TODAY) return;
    cal.focusYmd = ymd;

    if (!cal.selStart || (cal.selStart && cal.selEnd)) {
      // starting a fresh selection — check-in night must be free
      if (cal.haveLive && isBlocked(ymd)) { announce("That date is booked — try another check-in day."); return; }
      cal.selStart = ymd;
      cal.selEnd = null;
      announce("Check-in " + fmtDisplay(ymd) + ". Now choose check-out.");
    } else if (ymd <= cal.selStart) {
      if (cal.haveLive && isBlocked(ymd)) { announce("That date is booked — try another check-in day."); return; }
      cal.selStart = ymd;
      announce("Check-in moved to " + fmtDisplay(ymd) + ".");
    } else if (!cal.haveLive || rangeFree(cal.selStart, ymd)) {
      // note: the checkout day itself may be busy (another guest arrives) — that's fine
      cal.selEnd = ymd;
      var n = nightsBetween(cal.selStart, cal.selEnd);
      announce(fmtDisplay(cal.selStart) + " to " + fmtDisplay(cal.selEnd) + ", " + n + (n === 1 ? " night" : " nights") + ". Send us a request below.");
    } else {
      // range crosses a booked night → restart from here if possible
      if (!isBlocked(ymd)) {
        cal.selStart = ymd;
        cal.selEnd = null;
        announce("Those dates cross a booked night — started a new selection from " + fmtDisplay(ymd) + ".");
      } else {
        announce("Those dates include booked nights — please pick a free stretch.");
        return;
      }
    }
    selectionChanged(true);
  }

  function normalizeEvents(eventList) {
    var blocked = new Set();
    (eventList || []).forEach(function (ev) {
      if (!ev || ev.status === "cancelled" || !ev.start || !ev.end) return;
      if (!ev.start.date && !ev.start.dateTime) return;
      var s, eExcl;
      if (ev.start.date) {                       // all-day event
        s = ev.start.date;
        eExcl = addDays(ev.end.date, -1);        // API end is exclusive → frees the check-out night
        if (eExcl <= s) eExcl = addDays(s, 1);   // single-day event still blocks that night
      } else {                                   // timed event — checkout encoded in end time
        var sd = new Date(ev.start.dateTime), ed = new Date(ev.end.dateTime);
        if (isNaN(sd) || isNaN(ed)) return;
        s = athensYMD(sd);
        eExcl = athensYMD(ed);
        if (eExcl <= s) eExcl = addDays(s, 1);
      }
      for (var d = s; d < eExcl; d = addDays(d, 1)) blocked.add(d);
    });
    return blocked;
  }

  function demoEvents() {
    function allDay(from, to) { return { status: "confirmed", start: { date: from }, end: { date: to } }; }
    return [
      allDay(addDays(TODAY, 3), addDays(TODAY, 8)),
      allDay(addDays(TODAY, 12), addDays(TODAY, 13)),
      allDay(addDays(TODAY, 20), addDays(TODAY, 29)),
      { status: "confirmed",
        start: { dateTime: ymdToDate(addDays(TODAY, 40)).toISOString() },
        end: { dateTime: ymdToDate(addDays(TODAY, 44)).toISOString() } }
    ];
  }

  function loadAvailability() {
    var demo = /[?&]demo=1/.test(location.search);

    if (demo) {
      cal.blocked = normalizeEvents(demoEvents());
      cal.haveLive = true;
      notice("Demo mode — this is sample availability data.");
      renderCal();
      return;
    }

    if (!CFG.calendarId || !CFG.calendarApiKey) {
      notice("Live availability isn’t connected yet — pick your dates anyway and we’ll confirm them personally.");
      renderCal();
      return;
    }

    var timeMin = new Date().toISOString();
    var timeMax = ymdToDate(addDays(TODAY, 370)).toISOString();
    var url = "https://www.googleapis.com/calendar/v3/calendars/" +
      encodeURIComponent(CFG.calendarId) + "/events" +
      "?key=" + encodeURIComponent(CFG.calendarApiKey) +
      "&singleEvents=true&orderBy=startTime&maxResults=250" +
      "&timeMin=" + encodeURIComponent(timeMin) +
      "&timeMax=" + encodeURIComponent(timeMax) +
      "&fields=" + encodeURIComponent("items(status,start,end)");

    var ctrl = ("AbortController" in window) ? new AbortController() : null;
    var timer = ctrl && setTimeout(function () { ctrl.abort(); }, 6000);

    fetch(url, ctrl ? { signal: ctrl.signal } : {})
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        cal.blocked = normalizeEvents(data.items);
        cal.haveLive = true;
        notice("");
        renderCal();
      })
      .catch(function (err) {
        console.error("availability:", err);
        notice("Couldn’t load live availability right now — send your dates anyway, or ask us on WhatsApp.");
        renderCal();
      })
      .finally(function () { if (timer) clearTimeout(timer); });
  }

  try {
    if (calGrids) {
      calGrids.addEventListener("click", function (e) {
        var btn = e.target.closest("button.day");
        if (btn && !btn.disabled) onDayClick(btn.getAttribute("data-ymd"));
      });
      // roving tabindex: one tab stop for the whole calendar, arrows move between days
      calGrids.addEventListener("keydown", function (e) {
        var moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
        if (!(e.key in moves) || !e.target.closest("button.day")) return;
        e.preventDefault();
        moveFocus(moves[e.key]);
      });
      if (btnPrev) btnPrev.addEventListener("click", function () { if (cal.view > 0) { cal.view--; renderCal(); } });
      if (btnNext) btnNext.addEventListener("click", function () { if (cal.view < MAX_VIEW) { cal.view++; renderCal(); } });
      renderCal();
      loadAvailability();
    }
  } catch (e) { console.error("calendar:", e); }

  /* ================= booking form + WhatsApp ================= */

  function waMessage() {
    var name = (document.getElementById("bf-name") || {}).value || "";
    var guests = (document.getElementById("guests") || {}).value || "";
    var msg;
    if (cal.selStart && cal.selEnd) {
      var n = nightsBetween(cal.selStart, cal.selEnd);
      msg = "Hello Studios EDRA! I'd like to book " + fmtDisplay(cal.selStart) + " to " + fmtDisplay(cal.selEnd) +
        " (" + n + (n === 1 ? " night" : " nights") + ")" +
        (guests ? " for " + guests + " guests" : "") + ". Is it available?";
    } else {
      msg = "Hello Studios EDRA! I'd like to ask about availability" + (guests ? " for " + guests + " guests" : "") + ".";
    }
    if (name) msg += " My name is " + name + ".";
    return msg;
  }

  function updateWhatsApp() {
    var link = document.getElementById("wa-link");
    if (!link) return;
    var num = CFG.whatsappNumber || "38975230565";
    link.href = "https://wa.me/" + num + "?text=" + encodeURIComponent(waMessage());
  }

  try {
    var form = document.getElementById("booking-form");
    if (form) {
      var ci = document.getElementById("checkin");
      var co = document.getElementById("checkout");
      var status = document.getElementById("form-status");
      var keyInput = form.querySelector('input[name="access_key"]');

      if (ci) ci.min = TODAY;
      if (co) co.min = addDays(TODAY, 1);

      if (CFG.web3formsKey && keyInput) keyInput.value = CFG.web3formsKey;

      function manualDates() {
        var a = ci && ci.value, b = co && co.value;
        if (a && b && b > a) { cal.selStart = a; cal.selEnd = b; }
        else if (a) { cal.selStart = a; cal.selEnd = null; }
        else { cal.selStart = null; cal.selEnd = null; }
        selectionChanged(false);
      }
      if (ci) ci.addEventListener("change", manualDates);
      if (co) co.addEventListener("change", manualDates);

      ["bf-name", "guests"].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.addEventListener("input", updateWhatsApp);
      });

      form.addEventListener("submit", function (e) {
        e.preventDefault();

        if (status) { status.className = "form-status"; status.textContent = ""; }

        if (ci && co && ci.value && co.value && co.value <= ci.value) {
          if (status) { status.className = "form-status err"; status.textContent = "Check-out must be after check-in."; }
          return;
        }

        if (!CFG.web3formsKey) {
          if (status) {
            status.className = "form-status err";
            status.textContent = "Email requests aren’t set up yet — please use the WhatsApp button instead (your dates are already in the message).";
          }
          return;
        }

        var submitBtn = form.querySelector('button[type="submit"]');
        if (submitBtn) submitBtn.disabled = true;
        if (status) status.textContent = "Sending…";

        var data = new FormData(form);
        data.set("checkin", ci ? ci.value : "");
        data.set("checkout", co ? co.value : "");

        fetch(form.action, { method: "POST", body: data, headers: { Accept: "application/json" } })
          .then(function (res) { return res.json().then(function (j) { return { ok: res.ok && j.success !== false, j: j }; }); })
          .then(function (r) {
            if (!r.ok) throw new Error((r.j && r.j.message) || "Submission failed");
            if (status) {
              status.className = "form-status ok";
              status.textContent = "Request sent! We’ll get back to you personally, usually within a few hours.";
              status.setAttribute("tabindex", "-1");
              status.focus();
            }
            form.reset();
            cal.selStart = null; cal.selEnd = null;
            selectionChanged(true);
          })
          .catch(function (err) {
            console.error("form:", err);
            if (status) {
              status.className = "form-status err";
              status.textContent = "Couldn’t send right now — please use WhatsApp or call us instead.";
            }
          })
          .finally(function () { if (submitBtn) submitBtn.disabled = false; });
      });

      updateWhatsApp();
    }
  } catch (e) { console.error("form:", e); }

})();
