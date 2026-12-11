/* Usage counts with Umami Cloud (free Hobby plan: 100K events a month).
   Cookieless and stores nothing on the reader's device; browsers that send
   Do Not Track are not counted. Off unless the build filled in
   <meta name="umami-website-id">, which it does on production deploys only.

   app.js calls window.track(name, data) for the moments worth counting; see
   README -> "Analytics" for the event list and what each one answers.
   To watch events locally, run localStorage.digestTrackDebug = "1". */
(() => {
  const id = (document.querySelector('meta[name="umami-website-id"]')?.content || "").trim();
  const debug = (() => { try { return localStorage.getItem("digestTrackDebug") === "1"; } catch { return false; } })();
  const queue = [];   // events sent before the tracker script has loaded

  window.track = (name, data) => {
    if (debug) console.info("[track]", name, data || {});
    if (!id) return;
    try {
      if (window.umami?.track) window.umami.track(name, data);
      else if (queue.length < 50) queue.push([name, data]);
    } catch { /* counting must never break the page */ }
  };

  if (!id) return;
  const s = document.createElement("script");
  s.src = "https://cloud.umami.is/script.js";
  s.defer = true;
  s.dataset.websiteId = id;
  s.dataset.doNotTrack = "true";
  s.onload = () => queue.splice(0).forEach(([name, data]) => window.umami?.track(name, data));
  document.head.appendChild(s);
})();
