"use strict";

const CACHE_PREFIX = `skyjo-score:${self.registration.scope}:`;
const CACHE_NAME = CACHE_PREFIX + "v14";
const INDEX = new URL("./index.html", self.registration.scope).href;

const ASSETS = [
    "./",
    "./index.html",
    "./manifest.json",
    "./css/skyjo.css",
    "./css/_base.css",
    "./css/_orientation.css",
    "./css/_layout.css",
    "./css/_btn.css",
    "./css/_cards.css",
    "./css/_players.css",
    "./css/_game.css",
    "./css/_scoreboard.css",
    "./css/_history.css",
    "./css/_modals.css",
    "./css/_toast.css",
    "./css/_archives.css",
    "./js/skyjo.js",
    "./js/orientation.js",
    "./js/archives.js",
    "./js/statistics.js",
    "./js/charts.js",
    "./js/pwa.js",
    "./assets/faviconSV2.png",
    "./assets/icons/logoSkyjo-192x192.png",
    "./assets/icons/logoSkyjo-512x512.png",
    "./assets/icons/skyjo-app-180.png",
    "./assets/icons/skyjo-app-192.png",
    "./assets/icons/skyjo-app-512.png",
    "./assets/icons/logoSkyjo.jpg",
    "./assets/fonts/cinzel/Cinzel-Regular.woff2",
    "./assets/fonts/cinzel/Cinzel-SemiBold.woff2",
    "./assets/fonts/cinzel/Cinzel-Bold.woff2",
    "./assets/fonts/cinzel/Cinzel-Regular.woff",
    "./assets/fonts/cinzel/Cinzel-SemiBold.woff",
    "./assets/fonts/cinzel/Cinzel-Bold.woff"
].map((path) => new URL(path, self.registration.scope).href);

self.addEventListener("install", (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);
        await cache.addAll(ASSETS.map((url) => new Request(url, { cache: "reload" })));
        await self.skipWaiting();
    })());
});

self.addEventListener("activate", (event) => {
    event.waitUntil((async () => {
        const names = await caches.keys();
        await Promise.all(names
            .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
            .map((name) => caches.delete(name)));
        await self.clients.claim();
    })());
});

self.addEventListener("fetch", (event) => {
    if (event.request.method !== "GET") return;
    const url = new URL(event.request.url);
    if (!url.href.startsWith(self.registration.scope)) return;

    // App shell au réseau en priorité, avec repli hors ligne.
    if (event.request.mode === "navigate") {
        event.respondWith((async () => {
            try {
                const response = await fetch(event.request);
                if (response.ok) return response;
            } catch {
                // Hors connexion : la version mise en cache reste disponible.
            }
            const cache = await caches.open(CACHE_NAME);
            return (await cache.match(INDEX)) || Response.error();
        })());
        return;
    }

    // Seulement les ressources déclarées, pas les autres sites/requêtes.
    if (!ASSETS.includes(url.href)) return;
    event.respondWith((async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(event.request);
        return cached || fetch(event.request);
    })());
});
