(() => {
    "use strict";
    function norm(name) { return name.trim().replace(/\s+/g, " ").toLocaleLowerCase("fr"); }
    function compute(games) {
        const people = new Map();
        let rounds = 0;
        games.forEach((game) => {
            rounds += game.rounds.length;
            const min = Math.min(...game.ranking.map(p => p.score));
            const winners = game.ranking.filter(p => p.score === min).length;
            game.ranking.forEach((p) => {
                const key = norm(p.name);
                if (!people.has(key)) people.set(key, { name: p.name, played: 0, wins: 0, draws: 0, losses: 0, total: 0, scores: [], rounds: 0, roundTotal: 0, bestRound: Infinity, positions: 0 });
                const x = people.get(key);
                x.played++; x.total += p.score; x.scores.push(p.score);
                x.positions += 1 + game.ranking.filter(q => q.score < p.score).length;
                if (p.score === min && winners === 1) x.wins++;
                else if (p.score === min) x.draws++;
                else x.losses++;
                const index = game.players.indexOf(p.name);
                game.rounds.forEach(r => { if (index >= 0 && Number.isFinite(r[index])) { x.rounds++; x.roundTotal += r[index]; x.bestRound = Math.min(x.bestRound, r[index]); } });
            });
        });
        return { people, rounds };
    }
    function el(tag, text, cls) { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; }
    function metric(box, label, value) { const c = el("div", undefined, "skyjo-stat-card"); c.append(el("strong", String(value)), el("span", label)); box.append(c); }
    function chart(title, labels, values) {
        const section = el("section", undefined, "skyjo-archive-card"); section.append(el("h3", title));
        if (!values.length) { section.append(el("p", "Aucune donnée disponible.")); return section; }
        const list = el("div", undefined, "skyjo-chart-bars");
        const max = Math.max(1, ...values.map(Math.abs));
        values.forEach((value, i) => {
            const row = el("div", undefined, "skyjo-chart-row");
            const label = el("span", labels[i]);
            const bar = el("span", undefined, "skyjo-chart-bar");
            bar.style.width = Math.abs(value) / max * 100 + "%";
            bar.classList.toggle("is-negative", value < 0);
            bar.title = `${labels[i]} : ${value}`; bar.tabIndex = 0;
            const track = el("span", undefined, "skyjo-chart-track"); track.append(bar);
            row.append(label, track, el("strong", String(value))); list.append(row);
        });
        section.append(list); return section;
    }
    function render(container, games) {
        container.replaceChildren();
        const { people, rounds } = compute(games);
        const cards = el("div", undefined, "skyjo-stat-grid");
        metric(cards, "Parties", games.length); metric(cards, "Manches", rounds); metric(cards, "Joueurs", people.size);
        metric(cards, "Manches par partie", games.length ? (rounds / games.length).toFixed(1) : "—");
        const scores = games.flatMap(g => g.ranking.map(p => p.score));
        metric(cards, "Meilleur score final", scores.length ? Math.min(...scores) : "—");
        const roundScores = games.flatMap(g => g.rounds.flat());
        metric(cards, "Meilleure manche", roundScores.length ? Math.min(...roundScores) : "—");
        metric(cards, "Partie la plus longue", games.length ? Math.max(...games.map(g => g.rounds.length)) + " manches" : "—");
        metric(cards, "Partie la plus courte", games.length ? Math.min(...games.map(g => g.rounds.length)) + " manches" : "—");
        const durations = games.map(g => Date.parse(g.endedAt) - Date.parse(g.startedAt)).filter(n => Number.isFinite(n) && n >= 0);
        metric(cards, "Durée moyenne", durations.length ? Math.round(durations.reduce((a,b) => a+b, 0) / durations.length / 60000) + " min" : "—");
        const leaders = [...people.values()];
        const maxWins = leaders.length ? Math.max(...leaders.map(p => p.wins + p.draws)) : 0;
        metric(cards, "Plus de victoires", maxWins ? leaders.filter(p => p.wins + p.draws === maxWins).map(p => p.name).join(", ") : "—");
        container.append(el("h3", "Vue d’ensemble", "skyjo-dashboard-heading"), cards);
        const comparison = el("div");
        const selected = new Set(leaders.map(p => p.name));
        const choices = el("fieldset", undefined, "skyjo-comparison-players"); choices.append(el("legend", "Joueurs à comparer"));
        leaders.forEach(p => {
            const label = el("label"); const checkbox = el("input"); checkbox.type = "checkbox"; checkbox.checked = true;
            checkbox.addEventListener("change", () => { if (checkbox.checked) selected.add(p.name); else selected.delete(p.name); compare(); });
            label.append(checkbox, document.createTextNode(" " + p.name)); choices.append(label);
        });
        const criterion = el("select"); criterion.className = "skyjo-input"; criterion.setAttribute("aria-label", "Critère de comparaison");
        [["wins", "Victoires"], ["rate", "Taux de victoire"], ["average", "Score moyen"], ["played", "Parties jouées"]].forEach(([v, text]) => { const o = el("option", text); o.value = v; criterion.append(o); });
        function compare() {
            comparison.replaceChildren();
            const selectedPlayers = leaders.filter(p => selected.has(p.name));
            const values = selectedPlayers.map(p => criterion.value === "wins" ? p.wins + p.draws : criterion.value === "rate" ? Math.round((p.wins + p.draws) / p.played * 100) : criterion.value === "average" ? Number((p.total / p.played).toFixed(1)) : p.played);
            comparison.append(chart("Comparaison des joueurs", selectedPlayers.map(p => p.name), values));
        }
        criterion.addEventListener("change", compare); container.append(el("h3", "Comparer les joueurs", "skyjo-dashboard-heading"), choices, criterion, comparison); compare();
        container.append(window.skyjoCharts.donut("Répartition des victoires", leaders.map(p => p.name), leaders.map(p => p.wins + p.draws)));
        const activity = new Map(); games.forEach(g => { const day = g.endedAt.slice(0, 10); activity.set(day, (activity.get(day) || 0) + 1); });
        const days = [...activity.keys()].sort(); container.append(chart("Activité par jour", days, days.map(d => activity.get(d))));
        const selector = el("select"); selector.className = "skyjo-input"; selector.setAttribute("aria-label", "Choisir un joueur");
        people.forEach((p, key) => { const o = el("option", p.name); o.value = key; selector.append(o); });
        const detail = el("div", undefined, "skyjo-stat-grid");
        const playerCharts = el("div");
        function update() {
            detail.replaceChildren(); playerCharts.replaceChildren(); const p = people.get(selector.value); if (!p) return;
            metric(detail, "Parties jouées", p.played); metric(detail, "Victoires seules", p.wins); metric(detail, "Victoires partagées", p.draws); metric(detail, "Défaites", p.losses);
            metric(detail, "Taux de victoire (partagées incluses)", Math.round((p.wins + p.draws) / p.played * 100) + " %");
            metric(detail, "Score final moyen", (p.total / p.played).toFixed(1)); metric(detail, "Meilleur score final", Math.min(...p.scores)); metric(detail, "Moins bon score final", Math.max(...p.scores));
            metric(detail, "Score moyen par manche", p.rounds ? (p.roundTotal / p.rounds).toFixed(1) : "—"); metric(detail, "Meilleure manche", p.rounds ? p.bestRound : "—"); metric(detail, "Manches jouées", p.rounds); metric(detail, "Position moyenne", (p.positions / p.played).toFixed(1));
            playerCharts.append(window.skyjoCharts.donut("Résultats individuels", ["Victoires", "Égalités", "Défaites"], [p.wins, p.draws, p.losses]));
            const played = games.filter(g => g.ranking.some(q => norm(q.name) === selector.value)).sort((a,b) => a.endedAt.localeCompare(b.endedAt));
            const scores = played.map(g => g.ranking.find(q => norm(q.name) === selector.value).score);
            playerCharts.append(window.skyjoCharts.line("Scores au fil des parties", played.map(g => new Date(g.endedAt).toLocaleDateString("fr-FR")), [{name:p.name, values:scores}]));
            let streak = 0, record = 0;
            played.forEach(g => { const score = g.ranking.find(q => norm(q.name) === selector.value).score; if (score === Math.min(...g.ranking.map(q => q.score))) { streak++; record = Math.max(record, streak); } else streak = 0; });
            metric(detail, "Série actuelle de victoires", streak); metric(detail, "Record de victoires consécutives", record);
        }
        if (people.size) { container.append(el("h3", "Performances individuelles", "skyjo-dashboard-heading"), selector, detail, playerCharts); selector.addEventListener("change", update); update(); }
        else container.append(el("p", "Les statistiques apparaîtront après une partie terminée."));
        container.append(el("p", "Une victoire partagée est comptée comme une égalité et incluse dans le taux de victoire."));
    }
    window.skyjoStatistics = Object.freeze({ render });
})();
