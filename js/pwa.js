"use strict";

// Le jeu fonctionne aussi en fichier local ; l'installation PWA exige HTTPS
// ou localhost. Toutes les URLs sont relatives au dossier de l'application.
if ("serviceWorker" in navigator && window.isSecureContext &&
    (location.protocol === "https:" || location.protocol === "http:")) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch((error) => {
            console.warn("Mode hors connexion indisponible :", error);
        });
    });
}
