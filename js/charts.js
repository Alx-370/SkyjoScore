(() => {
    "use strict";
    const ns = "http://www.w3.org/2000/svg";
    const colors = ["#00caff", "#ffb04a", "#a98cff", "#56dfa7", "#ff7c91", "#f6df68", "#89aaff", "#ef91ed"];
    function node(tag, attrs = {}) { const n = document.createElementNS(ns, tag); Object.entries(attrs).forEach(([k,v]) => n.setAttribute(k, String(v))); return n; }
    function text(tag, value) { const n = document.createElement(tag); n.textContent = value; return n; }
    function shell(title) { const section = document.createElement("section"); section.className = "skyjo-archive-card"; section.append(text("h3", title)); return section; }
    function point(svg, x, y, color, label) { const c = node("circle", { cx:x, cy:y, r:5, fill:color, tabindex:0, "aria-label":label }); const t = node("title"); t.textContent = label; c.append(t); svg.append(c); }
    function legend(section, series) { const list = document.createElement("ul"); list.className = "skyjo-chart-legend"; series.forEach((s,i) => { const li = text("li", s.name); li.style.borderColor = colors[i % colors.length]; list.append(li); }); section.append(list); }
    function line(title, labels, series) {
        const section = shell(title); const valid = series.filter(s => s.values.length);
        if (!labels.length || !valid.length) { section.append(text("p", "Aucune donnée disponible.")); return section; }
        const nums = valid.flatMap(s => s.values).filter(Number.isFinite); if (!nums.length) return section;
        let min = Math.min(0, ...nums), max = Math.max(0, ...nums); if (min === max) max = min + 1;
        const x = i => 45 + (labels.length === 1 ? 250 : i * 500 / (labels.length - 1));
        const y = v => 20 + (max-v) * 200 / (max-min);
        const svg = node("svg", {viewBox:"0 0 580 255", role:"img", "aria-label": title});
        svg.append(node("line", {x1:45,x2:545,y1:y(0),y2:y(0),stroke:"#ffffff80"}));
        [min, max].forEach(v => { const t = node("text", {x:3,y:y(v)+4,fill:"white", "font-size":12}); t.textContent = String(v); svg.append(t); });
        valid.forEach((s,i) => {
            const color = colors[i % colors.length];
            svg.append(node("polyline", {points:s.values.map((v,j) => `${x(j)},${y(v)}`).join(" "),fill:"none",stroke:color,"stroke-width":3}));
            s.values.forEach((v,j) => point(svg,x(j),y(v),color,`${s.name}, ${labels[j]} : ${v}`));
        });
        section.append(svg); legend(section, valid);
        const details = document.createElement("details"); details.append(text("summary", "Afficher les données du graphique"));
        valid.forEach(s => details.append(text("p", s.name + " : " + s.values.map((v,i) => `${labels[i]} : ${v}`).join(" ; ")))); section.append(details); return section;
    }
    function donut(title, labels, values) {
        const section = shell(title); const total = values.reduce((a,b) => a+b,0);
        if (!total) { section.append(text("p", "Aucune donnée disponible.")); return section; }
        const svg = node("svg", {viewBox:"0 0 200 200",role:"img","aria-label":title}); let offset = 0;
        values.forEach((v,i) => { const fraction = v / total; const circle = node("circle", {cx:100,cy:100,r:70,fill:"none",stroke:colors[i % colors.length],"stroke-width":25,"stroke-dasharray":`${fraction*439.82} 439.82`,"stroke-dashoffset":-offset*439.82,transform:"rotate(-90 100 100)",tabindex:0,"aria-label":`${labels[i]} : ${v}`}); const t=node("title"); t.textContent=`${labels[i]} : ${v}`; circle.append(t); svg.append(circle); offset += fraction; });
        section.append(svg); legend(section, labels.map((name,i) => ({name:`${name} : ${values[i]}`}))); return section;
    }
    function game(game) { const sums = game.players.map(() => 0); const series = game.players.map(name => ({name,values:[]})); game.rounds.forEach(r => r.forEach((v,i) => { sums[i] += v; series[i].values.push(sums[i]); })); return line("Évolution des scores cumulés", game.rounds.map((_,i) => `Manche ${i+1}`), series); }
    window.skyjoCharts = Object.freeze({line, donut, game});
})();
