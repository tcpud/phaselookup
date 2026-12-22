/*
 * Tahoe Cedars property guide.
 *
 * createGuide({ root, config, core, source }) wires the page in guide.html.
 * source supplies property records. In production it is
 * createStaticSource(config.dataUrl), the same phases.json the existing
 * phase lookup uses. Tests pass a fake source with controllable delays.
 *
 * States: idle | loading | matches | resolved | no_match | error
 */
(function (root) {
  "use strict";

  function esc(s) {
    return String(s).replace(/[&<>"']/g, c =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  // ---- Data source: the existing phases.json -------------------------------
  function createStaticSource(url, core) {
    let promise = null;
    let records = null;
    let byKey = null;
    function load() {
      records = null;
      promise = fetch(url, { cache: "no-cache" })
        .then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then(d => {
          if (!Array.isArray(d)) throw new Error("Unexpected data format");
          records = core.sortRecords(d.filter(r => r && typeof r.k === "string" && typeof r.a === "string"));
          byKey = new Map(records.map(r => [r.k, r]));
          return records;
        });
      promise.catch(() => {}); // handled where it is awaited
      return promise;
    }
    return {
      ready: () => promise || load(),
      reload: load,
      suggest: (q, n) => (records ? core.search(records, q, n) : []),
      find: q => {
        const key = core.normalize(q);
        if (byKey.has(key)) return [byKey.get(key)];
        return core.search(records, q);
      },
      get: key => Promise.resolve(byKey ? byKey.get(key) || null : null),
    };
  }

  // ---- Guide ---------------------------------------------------------------
  function createGuide({ root: el, config, core, source }) {
    const C = config.copy;
    const inFrame = window.parent !== window;
    const $ = sel => el.querySelector(sel);

    const form = $("#guide-form");
    const input = $("#guide-address");
    const errorEl = $("#guide-error");
    const list = $("#guide-suggest");
    const out = $("#guide-result");
    const announcer = $("#guide-announcer");
    const start = $("#guide-start");

    let state = { name: "idle" };
    let requestId = 0;      // guards against late responses
    let suggestions = [];
    let active = -1;
    let announceTimer = null;
    let lastAnnouncement = "";

    function announce(msg) {
      clearTimeout(announceTimer);
      announcer.textContent = "";
      lastAnnouncement = msg;
      announceTimer = setTimeout(() => { announcer.textContent = msg; }, 50);
    }

    // -- links ----------------------------------------------------------------
    function resolveAction(id) {
      const a = config.actions[id];
      if (!a) return null;
      const d = config.destinations[a.dest];
      return d && d.url ? { label: a.label, text: a.text, d } : null;
    }

    function card(id) {
      const r = resolveAction(id);
      if (!r) return "";
      const isMail = /^mailto:/i.test(r.d.url);
      const target = inFrame && !isMail ? ' target="_top"' : "";
      const kind = isMail ? " (email)" : r.d.external ? " (external site)" : "";
      return `<li><a class="link-row" href="${esc(r.d.url)}"${target}>
          <span><span class="label">${esc(r.label)}</span>${kind ? `<span class="link-kind">${esc(kind.trim())}</span>` : ""}</span>
          <span class="arrow" aria-hidden="true">&#8594;</span>
        </a></li>`;
    }

    function cards(ids) {
      const html = ids.map(card).join("");
      return html ? `<ul class="links">${html}</ul>` : "";
    }

    // -- combobox -------------------------------------------------------------
    function renderSuggestions() {
      list.innerHTML = "";
      suggestions.forEach((m, i) => {
        const li = document.createElement("li");
        li.id = "guide-opt-" + i;
        li.setAttribute("role", "option");
        li.setAttribute("aria-selected", i === active ? "true" : "false");
        li.textContent = m.a;
        li.addEventListener("mousedown", e => { e.preventDefault(); chooseRecord(m, false); });
        list.appendChild(li);
      });
      const open = suggestions.length > 0;
      list.hidden = !open;
      input.setAttribute("aria-expanded", open ? "true" : "false");
      if (active >= 0) {
        input.setAttribute("aria-activedescendant", "guide-opt-" + active);
        const opt = list.children[active];
        if (opt && opt.scrollIntoView) opt.scrollIntoView({ block: "nearest" });
      } else {
        input.removeAttribute("aria-activedescendant");
      }
      sendHeight();
    }

    function closeSuggestions() {
      suggestions = []; active = -1; renderSuggestions();
    }

    let countTimer = null;
    function announceCount() {
      clearTimeout(countTimer);
      countTimer = setTimeout(() => {
        if (!suggestions.length) return;
        const n = suggestions.length;
        const msg = `${n} ${n === 1 ? "address" : "addresses"} found. Use the up and down arrow keys to choose.`;
        if (msg !== lastAnnouncement) announce(msg);
      }, 600);
    }

    // -- field error ----------------------------------------------------------
    function setFieldError(msg) {
      if (msg) {
        errorEl.textContent = msg;
        errorEl.hidden = false;
        input.setAttribute("aria-invalid", "true");
        input.setAttribute("aria-describedby", "guide-error guide-hint");
      } else {
        errorEl.textContent = "";
        errorEl.hidden = true;
        input.removeAttribute("aria-invalid");
        input.setAttribute("aria-describedby", "guide-hint");
      }
    }

    // -- state transitions ----------------------------------------------------
    function setState(next) {
      state = next;
      render();
    }

    function reset({ focus } = {}) {
      requestId++;
      closeSuggestions();
      setFieldError(null);
      input.value = "";
      setState({ name: "idle" });
      if (focus) input.focus();
    }

    function chooseRecord(rec, focusResult) {
      input.value = rec.a;
      closeSuggestions();
      setFieldError(null);
      resolveKey(rec.k, { focusResult });
    }

    async function resolveKey(key, { focusResult } = {}) {
      const id = ++requestId;
      setState({ name: "loading" });
      let rec;
      try {
        await source.ready();
        rec = await source.get(key);
      } catch (e) {
        if (id !== requestId) return;
        setState({ name: "error", retry: () => resolveKey(key, { focusResult }) });
        return;
      }
      if (id !== requestId) return; // a newer address was chosen; drop this one
      const property = core.toGuideProperty(rec);
      if (!property) { setState({ name: "no_match" }); return; }
      setState({ name: "resolved", property, focusResult });
    }

    async function submitQuery(q) {
      if (state.name === "loading") return; // avoid duplicate requests
      const id = ++requestId;
      closeSuggestions();
      setState({ name: "loading" });
      let found;
      try {
        await source.ready();
        found = source.find(q);
      } catch (e) {
        if (id !== requestId) return;
        setState({ name: "error", retry: () => { source.reload(); submitQuery(q); } });
        return;
      }
      if (id !== requestId) return;
      if (found.length === 0) setState({ name: "no_match" });
      else if (found.length === 1) { input.value = found[0].a; resolveKey(found[0].k); }
      else setState({ name: "matches", matches: found.slice(0, 10), more: found.length > 10 });
    }

    // -- rendering ------------------------------------------------------------
    function panel(kind, inner) {
      return `<section class="result result--${kind}" aria-labelledby="guide-result-heading">${inner}</section>`;
    }

    function restart(label, act) {
      return `<p class="restart"><button type="button" class="btn btn-secondary" data-act="${act || "restart"}">${esc(label || C.checkAnother)}</button></p>`;
    }

    function resolvedHtml(p) {
      const kinds = {
        required:     { css: "required",     copy: C.required,    ids: config.results.required,    mark: "&#9679;" },
        not_required: { css: "not-required", copy: C.notRequired, ids: config.results.notRequired, mark: "&#9675;" },
      };
      // Anything other than an explicit required / not_required is unknown.
      const k = kinds[p.relocationStatus] ||
        { css: "unknown", copy: C.unknown, ids: config.results.unknown, mark: "?" };
      const phase = p.phase ? C.phaseKnown.replace("{phase}", esc(p.phase)) : esc(C.phaseUnknown);
      const pm = p.phase && config.phaseMessages ? config.phaseMessages[p.phase] : null;
      const pmText = pm ? (p.relocationStatus === "required" ? pm.required : pm.other) : "";
      const pmLink = pm && pm.link ? resolveAction(pm.link) : null;
      const timeline = pmText ? `<p class="timeline">${esc(pmText)}${pmLink ? ` <a href="${esc(pmLink.d.url)}"${
        inFrame ? ' target="_top"' : ""} class="inline-link">${esc(pmLink.label)}${pmLink.d.external ? " (external site)" : ""}</a>` : ""}</p>` : "";
      const links = cards(k.ids);
      const html = panel(k.css, `
        <div class="result-body${links ? " two-col" : ""}">
          <div>
            <p class="result-address">${esc(p.displayAddress)}</p>
            <h2 id="guide-result-heading" tabindex="-1">${esc(k.copy.heading)}</h2>
            <p class="status-tag"><span aria-hidden="true">${k.mark}</span> ${esc(k.copy.tag)}</p>
            <p class="phase-line">${phase}</p>
            <p>${esc(k.copy.text)}</p>
            ${timeline}
          </div>
          ${links ? `<div><h3 class="links-heading">${esc(C.linksHeading)}</h3>${links}</div>` : ""}
        </div>
        ${restart()}`);
      const phaseText = p.phase ? `Phase ${p.phase}. ` : "";
      return { html, msg: `${p.displayAddress}: ${phaseText}${k.copy.heading}` };
    }

    function render() {
      const s = state;
      let html = "";
      let msg = "";

      if (s.name === "loading") {
        html = `<p class="loading"><span class="spinner" aria-hidden="true"></span>${esc(C.loading)}</p>`;
        msg = C.loading;
      } else if (s.name === "no_match") {
        html = panel("info", `
          <h2 id="guide-result-heading" tabindex="-1">${esc(C.noMatchHeading)}</h2>
          <p>${esc(C.noMatchText)}</p>
          ${cards(config.results.noMatch)}`);
        msg = C.noMatchHeading;
      } else if (s.name === "error") {
        html = panel("info", `
          <h2 id="guide-result-heading" tabindex="-1">${esc(C.errorHeading)}</h2>
          <p>${esc(C.errorText)}</p>
          <p><button type="button" class="btn" data-act="retry">${esc(C.retry)}</button></p>
          ${cards(config.results.error)}`);
        msg = C.errorHeading;
      } else if (s.name === "matches") {
        html = panel("info", `
          <h2 id="guide-result-heading" tabindex="-1">${esc(C.multiHeading)}</h2>
          <ul class="match-list">${s.matches.map((m, i) =>
            `<li><button type="button" class="match" data-match="${i}">${esc(m.a)}</button></li>`).join("")}</ul>
          ${s.more ? `<p class="small">More addresses match. Add more of the address, such as the house number, to narrow the list.</p>` : ""}
          ${restart(C.editAddress, "edit")}`);
        msg = `${C.multiHeading} ${s.matches.length} addresses match.`;
      } else if (s.name === "resolved") {
        const r = resolvedHtml(s.property);
        html = r.html; msg = r.msg;
      }

      // Result and match list replace the form, so the frame height stays steady.
      const replaceForm = s.name === "resolved" || s.name === "matches";
      start.hidden = replaceForm;
      // Keep the page's h1 for screen readers; hide it visually to save height.
      $("#guide-heading").classList.toggle("visually-hidden", replaceForm);
      out.innerHTML = html;
      wireResult();
      if (replaceForm) {
        // The field just disappeared, so focus moves to the new heading,
        // which screen readers read out. No live announcement is needed.
        const h = $("#guide-result-heading");
        if (h) h.focus({ preventScroll: true });
        window.scrollTo(0, 0);
      } else if (msg) {
        announce(msg);
      }
      sendHeight();
    }

    // Hub may sandbox its iframe card, which can block links from opening
    // the main page. Try the main page first, then a new tab, then this frame.
    function followLink(e) {
      const a = e.currentTarget;
      const url = a.getAttribute("href");
      if (!inFrame || /^mailto:/i.test(url) || e.ctrlKey || e.metaKey || e.shiftKey || e.button > 0) return;
      e.preventDefault();
      try {
        window.top.location.href = url;
        return;
      } catch (err) { /* top navigation blocked by the sandbox */ }
      const w = window.open(url, "_blank");
      if (w) { try { w.opener = null; } catch (err) { /* ignore */ } return; }
      window.location.href = url;
    }

    function wireResult() {
      out.querySelectorAll("a.link-row, a.inline-link").forEach(a => a.addEventListener("click", followLink));
      out.querySelectorAll("[data-act]").forEach(b => b.addEventListener("click", () => {
        const act = b.getAttribute("data-act");
        if (act === "retry" && state.retry) state.retry();
        else if (act === "edit") { setState({ name: "idle" }); input.focus(); input.select(); }
        else reset({ focus: true });
      }));
      out.querySelectorAll("[data-match]").forEach(b => b.addEventListener("click", () => {
        const m = state.matches[+b.getAttribute("data-match")];
        if (m) chooseRecord(m, true);
      }));
    }

    // -- events ---------------------------------------------------------------
    input.addEventListener("input", () => {
      // Editing the address clears any result or pending request.
      if (state.name !== "idle") { requestId++; setState({ name: "idle" }); }
      if (errorEl.textContent && input.value.trim()) setFieldError(null);
      suggestions = source.suggest(input.value, 8);
      active = -1;
      renderSuggestions();
      announceCount();
    });

    input.addEventListener("keydown", e => {
      const open = suggestions.length > 0;
      if (e.key === "ArrowDown" && open) {
        active = (active + 1) % suggestions.length; renderSuggestions(); e.preventDefault();
      } else if (e.key === "ArrowUp" && open) {
        active = (active - 1 + suggestions.length) % suggestions.length; renderSuggestions(); e.preventDefault();
      } else if (e.key === "Enter" && open && active >= 0) {
        e.preventDefault();
        chooseRecord(suggestions[active], false);
      } else if (e.key === "Escape" && open) {
        e.preventDefault();
        closeSuggestions();
      }
    });

    input.addEventListener("blur", () => setTimeout(() => {
      if (document.activeElement !== input) closeSuggestions();
    }, 150));

    form.addEventListener("submit", e => {
      e.preventDefault();
      const q = input.value.trim();
      if (!q) {
        setFieldError(C.emptyError);
        input.focus();
        return;
      }
      setFieldError(null);
      submitQuery(q);
    });

    // -- iframe height --------------------------------------------------------
    function sendHeight() {
      if (!inFrame) return;
      const h = document.documentElement.scrollHeight + (list.hidden ? 0 : 320);
      window.parent.postMessage({ tcpudGuideHeight: h }, "*");
    }
    if (typeof ResizeObserver !== "undefined") new ResizeObserver(sendHeight).observe(document.body);
    window.addEventListener("load", sendHeight);

    source.ready(); // start loading data early; errors surface on lookup

    return { getState: () => state, reset };
  }

  root.TCGuide = { createGuide, createStaticSource, esc };
})(window);
