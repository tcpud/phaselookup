/*
 * Tahoe Cedars lookup core, shared by the property guide (guide.html).
 *
 * normalize() and search() are copied unchanged from the existing phase
 * lookup (public/index.html). normalize() must also match normalize() in
 * build.py. tests/test_core.mjs checks that it does.
 *
 * toGuideProperty() is the adapter from a phases.json record to the guide's
 * normalized interface. It maps only the documented source values.
 */
(function (root) {
  "use strict";

  // ---- From index.html (keep in sync with build.py) -----------------------
  const SUFFIXES = {
    avenue: "ave", av: "ave", boulevard: "blvd", bl: "blvd", street: "st",
    drive: "dr", road: "rd", lane: "ln", court: "ct", circle: "cir",
    place: "pl", way: "wy", highway: "hwy",
    west: "w", east: "e", north: "n", south: "s",
  };

  function normalize(s) {
    return String(s).toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/)
      .filter(Boolean).map(w => SUFFIXES[w] || w).join(" ");
  }

  const streetOf = r => r.k.replace(/^\S+\s*/, "");
  function sortRecords(d) {
    return d.slice().sort((x, y) =>
      streetOf(x).localeCompare(streetOf(y)) || (parseInt(x.a) - parseInt(y.a)));
  }

  function search(data, q, limit) {
    const tokens = normalize(q).split(" ").filter(Boolean);
    if (!tokens.length) return [];
    const squashed = tokens.join("");
    const hits = data.filter(r => {
      // "timberwolf" should find "Timber Wolf Dr" and vice versa
      if (squashed.length > 3 && r.k.replace(/ /g, "").includes(squashed)) return true;
      const words = (r.k + " " + r.a.toLowerCase().replace(/[^a-z0-9 ]/g, " ")).split(/\s+/);
      return tokens.every(t => words.some(w => w.startsWith(t)));
    });
    return typeof limit === "number" ? hits.slice(0, limit) : hits;
  }
  // -------------------------------------------------------------------------

  /*
   * phases.json record (written by build.py):
   *   a  display address          "7009 7th Avenue"
   *   k  normalized address key   "7009 7th ave"   (unique per file)
   *   p  phase number as text     "1".."4", or "" when no phase is assigned
   *   r  relocation code          "y" = Yes, "n" = No, "u" = Maybe/blank/other
   *
   * Only the exact codes "y" and "n" produce a definite status. Anything else,
   * including missing fields, other strings, booleans, or "No" spelled out,
   * becomes "unknown". Missing data is never read as "not required".
   */
  const RELOCATION_CODES = { y: "required", n: "not_required" };

  function toGuideProperty(rec) {
    if (!rec || typeof rec !== "object") return null;
    if (typeof rec.k !== "string" || !rec.k || typeof rec.a !== "string" || !rec.a) return null;
    const code = rec.r;
    const relocationStatus =
      typeof code === "string" && Object.prototype.hasOwnProperty.call(RELOCATION_CODES, code)
        ? RELOCATION_CODES[code]
        : "unknown";
    const phase = typeof rec.p === "string" && /^[1-9][0-9]*$/.test(rec.p) ? rec.p : null;
    return {
      id: rec.k,                 // phases.json has no APN; the address key is unique per build
      displayAddress: rec.a,
      relocationStatus,
      phase,
      deadline: null,            // not in the source data
      completionStatus: "unknown", // not in the source data
      sourceUpdatedAt: null,     // not in the source data
    };
  }

  const api = { normalize, search, sortRecords, toGuideProperty, SUFFIXES };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.TCLookupCore = api;
})(typeof window !== "undefined" ? window : globalThis);
