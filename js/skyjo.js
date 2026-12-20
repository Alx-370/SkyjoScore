(() => {
    "use strict";

    const STORAGE_KEY = "skyjo_score";

    let players = [];
    let totalScores = Object.create(null);
    let history = [];
    let gameStarted = false;
    let phase = "setup";

    const $ = (id) => document.getElementById(id);

    function createSvg(markup) {
        // All SVG markup passed here is a fixed source-code constant, never user input.
        const normalized = markup.includes('xmlns=')
            ? markup
            : markup.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
        const parsed = new DOMParser().parseFromString(normalized, "image/svg+xml");
        const svg = document.importNode(parsed.documentElement, true);
        svg.setAttribute("aria-hidden", "true");
        return svg;
    }

    function safeParseJSON(str) {
        try {
            return JSON.parse(str);
        } catch {
            return null;
        }
    }

    let toastTimer = null;
    function showToast(message, title = "Info") {
        const toast = $("skyjo-toast");
        const tTitle = $("skyjo-toast-title");
        const tMsg = $("skyjo-toast-msg");

        if (!toast || !tTitle || !tMsg) {
            alert(message);
            return;
        }

        tTitle.textContent = String(title);
        tMsg.textContent = String(message);

        toast.classList.remove("hidden");

        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toast.classList.add("hidden"), 3200);
    }

    function saveState() {
        const state = {
            players,
            totalScores,
            history,
            gameStarted,
            phase,
            savedAt: new Date().toISOString(),
        };
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch (error) {
            console.warn("Sauvegarde locale indisponible.", error);
            showToast("La sauvegarde locale est indisponible sur ce navigateur.", "Attention");
        }
    }

    function loadState() {
        let raw;
        try {
            raw = localStorage.getItem(STORAGE_KEY);
        } catch (error) {
            console.warn("Lecture de la sauvegarde indisponible.", error);
            return false;
        }
        if (!raw) return false;

        const state = safeParseJSON(raw);
        if (
            !state ||
            !Array.isArray(state.players) ||
            !state.totalScores ||
            typeof state.totalScores !== "object" ||
            !Array.isArray(state.history)
        ) {
            return false;
        }

        players = state.players;
        totalScores = Object.assign(Object.create(null), state.totalScores);
        history = state.history.map((round) => Object.assign(Object.create(null), round));
        gameStarted = !!state.gameStarted;
        phase = state.phase === "game" ? "game" : "setup";
        return true;
    }

    function clearState() {
        try {
            localStorage.removeItem(STORAGE_KEY);
        } catch (error) {
            console.warn("Suppression de la sauvegarde indisponible.", error);
        }
    }

    function lockScroll(lock) {
        document.body.classList.toggle("skyjo-lock", lock);
    }

    function isFocusedInside(el) {
        if (!el) return false;
        const a = document.activeElement;
        return a instanceof HTMLElement && el.contains(a);
    }

    function safeBlurToFallback(fallbackId = "player-name") {
        const fallback =
            document.getElementById(fallbackId) ||
            document.querySelector("button:not([disabled])") ||
            document.body;

        if (fallback instanceof HTMLElement) fallback.focus?.();
        else document.activeElement?.blur?.();
    }

    function applyGridMode() {
        const grid = document.querySelector(".skyjo-grid");
        if (!grid) return;

        if (phase === "game") {
            grid.classList.add("skyjo-grid-single");
            grid.style.gridTemplateColumns = "1fr";
            grid.style.justifyItems = "center";
        } else {
            grid.classList.remove("skyjo-grid-single");
            grid.style.gridTemplateColumns = "";
            grid.style.justifyItems = "";
        }
    }

    function updateTopActionsVisibility() {
        const wrap = document.getElementById("skyjo-top-actions");
        if (!wrap) return;

        const visible = phase === "game";

        if (!visible && isFocusedInside(wrap)) {
            safeBlurToFallback("player-name");
        }

        wrap.classList.toggle("hidden", !visible);

        if (!visible) {
            wrap.setAttribute("aria-hidden", "true");
            wrap.setAttribute("inert", "");
        } else {
            wrap.setAttribute("aria-hidden", "false");
            wrap.removeAttribute("inert");
        }
    }

    function setPhase(next) {
        phase = next;

        const setup = $("setup-screen");
        const game = $("game-screen");
        if (setup) setup.classList.toggle("skyjo-hidden", phase !== "setup");
        if (game) game.classList.toggle("skyjo-hidden", phase !== "game");

        applyGridMode();
        updateTopActionsVisibility();
        saveState();
    }

    function isGameOver() {
        return Object.values(totalScores).some((score) => score >= 100);
    }

    function updatePills() {
        const pc = $("players-count");
        const rc = $("round-count");
        if (pc) pc.textContent = String(players.length);
        if (rc) rc.textContent = String(history.length);
    }

    function setPlayersUIEnabled(enabled) {
        const nameInput = $("player-name");
        const addBtn = $("add-player-btn");
        if (nameInput) nameInput.disabled = !enabled;
        if (addBtn) addBtn.disabled = !enabled;

        if (enabled && nameInput) {
            nameInput.value = nameInput.value || "";
        }
    }

    function disableScoreForm(disabled) {
        document
            .querySelectorAll("#score-form input")
            .forEach((i) => (i.disabled = disabled));
        document
            .querySelectorAll("#score-form button")
            .forEach((b) => (b.disabled = disabled));
    }

    function closeAllOverlays() {
        stopConfetti();
        if (endGameTimer) clearTimeout(endGameTimer);
        endGameTimer = null;
        const winnerPopup = $("winner-popup");
        const detailsModal = $("details-modal");
        const confirm = $("confirm-newgame-modal");

        if (
            (winnerPopup && isFocusedInside(winnerPopup)) ||
            (detailsModal && isFocusedInside(detailsModal)) ||
            (confirm && isFocusedInside(confirm))
        ) {
            safeBlurToFallback("details-btn");
        }

        if (winnerPopup) {
            winnerPopup.classList.add("hidden");
            winnerPopup.setAttribute("aria-hidden", "true");
            winnerPopup.setAttribute("inert", "");
        }

        if (detailsModal) {
            detailsModal.classList.add("hidden");
            detailsModal.setAttribute("aria-hidden", "true");
            detailsModal.setAttribute("inert", "");
        }

        if (confirm) {
            confirm.classList.add("hidden");
            confirm.setAttribute("aria-hidden", "true");
            confirm.setAttribute("inert", "");
        }

        lockScroll(false);
    }

    let lastFocusedEl = null;

    function anyOverlayOpen() {
        const ids = ["winner-popup", "details-modal", "confirm-newgame-modal"];
        return ids.some((id) => {
            const el = document.getElementById(id);
            return el && !el.classList.contains("hidden");
        });
    }

    function openConfirmNewGame() {
        const modal = $("confirm-newgame-modal");
        if (!modal) return;

        lastFocusedEl =
            document.activeElement instanceof HTMLElement ? document.activeElement : null;

        modal.classList.remove("hidden");
        modal.setAttribute("aria-hidden", "false");
        modal.removeAttribute("inert");
        lockScroll(true);

        requestAnimationFrame(() => {
            const btn =
                $("confirm-newgame-same") ||
                $("confirm-newgame-new") ||
                $("confirm-newgame-cancel");
            btn?.focus?.();
        });
    }

    function closeConfirmNewGame() {
        const modal = $("confirm-newgame-modal");
        if (!modal) return;

        if (isFocusedInside(modal)) safeBlurToFallback("newgame-top-btn");

        modal.classList.add("hidden");
        modal.setAttribute("aria-hidden", "true");
        modal.setAttribute("inert", "");

        if (!anyOverlayOpen()) lockScroll(false);

        lastFocusedEl?.focus?.();
        lastFocusedEl = null;
    }

    function addPlayer() {
        if (phase !== "setup") return;

        const nameInput = $("player-name");
        const name = (nameInput?.value || "").trim();
        if (!name) return;

        const exists = players.some((p) => p.toLowerCase() === name.toLowerCase());
        if (exists) return showToast("Ce joueur existe déjà.", "Info");

        players.push(name);
        totalScores[name] = 0;

        updatePlayerList();
        updatePills();
        saveState();

        if (nameInput) {
            nameInput.value = "";
            nameInput.focus();
        }
    }

    function removePlayer(name) {
        if (phase !== "setup") return;

        players = players.filter((p) => p !== name);
        delete totalScores[name];

        updatePlayerList();
        updatePills();
        saveState();
    }

    function updatePlayerList() {
        const playerList = $("player-list");
        if (!playerList) return;

        playerList.replaceChildren();

        players.forEach((name) => {
            const li = document.createElement("li");
            li.className = "skyjo-player-item";

            const left = document.createElement("div");
            left.className = "skyjo-player-name";

            const nameSpan = document.createElement("span");
            nameSpan.textContent = String(name);
            left.appendChild(nameSpan);

            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "skyjo-delete-btn";
            btn.setAttribute("aria-label", `Supprimer ${String(name)}`);
            btn.appendChild(createSvg("<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\">\n        <path d=\"M9 3h6l1 2h4v2H4V5h4l1-2zm1 7h2v9h-2v-9zm4 0h2v9h-2v-9zM6 8h12l-1 13a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L6 8z\"/>\n      </svg>"));
            btn.addEventListener("click", () => removePlayer(name));

            li.appendChild(left);
            li.appendChild(btn);
            playerList.appendChild(li);
        });
    }

    function startGame() {
        if (players.length < 2) {
            showToast("Ajoute au moins 2 joueurs pour lancer la partie.", "Attention");
            return;
        }

        totalScores = Object.create(null);
        players.forEach((p) => (totalScores[p] = 0));

        history = [];
        gameStarted = true;

        updateScoreForm();
        updateScoreboard();
        updateHistory();
        updatePills();

        setPlayersUIEnabled(false);
        setPhase("game");
        saveState();
    }

    function updateScoreForm() {
        const form = $("score-form");
        if (!form) return;

        form.replaceChildren();

        players.forEach((player) => {
            const row = document.createElement("div");
            row.className = "skyjo-score-row";

            const input = document.createElement("input");
            input.type = "text";
            input.setAttribute("inputmode", "numeric");
            input.pattern = "-?[0-9]*";
            input.name = String(player);
            input.dataset.player = String(player);
            input.placeholder = `Score de ${String(player)}`;
            input.setAttribute("aria-label", `Score de ${player}`);
            input.autocomplete = "off";
            input.className = "skyjo-input";

            const minusBtn = document.createElement("button");
            minusBtn.type = "button";
            minusBtn.setAttribute("aria-label", `Inverser le signe du score de ${player}`);
            minusBtn.className = "skyjo-btn skyjo-btn-mini skyjo-btn-minus";
            minusBtn.appendChild(createSvg("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"18\" height=\"18\" viewBox=\"0 0 16 16\"><rect x=\"2\" y=\"7\" width=\"12\" height=\"2\" fill=\"currentColor\"/></svg>"));
            minusBtn.addEventListener("click", () => {
                input.value = input.value.startsWith("-")
                    ? input.value.slice(1)
                    : "-" + input.value;
                input.focus();
            });

            const doubleBtn = document.createElement("button");
            doubleBtn.type = "button";
            doubleBtn.setAttribute("aria-label", `Doubler le score de ${player}`);
            doubleBtn.className = "skyjo-btn skyjo-btn-mini skyjo-btn-double";
            doubleBtn.textContent = "×2";
            doubleBtn.addEventListener("click", () => {
                const value = input.value.trim();
                if (/^-?\d+$/.test(value)) input.value = String(parseInt(value, 10) * 2);
                input.focus();
            });

            row.appendChild(input);
            row.appendChild(minusBtn);
            row.appendChild(doubleBtn);
            form.appendChild(row);
        });
    }

    function submitScores() {
        if (isGameOver()) return;
        const submitBtn = $("submit-scores-btn");
        if (submitBtn) submitBtn.disabled = true;

        if (phase !== "game") {
            showToast("Commence la partie d'abord.", "Info");
            if (submitBtn) submitBtn.disabled = false;
            return;
        }

        const form = $("score-form");
        const inputs = form ? form.getElementsByTagName("input") : null;
        if (!inputs || inputs.length === 0) {
            showToast("Les champs de score ne sont pas prêts.", "Erreur");
            if (submitBtn) submitBtn.disabled = false;
            return;
        }

        const errors = [];
        for (const input of inputs) {
            const name = String(input.name);
            const valueStr = input.value.trim();
            if (valueStr === "") errors.push(`Saisis un score pour ${name}.`);
            else if (!/^-?\d+$/.test(valueStr) || !Number.isSafeInteger(Number(valueStr)))
                errors.push(`Nombre entier attendu pour ${name}.`);
        }

        if (errors.length) {
            showToast(errors[0], "Erreur de saisie");
            if (submitBtn) submitBtn.disabled = false;
            return;
        }

        const round = Object.create(null);
        for (const input of inputs) {
            const player = input.dataset.player || input.name;
            if (!player) continue;

            const value = parseInt(input.value.trim(), 10);
            totalScores[player] = (totalScores[player] ?? 0) + value;
            round[player] = value;
            input.value = "";
        }

        history.push(round);

        updateScoreboard();
        updateHistory();
        updatePills();
        saveState();

        checkEndGame();

        if (!isGameOver() && submitBtn) submitBtn.disabled = false;
    }

    function getSortedPlayers() {
        return [...players].sort((a, b) => {
            const sa = totalScores[a] ?? 0;
            const sb = totalScores[b] ?? 0;
            if (sa !== sb) return sa - sb;
            return String(a).localeCompare(String(b), "fr", { sensitivity: "base" });
        });
    }

    function updateScoreboard() {
        const scoreboard = $("scoreboard");
        if (!scoreboard) return;

        scoreboard.replaceChildren();
        const sorted = getSortedPlayers();

        sorted.forEach((player, index) => {
            const li = document.createElement("li");
            li.className = "skyjo-score-item";
            if (index === 0) li.classList.add("is-leader");

            const rank = document.createElement("span");
            rank.className = "skyjo-rank";
            rank.textContent = String(index + 1);

            const nameSpan = document.createElement("span");
            nameSpan.className = "skyjo-name";
            nameSpan.textContent = String(player);

            const badge = document.createElement("span");
            badge.className = "skyjo-score-badge";
            badge.textContent = String(totalScores[player] ?? 0);

            li.appendChild(rank);
            li.appendChild(nameSpan);
            li.appendChild(badge);

            scoreboard.appendChild(li);
        });
    }

    function setPanelOpen(acc, panel, open) {
        acc.classList.toggle("is-open", open);
        panel.style.maxHeight = open ? panel.scrollHeight + "px" : "0px";
    }

    function updateHistory() {
        const container = $("round-history");
        if (!container) return;

        container.replaceChildren();
        const gameOver = isGameOver();

        history.forEach((round, index) => {
            const acc = document.createElement("div");
            acc.className = "skyjo-acc";

            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "skyjo-acc-btn";

            const left = document.createElement("div");
            left.className = "skyjo-acc-left";

            const title = document.createElement("span");
            title.textContent = `Manche ${index + 1}`;
            left.appendChild(title);

            const chevron = document.createElement("span");
            chevron.className = "skyjo-chevron";
            chevron.appendChild(createSvg("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"none\"><path d=\"M6 9l6 6 6-6\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>"));

            btn.appendChild(left);
            btn.appendChild(chevron);

            const panel = document.createElement("div");
            panel.className = "skyjo-acc-panel";

            const ul = document.createElement("ul");
            ul.className = "skyjo-list";

            const editable = !gameOver && index === history.length - 1;

            players.forEach((p) => {
                const score = round[p] ?? 0;

                const li = document.createElement("li");
                li.className = "skyjo-li";

                const name = document.createElement("span");
                name.textContent = String(p);

                const right = document.createElement("div");
                right.className = "skyjo-history-score";

                const input = document.createElement("input");
                input.type = "number";
                input.value = String(score);
                input.className = editable
                    ? "skyjo-input"
                    : "skyjo-input readonly-score";
                input.readOnly = !editable;

                if (editable) {
                    input.addEventListener("change", (e) => {
                        const target = e.target;
                        if (!(target instanceof HTMLInputElement)) return;
                        editScore(index, p, target.value);
                    });
                }

                const pts = document.createElement("span");
                pts.textContent = "pts";

                right.appendChild(input);
                right.appendChild(pts);

                li.appendChild(name);
                li.appendChild(right);
                ul.appendChild(li);
            });

            panel.appendChild(ul);

            const openByDefault = index === history.length - 1;
            setPanelOpen(acc, panel, openByDefault);

            requestAnimationFrame(() => {
                if (openByDefault) panel.style.maxHeight = panel.scrollHeight + "px";
            });

            btn.addEventListener("click", () => {
                const isOpen = acc.classList.contains("is-open");
                setPanelOpen(acc, panel, !isOpen);
                if (!isOpen)
                    requestAnimationFrame(() => (panel.style.maxHeight = panel.scrollHeight + "px"));
            });

            acc.appendChild(btn);
            acc.appendChild(panel);
            container.appendChild(acc);
        });
    }

    function editScore(roundIndex, player, newValue) {
        if (isGameOver() || roundIndex !== history.length - 1) return;
        const value = String(newValue).trim();
        const parsed = Number(value);
        if (!/^-?\d+$/.test(value) || !Number.isSafeInteger(parsed)) {
            updateHistory();
            showToast("Nombre entier attendu.", "Erreur");
            return;
        }

        const oldValue = history[roundIndex][player] || 0;
        const diff = parsed - oldValue;

        history[roundIndex][player] = parsed;
        totalScores[player] += diff;

        updateScoreboard();
        updateHistory();
        saveState();

        checkEndGame();
    }

    let endGameTimer = null;

    function checkEndGame() {
        const someoneReachedLimit = Object.values(totalScores).some(
            (score) => score >= 100
        );
        if (!someoneReachedLimit) return;

        const submitBtn = $("submit-scores-btn");
        if (submitBtn) submitBtn.disabled = true;
        disableScoreForm(true);
        if (endGameTimer) clearTimeout(endGameTimer);
        endGameTimer = setTimeout(() => {
            endGameTimer = null;
            if (phase === "game" && isGameOver()) showWinner();
            saveState();
        }, 200);
    }

    function prefersReducedMotion() {
        return window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    }

    let confettiRaf = 0;

    function stopConfetti() {
        if (confettiRaf) cancelAnimationFrame(confettiRaf);
        confettiRaf = 0;

        const canvas = document.getElementById("confetti-canvas");
        const ctx = canvas?.getContext?.("2d");
        if (ctx && canvas) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    function startSubtleConfetti(durationMs = 1400) {
        if (prefersReducedMotion()) return;

        const canvas = document.getElementById("confetti-canvas");
        if (!canvas) return;

        const modal = canvas.closest(".skyjo-modal");
        if (!modal) return;

        const rect = modal.getBoundingClientRect();
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        stopConfetti();

        const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));

        canvas.width = Math.floor(rect.width * dpr);
        canvas.height = Math.floor(rect.height * dpr);

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const w = rect.width;
        const h = rect.height;

        const colors = [
            "rgba(155,231,255,0.70)",
            "rgba(224,186,110,0.68)",
            "rgba(190,180,255,0.66)",
            "rgba(255,170,190,0.62)",
        ];

        const particles = [];
        const count = 46;

        for (let i = 0; i < count; i++) {
            const size = 2 + Math.random() * 3;
            particles.push({
                x: Math.random() * w,
                y: -Math.random() * 40,
                vx: (Math.random() - 0.5) * 0.8,
                vy: 1.0 + Math.random() * 1.4,
                r: size,
                rot: Math.random() * Math.PI,
                vr: (Math.random() - 0.5) * 0.10,
                c: colors[(Math.random() * colors.length) | 0],
                a: 0.45 + Math.random() * 0.25,
            });
        }

        const start = performance.now();
        const end = start + durationMs;

        function tick(t) {
            ctx.clearRect(0, 0, w, h);

            const left = Math.max(0, end - t);
            const fade = Math.min(1, left / 420);

            for (const p of particles) {
                p.x += p.vx;
                p.y += p.vy;
                p.rot += p.vr;
                p.vy += 0.02;

                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.rot);
                ctx.fillStyle = p.c;
                ctx.globalAlpha = fade * p.a;
                ctx.fillRect(-p.r, -p.r * 0.6, p.r * 2, p.r * 1.2);
                ctx.restore();
            }

            if (t < end) confettiRaf = requestAnimationFrame(tick);
            else stopConfetti();
        }

        confettiRaf = requestAnimationFrame(tick);
    }

    function renderFinalScoreChart() {
        const wrap = document.getElementById("scorechart");
        if (!wrap) return;

        wrap.replaceChildren();

        if (!players?.length) return;

        const sorted = [...players].sort(
            (a, b) => (totalScores[a] ?? 0) - (totalScores[b] ?? 0)
        );
        const max = Math.max(...sorted.map((p) => totalScores[p] ?? 0), 1);

        sorted.forEach((p, idx) => {
            const score = totalScores[p] ?? 0;
            const pct = Math.max(0, Math.round((score / max) * 100));

            const row = document.createElement("div");
            row.className = "skyjo-scorebar";

            const name = document.createElement("div");
            name.className = "skyjo-scorebar-name";
            name.textContent = `${idx + 1}. ${String(p)}`;

            const track = document.createElement("div");
            track.className = "skyjo-scorebar-track";

            const fill = document.createElement("div");
            fill.className = "skyjo-scorebar-fill";
            fill.style.width = "0%";

            track.appendChild(fill);

            const s = document.createElement("div");
            s.className = "skyjo-scorebar-score";
            s.textContent = String(score);

            row.appendChild(name);
            row.appendChild(track);
            row.appendChild(s);

            wrap.appendChild(row);

            requestAnimationFrame(() => {
                fill.style.width = `${pct}%`;
            });
        });
    }

    function showWinner() {
        if (!players.length) return;

        const sorted = getSortedPlayers();
        const winner = sorted[0];
        const loser = sorted[sorted.length - 1];

        const winnerName = $("winner-name");
        const winnerScore = $("winner-score");
        const loserName = $("loser-name");
        const loserScore = $("loser-score");
        const popup = $("winner-popup");

        if (winnerName) winnerName.textContent = String(winner);
        if (winnerScore) winnerScore.textContent = String(totalScores[winner] ?? 0);

        if (loserName) loserName.textContent = String(loser);
        if (loserScore) loserScore.textContent = String(totalScores[loser] ?? 0);

        if (!popup) return;

        popup.classList.remove("hidden");
        popup.setAttribute("aria-hidden", "false");
        popup.removeAttribute("inert");

        lockScroll(true);

        requestAnimationFrame(() => {
            const btn = $("restart-btn-popup") || $("newgame-btn-popup");
            btn?.focus?.();
        });

        renderFinalScoreChart();
        startSubtleConfetti(1400);
    }

    function restartGame(keepPlayers = true) {
        closeAllOverlays();

        players = keepPlayers ? [...players] : [];
        totalScores = Object.create(null);
        history = [];
        gameStarted = false;

        const submitBtn = $("submit-scores-btn");
        if (submitBtn) submitBtn.disabled = false;
        disableScoreForm(false);

        if (!players.length) {
            setPhase("setup");
            setPlayersUIEnabled(true);
            updatePlayerList();
            updatePills();
            clearState();
            saveState();
            return;
        }

        gameStarted = true;
        players.forEach((p) => (totalScores[p] = 0));

        updateScoreForm();
        updateScoreboard();
        updateHistory();
        updatePills();

        setPlayersUIEnabled(false);
        setPhase("game");

        saveState();
    }

    function toggleDetails() {
        const modal = $("details-modal");
        if (!modal) return;

        const willOpen = modal.classList.contains("hidden");

        if (willOpen) {
            modal.classList.remove("hidden");
            modal.setAttribute("aria-hidden", "false");
            modal.removeAttribute("inert");

            lockScroll(true);
            renderDetailedHistory();

            requestAnimationFrame(() => {
                $("close-details-btn")?.focus?.();
            });

            return;
        }

        if (isFocusedInside(modal)) safeBlurToFallback("details-btn");

        modal.classList.add("hidden");
        modal.setAttribute("aria-hidden", "true");
        modal.setAttribute("inert", "");

        if (!anyOverlayOpen()) lockScroll(false);
    }

    function setRoundCardOpen(card, panel, open) {
        card.classList.toggle("is-open", open);
        panel.style.maxHeight = open ? panel.scrollHeight + "px" : "0px";
    }

    function openAllRoundCards(open) {
        document.querySelectorAll(".skyjo-round-card").forEach((card) => {
            const panel = card.querySelector(".skyjo-round-panel");
            if (!(panel instanceof HTMLElement)) return;
            setRoundCardOpen(card, panel, open);
            if (open) requestAnimationFrame(() => (panel.style.maxHeight = panel.scrollHeight + "px"));
        });
    }

    function renderDetailedHistory() {
        const container = $("detailed-history");
        if (!container) return;

        container.replaceChildren();

        const makeRow = (player, points) => {
            const li = document.createElement("li");
            li.className = "skyjo-li";

            const name = document.createElement("span");
            name.className = "skyjo-li-name";
            name.textContent = String(player);

            const badge = document.createElement("span");
            badge.className = "skyjo-li-points";
            badge.textContent = `${String(points)} pts`;

            li.appendChild(name);
            li.appendChild(badge);
            return li;
        };

        const finalBlock = document.createElement("div");
        finalBlock.className = "skyjo-detail-block";

        const finalTitle = document.createElement("h3");
        finalTitle.className = "skyjo-h3";
        finalTitle.textContent = "Scores finaux";
        finalBlock.appendChild(finalTitle);

        const ulFinal = document.createElement("ul");
        ulFinal.className = "skyjo-list";

        getSortedPlayers().forEach((player) => {
            ulFinal.appendChild(makeRow(player, totalScores[player] ?? 0));
        });

        finalBlock.appendChild(ulFinal);
        container.appendChild(finalBlock);

        if (!history || history.length === 0) {
            const empty = document.createElement("div");
            empty.className = "skyjo-detail-block";
            const t = document.createElement("h3");
            t.className = "skyjo-h3";
            t.textContent = "Détail des manches";
            const p = document.createElement("div");
            p.className = "skyjo-modal-line";
            p.textContent = "Aucune manche jouée pour le moment.";
            empty.appendChild(t);
            empty.appendChild(p);
            container.appendChild(empty);
            return;
        }

        const roundsBlock = document.createElement("div");
        roundsBlock.className = "skyjo-detail-block";

        const roundsTitle = document.createElement("h3");
        roundsTitle.className = "skyjo-h3";
        roundsTitle.textContent = "Détail des manches";
        roundsBlock.appendChild(roundsTitle);

        const tools = document.createElement("div");
        tools.className = "skyjo-detail-tools";

        const openAllBtn = document.createElement("button");
        openAllBtn.type = "button";
        openAllBtn.className = "skyjo-btn skyjo-btn-ghost";
        openAllBtn.textContent = "Tout ouvrir";
        openAllBtn.addEventListener("click", () => openAllRoundCards(true));

        const closeAllBtn = document.createElement("button");
        closeAllBtn.type = "button";
        closeAllBtn.className = "skyjo-btn skyjo-btn-ghost";
        closeAllBtn.textContent = "Tout fermer";
        closeAllBtn.addEventListener("click", () => openAllRoundCards(false));

        tools.appendChild(openAllBtn);
        tools.appendChild(closeAllBtn);

        roundsBlock.appendChild(tools);

        const roundsWrap = document.createElement("div");
        roundsWrap.className = "skyjo-rounds";

        history.forEach((round, index) => {
            const card = document.createElement("div");
            card.className = "skyjo-round-card";

            const head = document.createElement("button");
            head.type = "button";
            head.className = "skyjo-round-head";

            const left = document.createElement("div");
            left.className = "skyjo-round-left";

            const title = document.createElement("div");
            title.className = "skyjo-round-title";
            title.textContent = `Manche ${index + 1}`;

            let sum = 0;
            players.forEach((p) => {
                const v = parseInt(round?.[p] ?? 0, 10);
                sum += Number.isNaN(v) ? 0 : v;
            });

            const meta = document.createElement("div");
            meta.className = "skyjo-round-meta";
            meta.textContent = `${players.length} joueurs`;

            left.appendChild(title);
            left.appendChild(meta);

            const right = document.createElement("div");
            right.className = "skyjo-round-right";

            const pill = document.createElement("div");
            pill.className = "skyjo-round-sum";
            pill.textContent = `${sum} pts`;

            const chevron = document.createElement("div");
            chevron.className = "skyjo-round-chevron";
            chevron.appendChild(createSvg("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\"><path d=\"M6 9l6 6 6-6\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>"));

            right.appendChild(pill);
            right.appendChild(chevron);

            head.appendChild(left);
            head.appendChild(right);

            const panel = document.createElement("div");
            panel.className = "skyjo-round-panel";

            const inner = document.createElement("div");
            inner.className = "skyjo-round-inner";

            const ul = document.createElement("ul");
            ul.className = "skyjo-list";

            players.forEach((player) => {
                ul.appendChild(makeRow(player, round?.[player] ?? 0));
            });

            inner.appendChild(ul);
            panel.appendChild(inner);

            const openByDefault = index === history.length - 1;
            setRoundCardOpen(card, panel, openByDefault);
            requestAnimationFrame(() => {
                if (openByDefault) panel.style.maxHeight = panel.scrollHeight + "px";
            });

            head.addEventListener("click", () => {
                const isOpen = card.classList.contains("is-open");
                setRoundCardOpen(card, panel, !isOpen);
                if (!isOpen) requestAnimationFrame(() => (panel.style.maxHeight = panel.scrollHeight + "px"));
            });

            card.appendChild(head);
            card.appendChild(panel);
            roundsWrap.appendChild(card);
        });

        roundsBlock.appendChild(roundsWrap);
        container.appendChild(roundsBlock);
    }

    document.addEventListener("DOMContentLoaded", () => {
        const addPlayerBtn = $("add-player-btn");
        const startGameBtn = $("start-game-btn");
        const submitScoresBtn = $("submit-scores-btn");
        const restartBtnPopup = $("restart-btn-popup");
        const newgameBtnPopup = $("newgame-btn-popup");
        const detailsBtn = $("details-btn");
        const closeDetailsBtn = $("close-details-btn");
        const toastCloseBtn = $("skyjo-toast-close");
        const playerName = $("player-name");
        const detailsModal = $("details-modal");

        const confirmModal = $("confirm-newgame-modal");
        const confirmSame = $("confirm-newgame-same");
        const confirmNew = $("confirm-newgame-new");
        const confirmCancel = $("confirm-newgame-cancel");

        addPlayerBtn?.addEventListener("click", addPlayer);
        startGameBtn?.addEventListener("click", startGame);
        submitScoresBtn?.addEventListener("click", submitScores);

        restartBtnPopup?.addEventListener("click", () => restartGame(true));
        newgameBtnPopup?.addEventListener("click", openConfirmNewGame);

        confirmSame?.addEventListener("click", () => {
            closeConfirmNewGame();
            restartGame(true);
        });
        confirmNew?.addEventListener("click", () => {
            closeConfirmNewGame();
            restartGame(false);
        });
        confirmCancel?.addEventListener("click", closeConfirmNewGame);

        confirmModal?.addEventListener("click", (e) => {
            const target = e.target;
            if (target instanceof HTMLElement && target.id === "confirm-newgame-modal") {
                closeConfirmNewGame();
            }
        });

        document.addEventListener("keydown", (e) => {
            if (e.key !== "Escape") return;
            const modal = $("confirm-newgame-modal");
            if (modal && !modal.classList.contains("hidden")) {
                e.preventDefault();
                closeConfirmNewGame();
            }
        });

        detailsBtn?.addEventListener("click", toggleDetails);
        closeDetailsBtn?.addEventListener("click", toggleDetails);

        toastCloseBtn?.addEventListener("click", () => {
            $("skyjo-toast")?.classList.add("hidden");
        });

        playerName?.addEventListener("keydown", (e) => {
            if (e.key === "Enter") addPlayer();
        });

        detailsModal?.addEventListener("click", (e) => {
            const target = e.target;
            if (target instanceof HTMLElement && target.id === "details-modal") {
                toggleDetails();
            }
        });

        const restored = loadState();

        updatePlayerList();
        updatePills();

        if (restored && phase === "game") {
            setPhase("game");
            setPlayersUIEnabled(false);
            updateScoreForm();
            updateScoreboard();
            updateHistory();
        } else {
            setPhase("setup");
            setPlayersUIEnabled(true);
        }

        if (restored && phase === "game" && isGameOver()) {
            if (submitScoresBtn instanceof HTMLButtonElement) submitScoresBtn.disabled = true;
            disableScoreForm(true);
            showWinner();
        }
    });

    document.getElementById("newgame-top-btn")?.addEventListener("click", () => {
        openConfirmNewGame();
    });
})();
