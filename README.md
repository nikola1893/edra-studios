# Studios EDRA — official website

Official site for **Studios EDRA**, family-run holiday studios in Vourvourou, Sithonia, Halkidiki, Greece.

A single static page (`index.html` + `styles.css` + `app.js`) hosted on **GitHub Pages**. No build step, no backend, no dependencies. Booking works as: live availability calendar (read from a public Google Calendar) → guest sends a **request on WhatsApp** (the site pre-fills the message with dates, guests and notes) → owner confirms personally → guest **pays cash on arrival**.

- **Live site:** https://edra-studios.com/ (the old https://nikola1893.github.io/edra-studios/ redirects there)
- **Demo availability data:** append `?demo=1` to the URL to see the calendar with sample bookings.

---

## Owner TODO list (placeholders to fill)

Everything an owner must provide is marked with `OWNER TODO` comments in `index.html` (search for it) and listed here:

| What | Where | Status |
|---|---|---|
| **Prices per night** (studios sleep 3–4; no separate unit types on the site) | `index.html` → `#studios` section | placeholder |
| Check-in / check-out times | `index.html` → FAQ + JSON-LD `checkinTime`/`checkoutTime` (currently 14:00/11:00) | confirm |
| Climate fee amount | `index.html` → FAQ | confirm |
| **AMA registration number** (ΑΜΑ — legally required on every advertising page in Greece) | `index.html` → footer | **required** |
| Amenities list accuracy | `index.html` → `#amenities` + JSON-LD `amenityFeature` (keep both in sync) | confirm |
| Photo approval — confirm all photos are the owner's own uploads | `images/` | confirm |
| Google Calendar ID + API key | `EDRA_CONFIG` in `index.html` (see below) | empty |

All site configuration lives in **one block**: `window.EDRA_CONFIG` near the top of `index.html`.

---

## 1. Live availability (Google Calendar)

The calendar on the site mirrors a Google Calendar the owner keeps. Until configured, the site shows "Live availability isn't connected yet" and stays fully usable.

### One-time setup

1. **Create a dedicated calendar** — in [Google Calendar](https://calendar.google.com), *Settings → Add calendar → Create new calendar*, name it **"EDRA Bookings"**. Don't use the personal calendar.
2. **Make it public** — calendar *Settings → Access permissions → Make available to public*. Choose **"See only free/busy (hide details)"** if available behavior verifies (see note), otherwise "See all event details" — and then **never put guest names or phone numbers in event titles**; title every booking just `Booked`. The calendar is public.
3. **Get the Calendar ID** — calendar *Settings → Integrate calendar → Calendar ID* (looks like `abc123…@group.calendar.google.com`). Put it in `EDRA_CONFIG.calendarId`.
4. **Create an API key** — at [console.cloud.google.com](https://console.cloud.google.com): create a project → *APIs & Services → Enable APIs* → enable **Google Calendar API** → *Credentials → Create credentials → API key*. Then **restrict it**:
   - *API restrictions* → only **Google Calendar API**;
   - *Application restrictions* → **Websites** → add `https://edra-studios.com/*`;
   - optionally set a daily quota cap (Calendar API → Quotas) — a few thousand/day is plenty.
   Put the key in `EDRA_CONFIG.calendarApiKey`. The key is visible in the page source by design — restrictions above are what protect it; it can only read an already-public calendar.

### How to enter bookings (important convention)

Create an **all-day event spanning check-in to check-out** as Google Calendar shows it.

> **Worked example:** guest stays 10–15 July (checks out the morning of the 15th).
> In Google Calendar create an all-day event **from 10 July to 15 July**.
> The site blocks the **nights** of 10, 11, 12, 13, 14 — and correctly leaves the night of the **15th free**, because the next guest can check in on checkout day.

- To block a **single night**, make a one-day event on that date.
- Timed events work too: the end **time** marks checkout (an event ending 11:00 on the 15th frees the night of the 15th).
- Mistakes are safe: the calendar is labeled *indicative* on the site and every booking is personally confirmed — a wrong entry can cost a request, never a double-booking.

> **Note for the developer:** verify whether `events.list` returns busy blocks for a *free/busy-only* public calendar with an API key. If it returns nothing, switch the calendar to fully public with sanitized `Booked` titles.

## 2. Booking requests (WhatsApp)

**No setup needed — this works out of the box.** Submitting the booking form opens a WhatsApp chat with **+389 75 230 565**, with the guest's message already composed (dates, number of nights, guests, name, notes) — the guest just presses send. The owner receives it as an ordinary WhatsApp message. With JavaScript disabled the button still opens the chat, only without the pre-filled text.

To change the number: edit `EDRA_CONFIG.whatsappNumber` in `index.html`, then search for `wa.me` and update the static links too (header, hero, the form's no-JS `action`).

## 3. Google Business Profile — make Google see this site (highest-value step)

The Maps listing for Studios EDRA currently links to a **Facebook profile** as its website. To make Google treat this site as the official one:

1. **Claim the Business Profile** (if not already): search "Studios EDRA" on Google Maps → *Own this business?* → verify.
2. **Change the Website field** to the live site URL. This is the single most important step.
3. Upload the same photos there; keep **name, address, phone exactly** as they appear in the site footer (they were copied from the listing — don't reformat either side).
4. In [Google Search Console](https://search.google.com/search-console), verify the site (URL-prefix verification works for github.io; DNS verification once on the custom domain) and **submit `sitemap.xml`**.

### About the "Check availability" button on Google

Honest expectations: that booking module on Google Maps/Travel **cannot be triggered by any website**, no matter how good. It requires a live rates/availability feed into Google's Hotel Center via a **connectivity partner** (channel managers like Lodgify, Hostaway, Rentals United, ~€12–30/month) — and EU Digital-Markets-Act changes have made those modules less prominent in Greece anyway. There is also Google's [vacation rental interest form](https://services.google.com/fb/forms/googlevacationrentalsinterestform/) (free to file, no guarantee). What this site **does** achieve: the official-site link on the Maps listing, proper `LodgingBusiness` structured data, organic search presence, and its own prominent "Check availability" flow that converts without commissions.

## 4. Custom domain — `edra-studios.com` (bought at papaki.gr, June 2026)

The site lives at **https://edra-studios.com/**; `www.edra-studios.com` and the old `nikola1893.github.io/edra-studios` URL redirect there automatically.

- DNS at papaki: apex (`@`) **A records** → `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`; `www` **CNAME** → `nikola1893.github.io`.
- The repo's `CNAME` file + the Pages *Custom domain* setting hold the domain; **Enforce HTTPS** is on (GitHub auto-issues the Let's Encrypt certificate).
- If the domain ever changes: search-replace `https://edra-studios.com/` in `index.html` (canonical, og:url, og:image, JSON-LD, `EDRA_CONFIG.siteUrl`), `robots.txt`, `sitemap.xml`, `404.html`, this README; update `CNAME`, the Pages setting, the **API key website restriction** (step 1.4) and the **GBP website field** (step 3.2), and re-verify in Search Console.

## 5. Day-to-day editing

- **Prices / text / FAQ:** edit `index.html` directly on GitHub (pencil icon) — commit = deployed in ~1 minute.
- **Photos:** drop optimized `.webp` files into `images/gallery/` + `images/thumbs/` and copy an existing `<button class="gallery-item">` block. Keep `width`/`height` attributes accurate.
- **Availability:** just maintain the Google Calendar — the site updates by itself.

## Development notes

- Test locally: `python3 -m http.server 8642` → http://127.0.0.1:8642/?demo=1
- Interaction test suite: `/tmp/edra-test.mjs` (Playwright) — covers calendar selection logic, busy-night normalization (incl. checkout-day nuance and back-to-back turnover), clamping, fallbacks, lightbox, form gating; green in 3 timezones.
- Fonts: Marcellus (SIL OFL), self-hosted latin subset in `fonts/`.
- Photos sourced from the property's Google Maps gallery via SearchApi (`google_maps_photos`), downloaded and re-encoded; **owner must confirm** they're all his own uploads.
- No `aggregateRating`/`review` structured data on purpose — Google's self-serving review policy forbids it; the 4.6/53 figure appears as plain text only.
