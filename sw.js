/* TripApp notification worker (v1.36). Pushes arrive EMPTY; this worker asks TripApp's own server for the text
   and shows it. The page hands this worker its server address and personal code; they stay on this device. */
const CFG = "tripapp-cfg", KEY = "./__cfg", SEEN = "./__seen";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
const rd = async k => { const r = await (await caches.open(CFG)).match(k); return r ? r.json() : null; };
const wr = async (k, v) => (await caches.open(CFG)).put(k, new Response(JSON.stringify(v), { headers: { "content-type": "application/json" } }));
self.addEventListener("message", e => {
  const d = e.data || {};
  if (d.type === "cfg" && d.api && d.code) e.waitUntil(wr(KEY, { api: d.api, code: d.code, url: d.url || "" }));
  if (d.type === "forget") e.waitUntil(caches.delete(CFG));
});
async function onPush() {
  const c = await rd(KEY), seen = (await rd(SEEN)) || {}, now = Date.now(), base = { icon: "icon-192.png", badge: "badge.png" };
  let list = [];
  if (c) {
    try {
      const r = await fetch(c.api, { method: "POST", credentials: "omit", body: JSON.stringify({ fn: "pushInbox", code: c.code, args: [] }) });
      const o = await r.json(); if (o.ok) list = JSON.parse(o.r) || [];
    } catch (e) {}
  }
  list = list.filter(m => m && m.id && !seen[m.id]);
  // A push must always show something (phones stop sending pushes to apps that show nothing).
  if (!list.length) list = [{ id: "u" + now, t: "TripApp", b: "You have a trip update. Tap to open TripApp.", h: "" }];
  for (const m of list) {
    seen[m.id] = now;
    await self.registration.showNotification(m.t || "TripApp", Object.assign({ body: m.b || "", tag: m.id, data: { h: m.h || "" } }, base));
  }
  for (const id in seen) if (now - seen[id] > 864e5) delete seen[id];
  await wr(SEEN, seen);
}
self.addEventListener("push", e => e.waitUntil(onPush()));
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const h = (e.notification.data || {}).h || "";
  e.waitUntil((async () => {
    const c = (await rd(KEY)) || {}, url = (c.url || "./").split("#")[0] + h;
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of wins) if (w.url.indexOf(self.registration.scope) === 0) { try { w.postMessage({ type: "go", h }); return w.focus(); } catch (x) {} }
    return self.clients.openWindow(url);
  })());
});
 