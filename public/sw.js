self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "7526 線上基地" };
  }

  const title = data.title || "7526 線上基地";
  const options = {
    body: data.body || "",
    icon: "/icon-192.png?v=20261219",
    badge: "/badge-96.png?v=20261219",
    data: { url: data.url || "/" },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // 只導向站內路徑，避免推播 payload 被塞外部釣魚連結。
  let url = (event.notification.data && event.notification.data.url) || "/";
  try {
    const parsed = new URL(url, self.location.origin);
    url = parsed.origin === self.location.origin ? parsed.pathname + parsed.search : "/";
  } catch { url = "/"; }

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ("focus" in client) {
            client.navigate(url);
            return client.focus();
          }
        }
        return self.clients.openWindow(url);
      }),
  );
});
