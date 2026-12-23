
(() => {
    "use strict";

    const STORAGE_KEY = "skyjo_score_archives";
    const STORAGE_VERSION = 1;
    const MAX_IMPORT_SIZE = 10_000_000;
    const TOAST_DURATION = 3200;
    const LOCALE = "fr-FR";

    const modal = document.getElementById("skyjo-archives-modal");
    const content = document.getElementById("skyjo-archives-content");
    const close = document.getElementById("skyjo-archives-close");

    if (!modal || !content || !close) return;

    let previousFocus = null;
    let backgroundStates = [];
    let activeTab = "history";
    let search = "";
    let period = "all";
    let winner = "";
    let order = "desc";
    let from = "";
    let to = "";
    let toastTimer = null;
    let confirmationOverlay = null;
    let previousScrollLock = false;

    function normalizeName(value) {
        return String(value)
            .trim()
            .replace(/\s+/g, " ")
            .normalize("NFC")
            .toLocaleLowerCase(LOCALE);
    }

    function validGame(game) {
        if (!game || typeof game !== "object") return false;

        if (
            typeof game.id !== "string" ||
            !game.id.trim() ||
            typeof game.endedAt !== "string" ||
            !Number.isFinite(Date.parse(game.endedAt))
        ) {
            return false;
        }

        if (
            !Array.isArray(game.players) ||
            game.players.length < 2 ||
            !game.players.every(
                player =>
                    typeof player === "string" &&
                    player.trim().length > 0
            )
        ) {
            return false;
        }

        const playerNames = new Set(
            game.players.map(normalizeName)
        );

        if (playerNames.size !== game.players.length) {
            return false;
        }

        if (
            !Array.isArray(game.rounds) ||
            game.rounds.length === 0
        ) {
            return false;
        }

        const validRounds = game.rounds.every(
            round =>
                Array.isArray(round) &&
                round.length === game.players.length &&
                round.every(Number.isSafeInteger)
        );

        if (!validRounds) return false;

        if (
            !Array.isArray(game.ranking) ||
            game.ranking.length !== game.players.length
        ) {
            return false;
        }

        const totals = new Map();

        for (const [index, player] of game.players.entries()) {
            let total = 0;

            for (const round of game.rounds) {
                total += round[index];

                if (!Number.isSafeInteger(total)) {
                    return false;
                }
            }

            totals.set(player, total);
        }

        const rankingNames = new Set();

        for (const player of game.ranking) {
            if (
                !player ||
                typeof player.name !== "string" ||
                !Number.isSafeInteger(player.score) ||
                !totals.has(player.name) ||
                totals.get(player.name) !== player.score ||
                rankingNames.has(player.name)
            ) {
                return false;
            }

            rankingNames.add(player.name);
        }

        return game.ranking.some(player => player.score >= 100);
    }

    function validArchive(data) {
        return Boolean(
            data &&
            typeof data === "object" &&
            data.version === STORAGE_VERSION &&
            Array.isArray(data.games)
        );
    }

    function readArchives() {
        let data;

        try {
            const raw = localStorage.getItem(STORAGE_KEY);

            if (!raw) {
                return {
                    version: STORAGE_VERSION,
                    games: []
                };
            }

            data = JSON.parse(raw);
        } catch (error) {
            console.warn("Lecture des archives impossible.", error);
            return null;
        }

        return validArchive(data) ? data : null;
    }

    function notify(message, title = "Archives") {
        const toast = document.getElementById("skyjo-toast");
        const toastTitle = document.getElementById("skyjo-toast-title");
        const toastMessage = document.getElementById("skyjo-toast-msg");

        if (!toast || !toastTitle || !toastMessage) {
            console.warn(title, message);
            return;
        }

        toastTitle.textContent = String(title);
        toastMessage.textContent = String(message);

        toast.classList.remove("hidden");

        if (toastTimer !== null) {
            clearTimeout(toastTimer);
        }

        toastTimer = setTimeout(() => {
            toast.classList.add("hidden");
            toastTimer = null;
        }, TOAST_DURATION);
    }

    function save(data) {
        if (!validArchive(data)) {
            notify("Le format des archives est invalide.", "Erreur");
            return false;
        }

        try {
            localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify(data)
            );

            return true;
        } catch (error) {
            console.warn("Sauvegarde des archives impossible.", error);

            notify(
                "Impossible d’enregistrer les archives sur cet appareil.",
                "Erreur"
            );

            return false;
        }
    }

    function element(tag, text, className) {
        const node = document.createElement(tag);

        if (text !== undefined) {
            node.textContent = String(text);
        }

        if (className) {
            node.className = className;
        }

        return node;
    }

    function createButton(text, className, action) {
        const button = element("button", text, className);

        button.type = "button";
        button.addEventListener("click", action);

        return button;
    }

    function download(name, body, type) {
        const blob = new Blob([body], { type });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = name;
        link.hidden = true;

        document.body.append(link);
        link.click();
        link.remove();

        setTimeout(() => {
            URL.revokeObjectURL(url);
        }, 1000);
    }

    function formatDate(value) {
        const date = new Date(value);

        if (!Number.isFinite(date.getTime())) {
            return "Date inconnue";
        }

        return date.toLocaleString(LOCALE);
    }

    function getDateStamp() {
        const now = new Date();

        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, "0");
        const day = String(now.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }

    function csvQuote(value) {
        let text = String(value ?? "");

        if (
            typeof value === "string" &&
            /^[\s\uFEFF]*[=+\-@\t\r\n]/u.test(text)
        ) {
            text = "'" + text;
        }

        return '"' + text.replace(/"/g, '""') + '"';
    }

    function getFocusableElements(container) {
        return [...container.querySelectorAll(
            'button:not([disabled]), ' +
            'input:not([disabled]), ' +
            'select:not([disabled]), ' +
            'textarea:not([disabled]), ' +
            'a[href], summary, [tabindex="0"]'
        )].filter(node =>
            node.getClientRects().length > 0 &&
            !node.closest("[inert]")
        );
    }

    function trapFocus(event, container) {
        if (event.key !== "Tab") return;

        const controls = getFocusableElements(container);

        if (!controls.length) {
            event.preventDefault();
            return;
        }

        const first = controls[0];
        const last = controls[controls.length - 1];

        if (
            event.shiftKey &&
            document.activeElement === first
        ) {
            event.preventDefault();
            last.focus();
        } else if (
            !event.shiftKey &&
            document.activeElement === last
        ) {
            event.preventDefault();
            first.focus();
        }
    }

    function confirmRemoval(message, action) {
        if (confirmationOverlay) return;

        const overlay = element(
            "div",
            undefined,
            "skyjo-overlay"
        );

        const dialog = element(
            "div",
            undefined,
            "skyjo-modal"
        );

        dialog.setAttribute("role", "alertdialog");
        dialog.setAttribute("aria-modal", "true");
        dialog.setAttribute(
            "aria-labelledby",
            "skyjo-archive-confirm-label"
        );

        const prompt = element("p", message);

        prompt.id = "skyjo-archive-confirm-label";

        const priorFocus = document.activeElement;
        const previousInert = content.hasAttribute("inert");
        const closeWasInert = close.hasAttribute("inert");

        function dismissConfirmation() {
            overlay.remove();
            confirmationOverlay = null;

            if (!previousInert) {
                content.removeAttribute("inert");
            }

            if (!closeWasInert) {
                close.removeAttribute("inert");
            }

            priorFocus?.focus();
        }

        const yes = createButton(
            "Supprimer",
            "skyjo-btn skyjo-btn-danger",
            () => {
                dismissConfirmation();
                action();
            }
        );

        const no = createButton(
            "Annuler",
            "skyjo-btn skyjo-btn-ghost",
            dismissConfirmation
        );

        overlay.addEventListener("keydown", event => {
            event.stopPropagation();

            if (event.key === "Escape") {
                event.preventDefault();
                dismissConfirmation();
                return;
            }

            trapFocus(event, dialog);
        });

        overlay.addEventListener("click", event => {
            if (event.target === overlay) {
                dismissConfirmation();
            }
        });

        dialog.append(prompt, yes, no);
        overlay.append(dialog);

        confirmationOverlay = overlay;

        content.setAttribute("inert", "");
        close.setAttribute("inert", "");

        modal.append(overlay);
        no.focus();
    }

    function getWinners(game) {
        const minimum = Math.min(
            ...game.ranking.map(player => player.score)
        );

        return game.ranking.filter(
            player => player.score === minimum
        );
    }

    function getWinnerNames(games) {
        const names = new Map();

        for (const game of games) {
            for (const player of getWinners(game)) {
                const key = normalizeName(player.name);

                if (!names.has(key)) {
                    names.set(key, player.name);
                }
            }
        }

        return [...names.values()].sort(
            (a, b) => a.localeCompare(b, LOCALE)
        );
    }

    function matchesPeriod(game) {
        const date = new Date(game.endedAt);
        const now = new Date();

        const today = new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate()
        );

        switch (period) {
            case "today":
                return date >= today && date <= now;

            case "7":
            case "30": {
                const start = new Date(today);

                start.setDate(
                    start.getDate() - (Number(period) - 1)
                );

                return date >= start && date <= now;
            }

            case "year":
                return (
                    date.getFullYear() === now.getFullYear() &&
                    date <= now
                );

            case "custom": {
                const start = from
                    ? new Date(`${from}T00:00:00`)
                    : null;

                const end = to
                    ? new Date(`${to}T23:59:59.999`)
                    : null;

                return (
                    (!start || date >= start) &&
                    (!end || date <= end)
                );
            }

            default:
                return true;
        }
    }

    function filterGames(games) {
        return games.filter(game => {
            if (!matchesPeriod(game)) {
                return false;
            }

            if (activeTab !== "history" || !winner) {
                return true;
            }

            return getWinners(game).some(
                player =>
                    normalizeName(player.name) ===
                    normalizeName(winner)
            );
        });
    }

    function resetFilters() {
        period = "all";
        winner = "";
        order = "desc";
        from = "";
        to = "";
        search = "";

        render();
    }

    function renderTabs() {
        const tabs = element(
            "div",
            undefined,
            "skyjo-archives-tabs"
        );

        const items = [
            ["history", "Historique"],
            ["statistics", "Statistiques"]
        ];

        for (const [id, label] of items) {
            const button = createButton(
                label,
                "skyjo-btn skyjo-btn-ghost",
                () => {
                    activeTab = id;
                    render();

                    content.querySelector(
                        `[data-archive-tab="${id}"]`
                    )?.focus();
                }
            );

            button.dataset.archiveTab = id;

            button.setAttribute(
                "aria-pressed",
                String(activeTab === id)
            );

            tabs.append(button);
        }

        content.append(tabs);
    }

    function createSelect(label, options, value, change) {
        const input = element(
            "select",
            undefined,
            "skyjo-input"
        );

        input.setAttribute("aria-label", label);

        for (const [optionValue, text] of options) {
            const option = element("option", text);

            option.value = optionValue;
            input.append(option);
        }

        input.value = value;

        input.addEventListener("change", () => {
            change(input.value);
            render();

            [...content.querySelectorAll("select")]
                .find(node =>
                    node.getAttribute("aria-label") === label
                )
                ?.focus();
        });

        return input;
    }

    function createDateInput(label, value, change) {
        const input = element(
            "input",
            undefined,
            "skyjo-input"
        );

        input.type = "date";
        input.value = value;

        input.setAttribute("aria-label", label);

        input.addEventListener("change", () => {
            change(input.value);
            render();

            [...content.querySelectorAll('input[type="date"]')]
                .find(node =>
                    node.getAttribute("aria-label") === label
                )
                ?.focus();
        });

        return input;
    }

    function renderFilters(allGames) {
        const filters = element(
            "div",
            undefined,
            "skyjo-archives-tabs"
        );

        const periodOptions = [
            ["all", "Toutes les parties"],
            ["today", "Aujourd’hui"],
            ["7", "7 derniers jours"],
            ["30", "30 derniers jours"],
            ["year", "Cette année"],
            ["custom", "Période personnalisée"]
        ];

        filters.append(
            createSelect(
                "Période",
                periodOptions,
                period,
                value => {
                    period = value;
                }
            )
        );

        if (period === "custom") {
            const startInput = createDateInput(
                "Début",
                from,
                value => {
                    from = value;
                }
            );

            const endInput = createDateInput(
                "Fin",
                to,
                value => {
                    to = value;
                }
            );

            if (to) startInput.max = to;
            if (from) endInput.min = from;

            filters.append(startInput, endInput);

            if (from && to && from > to) {
                filters.append(
                    element(
                        "p",
                        "La date de début doit précéder la date de fin."
                    )
                );
            }
        }

        if (activeTab === "history") {
            const names = getWinnerNames(allGames);

            const winnerOptions = [
                ["", "Tous les gagnants"],
                ...names.map(name => [name, name])
            ];

            if (
                winner &&
                !names.some(
                    name =>
                        normalizeName(name) === normalizeName(winner)
                )
            ) {
                winner = "";
            }

            filters.append(
                createSelect(
                    "Gagnant",
                    winnerOptions,
                    winner,
                    value => {
                        winner = value;
                    }
                )
            );

            filters.append(
                createSelect(
                    "Tri",
                    [
                        ["desc", "Plus récentes"],
                        ["asc", "Plus anciennes"]
                    ],
                    order,
                    value => {
                        order = value;
                    }
                )
            );
        }

        filters.append(
            createButton(
                "Réinitialiser les filtres",
                "skyjo-btn skyjo-btn-ghost",
                resetFilters
            )
        );

        content.append(filters);
    }

    function exportJSON() {
        const data = readArchives();

        if (!data) {
            notify("Impossible de lire les archives.", "Erreur");
            return;
        }

        download(
            `skyjo-archives-${getDateStamp()}.json`,
            JSON.stringify(data, null, 2),
            "application/json"
        );

        notify("Les archives ont été exportées.");
    }

    function exportCSV(games) {
        const rows = [
            ["Date", "Joueur", "Score", "Manches"]
        ];

        for (const game of games) {
            for (const player of game.ranking) {
                rows.push([
                    game.endedAt,
                    player.name,
                    player.score,
                    game.rounds.length
                ]);
            }
        }

        const body = rows
            .map(row => row.map(csvQuote).join(";"))
            .join("\r\n");

        download(
            `skyjo-resultats-${getDateStamp()}.csv`,
            "\uFEFF" + body,
            "text/csv;charset=utf-8"
        );

        notify("Les résultats ont été exportés.");
    }

    async function importArchives(file) {
        if (!file) return;

        if (file.size > MAX_IMPORT_SIZE) {
            notify(
                "Le fichier est trop volumineux.",
                "Erreur"
            );

            return;
        }

        let incoming;

        try {
            incoming = JSON.parse(await file.text());
        } catch (error) {
            console.warn("Importation JSON impossible.", error);

            notify(
                "Le fichier JSON est invalide.",
                "Erreur"
            );

            return;
        }

        if (
            !validArchive(incoming) ||
            !incoming.games.every(validGame)
        ) {
            notify(
                "Le fichier contient des archives invalides.",
                "Erreur"
            );

            return;
        }

        const data = readArchives();

        if (!data) {
            notify(
                "Les archives actuelles sont illisibles.",
                "Erreur"
            );

            return;
        }

        const ids = new Set(
            data.games.map(game => game?.id)
        );

        let added = 0;

        for (const game of incoming.games) {
            if (ids.has(game.id)) continue;

            ids.add(game.id);
            data.games.push(game);
            added++;
        }

        if (added === 0) {
            notify("Aucune nouvelle partie à importer.");
            return;
        }

        if (!save(data)) return;

        render();

        notify(
            `${added} partie(s) importée(s) avec succès.`
        );
    }

    function removeGame(id) {
        const data = readArchives();

        if (!data) {
            notify(
                "Impossible de lire les archives.",
                "Erreur"
            );

            return;
        }

        data.games = data.games.filter(
            game => game?.id !== id
        );

        if (!save(data)) return;

        render();
        close.focus();

        notify("La partie a été supprimée.");
    }

    function removeAllGames() {
        const data = readArchives();

        if (!data) {
            notify(
                "Impossible de lire les archives.",
                "Erreur"
            );

            return;
        }

        data.games = [];

        if (!save(data)) return;

        render();
        close.focus();

        notify("L’historique a été supprimé.");
    }

    function updateSearchResults() {
        const query = normalizeName(search);

        const cards = content.querySelectorAll(
            ".skyjo-archive-card[data-players]"
        );

        let visibleCount = 0;

        for (const card of cards) {
            const playerNames = card.dataset.players ?? "";

            card.hidden = !playerNames.includes(query);

            if (!card.hidden) {
                visibleCount++;
            }
        }

        const counter = content.querySelector(
            "#skyjo-archives-results-count"
        );

        if (counter) {
            counter.textContent =
                `${visibleCount} partie(s) terminée(s)`;
        }

        const empty = content.querySelector(
            "#skyjo-archives-empty"
        );

        if (empty) {
            empty.hidden = visibleCount > 0;

            empty.textContent = query
                ? "Aucune partie ne correspond à ta recherche."
                : "Aucune partie enregistrée pour cette période.";
        }
    }

    function renderTools(games) {
        const tools = element(
            "div",
            undefined,
            "skyjo-archives-tools"
        );

        const searchInput = element(
            "input",
            undefined,
            "skyjo-input"
        );

        searchInput.type = "search";
        searchInput.placeholder = "Rechercher un joueur";
        searchInput.value = search;

        searchInput.setAttribute(
            "aria-label",
            "Rechercher un joueur"
        );

        searchInput.addEventListener("input", () => {
            search = searchInput.value;
            updateSearchResults();
        });

        const exportButton = createButton(
            "Exporter JSON",
            "skyjo-btn skyjo-btn-ghost",
            exportJSON
        );

        const csvButton = createButton(
            "Exporter CSV",
            "skyjo-btn skyjo-btn-ghost",
            () => {
                const query = normalizeName(search);

                const visibleGames = games.filter(game =>
                    normalizeName(
                        game.players.join(" ")
                    ).includes(query)
                );

                exportCSV(visibleGames);
            }
        );

        const file = element(
            "input",
            undefined,
            "skyjo-input"
        );

        file.type = "file";
        file.accept = ".json,application/json";

        file.setAttribute(
            "aria-label",
            "Importer des archives JSON"
        );

        file.addEventListener("change", async () => {
            const selectedFile = file.files?.[0];

            await importArchives(selectedFile);

            file.value = "";
        });

        const removeAll = createButton(
            "Supprimer tout l’historique",
            "skyjo-btn skyjo-btn-danger",
            () => {
                confirmRemoval(
                    "Supprimer définitivement toutes les archives ?",
                    removeAllGames
                );
            }
        );

        tools.append(
            searchInput,
            exportButton,
            csvButton,
            file,
            removeAll
        );

        content.append(tools);
    }

    function renderRoundDetails(game) {
        const details = element("details");

        details.append(
            element("summary", "Détail des manches")
        );

        game.rounds.forEach((round, index) => {
            const scores = round.map(
                (score, playerIndex) =>
                    `${game.players[playerIndex]} : ${score}`
            );

            details.append(
                element(
                    "p",
                    `Manche ${index + 1} : ${scores.join(" · ")}`
                )
            );
        });

        return details;
    }

    function renderGameCharts(game, ranking) {
        const graphs = element("details");

        graphs.append(
            element("summary", "Graphiques de la partie")
        );

        const finalScores = element(
            "div",
            undefined,
            "skyjo-chart-bars"
        );

        const maxScore = Math.max(
            1,
            ...ranking.map(
                player => Math.abs(player.score)
            )
        );

        for (const player of ranking) {
            const row = element(
                "div",
                undefined,
                "skyjo-chart-row"
            );

            const bar = element(
                "span",
                undefined,
                "skyjo-chart-bar"
            );

            const percentage =
                Math.abs(player.score) / maxScore * 100;

            bar.style.width = `${percentage}%`;

            bar.classList.toggle(
                "is-negative",
                player.score < 0
            );

            bar.title =
                `${player.name} : ${player.score} points`;

            bar.setAttribute("aria-hidden", "true");

            const track = element("span", undefined, "skyjo-chart-track");
            track.append(bar);

            row.append(
                element("span", player.name),
                track,
                element("strong", player.score)
            );

            finalScores.append(row);
        }

        graphs.append(
            element("h3", "Scores finaux"),
            finalScores
        );

        if (typeof window.skyjoCharts?.game === "function") {
            try {
                const chart = window.skyjoCharts.game(game);

                if (chart instanceof Node) {
                    graphs.append(chart);
                }
            } catch (error) {
                console.warn(
                    "Affichage du graphique impossible.",
                    error
                );

                graphs.append(
                    element(
                        "p",
                        "Le graphique est indisponible."
                    )
                );
            }
        }

        return graphs;
    }

    function renderGameCard(game) {
        const card = element(
            "article",
            undefined,
            "skyjo-archive-card"
        );

        card.dataset.players = normalizeName(
            game.players.join(" ")
        );

        const ranking = [...game.ranking].sort(
            (a, b) =>
                a.score - b.score ||
                a.name.localeCompare(b.name, LOCALE)
        );

        const winners = getWinners(game);

        const winnerNames = winners
            .map(player => player.name)
            .join(", ");

        card.append(
            element("h3", formatDate(game.endedAt), "skyjo-archive-date")
        );

        card.append(
            element(
                "p",
                `${game.players.length} joueurs · ` +
                `${game.rounds.length} manche(s)`,
                "skyjo-archive-meta"
            )
        );

        const winnerText = winners.length > 1
            ? `Victoire partagée : ${winnerNames}`
            : `Victoire de ${winnerNames}`;

        card.append(
            element(
                "p",
                `${winnerText} — ${ranking[0].score} pts`,
                "skyjo-archive-winner"
            )
        );

        const scoreText = ranking
            .map(player => `${player.name} : ${player.score}`)
            .join(" · ");

        card.append(element("p", scoreText, "skyjo-archive-scores"));

        card.append(
            renderRoundDetails(game),
            renderGameCharts(game, ranking)
        );

        const remove = createButton(
            "Supprimer",
            "skyjo-btn skyjo-btn-danger",
            () => {
                confirmRemoval(
                    "Supprimer définitivement cette partie ?",
                    () => removeGame(game.id)
                );
            }
        );

        card.append(remove);

        return card;
    }

    function renderHistory(games) {
        renderTools(games);

        const counter = element(
            "p",
            `${games.length} partie(s) terminée(s)`
        );

        counter.id = "skyjo-archives-results-count";
        counter.setAttribute("aria-live", "polite");

        const empty = element(
            "p",
            "Aucune partie enregistrée pour cette période."
        );

        empty.id = "skyjo-archives-empty";
        empty.hidden = games.length > 0;

        content.append(counter, empty);

        const sortedGames = [...games].sort((a, b) => {
            const difference =
                Date.parse(a.endedAt) - Date.parse(b.endedAt);

            return order === "desc"
                ? -difference
                : difference;
        });

        for (const game of sortedGames) {
            content.append(renderGameCard(game));
        }

        updateSearchResults();
    }

    function renderStatistics(games) {
        const dashboard = element("div");

        content.append(dashboard);

        if (
            typeof window.skyjoStatistics?.render !== "function"
        ) {
            dashboard.append(
                element(
                    "p",
                    "Le module de statistiques est indisponible."
                )
            );

            return;
        }

        try {
            window.skyjoStatistics.render(dashboard, games);
        } catch (error) {
            console.warn(
                "Affichage des statistiques impossible.",
                error
            );

            dashboard.replaceChildren(
                element(
                    "p",
                    "Impossible d’afficher les statistiques."
                )
            );
        }
    }

    function render() {
        content.replaceChildren();

        const data = readArchives();

        if (!data) {
            content.append(
                element(
                    "p",
                    "Impossible de lire les archives."
                )
            );

            return;
        }

        const ids = new Set();
        const allGames = [];

        for (const game of data.games) {
            if (!validGame(game) || ids.has(game.id)) {
                continue;
            }

            ids.add(game.id);
            allGames.push(game);
        }

        renderTabs();
        renderFilters(allGames);

        const games = filterGames(allGames);

        if (activeTab === "statistics") {
            renderStatistics(games);
            return;
        }

        renderHistory(games);
    }

    function open() {
        if (!modal.classList.contains("hidden")) {
            return;
        }

        previousFocus = document.activeElement;

        render();

        backgroundStates = [
            ...document.querySelectorAll(
                ".skyjo-shell, #winner-popup"
            )
        ]
            .filter(node =>
                node !== modal && !node.contains(modal)
            )
            .map(node => [
                node,
                node.hasAttribute("inert")
            ]);

        previousScrollLock = document.body.classList.contains(
            "skyjo-lock"
        );

        modal.classList.remove("hidden");
        modal.removeAttribute("inert");
        modal.setAttribute("aria-hidden", "false");

        document.body.classList.add("skyjo-lock");

        close.focus();

        for (const [node] of backgroundStates) {
            node.setAttribute("inert", "");
        }
    }

    function dismiss() {
        if (
            confirmationOverlay ||
            modal.classList.contains("hidden")
        ) {
            return;
        }

        for (const [node, wasInert] of backgroundStates) {
            if (!wasInert) {
                node.removeAttribute("inert");
            }
        }

        backgroundStates = [];

        if (
            previousFocus instanceof HTMLElement &&
            previousFocus.isConnected &&
            !previousFocus.closest("[inert]")
        ) {
            previousFocus.focus();
        } else {
            document.activeElement?.blur();
        }

        modal.classList.add("hidden");
        modal.setAttribute("inert", "");
        modal.setAttribute("aria-hidden", "true");

        if (!previousScrollLock) {
            document.body.classList.remove("skyjo-lock");
        }

        previousFocus = null;
    }

    document
        .getElementById("skyjo-archives-open")
        ?.addEventListener("click", open);

    document
        .getElementById("skyjo-archives-winner")
        ?.addEventListener("click", open);

    close.addEventListener("click", dismiss);

    modal.addEventListener("click", event => {
        if (event.target === modal) {
            dismiss();
        }
    });

    modal.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();

            dismiss();
            return;
        }

        trapFocus(event, modal);
    });
})();
