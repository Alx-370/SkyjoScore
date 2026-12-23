(() => {
    "use strict";

    const app = document.querySelector(".skyjo-bg");
    const message = document.getElementById("skyjo-orientation-message");
    const landscape = window.matchMedia("(orientation: landscape)");
    let previousFocus = null;

    function updateOrientation() {
        if (landscape.matches) {
            previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            app.setAttribute("inert", "");
            message.focus({ preventScroll: true });
        } else {
            app.removeAttribute("inert");
            if (previousFocus?.isConnected && !previousFocus.closest("[inert]")) {
                previousFocus.focus({ preventScroll: true });
            }
            previousFocus = null;
        }
    }

    landscape.addEventListener("change", updateOrientation);
    updateOrientation();
})();
