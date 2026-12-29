const $ = s => document.querySelector(s);
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const num = d3.format(","), pct = (x, d = 1) => (x < 0 ? "−" : "") + Math.abs(x * 100).toFixed(d) + "%";
const signed = x => (x > 0 ? "+" : "") + pct(x);
const range = a => `${signed(a.low).replace(".0%", "%")} to ${signed(a.high).replace(".0%", "%")}`;
const aed = x => "AED " + num(Math.round(x));
const BUY = "#e8794f", RENT = "#2f9fd0";
const month = d3.utcParse("%Y-%m"), nice = d3.utcFormat("%b %Y");
gsap.registerPlugin(ScrollTrigger);

const tip = $("#tip");
function showTip(html, e) {
  tip.innerHTML = html; tip.style.opacity = 1;
  const b = tip.getBoundingClientRect();
  tip.style.transform = `translate(${Math.max(8, Math.min(innerWidth - b.width - 8, e.clientX + 14))}px,${Math.max(8, e.clientY - b.height - 14)}px)`;
}
const hideTip = () => { tip.style.opacity = 0; };
const list = a => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a.at(-1);

Promise.all([d3.json("data/site.json"), d3.json("data/coast.json"), d3.json("data/centres.json")]).then(([data, coast, centres]) => {
  data.areas.forEach(a => Object.assign(a, centres.find(c => c.id === a.id)));
  const areas = data.areas, by = k => [...areas].filter(a => a[k] != null).sort((a, b) => b[k] - a[k]);
  words(data, by); story(areas, coast, by); market(data.market); gap(data.gap);
  compare(areas); calculator(areas); model(data.model); table(areas);
  let w = innerWidth, wait;
  addEventListener("resize", () => {
    if (innerWidth === w) return;       // phone address bars change height only
    clearTimeout(wait);
    wait = setTimeout(() => { w = innerWidth; hideTip(); redraw.forEach(f => f()); ScrollTrigger.refresh(); }, 150);
  });
  ScrollTrigger.refresh();
}).catch(err => {
  console.error(err);
  $("#lead").textContent = "The data didn't load. If you opened this file directly, start a small local server instead (see the README).";
});
const redraw = [];

function words(d, by) {
  const g = by("growth"), y = by("yield"), p = by("price"), t = d.totals;
  $("#lead").textContent = `Ready flats in ${g[0].area} rose about ${pct(g[0].growth, 0)} in a year. In ${y[0].area}, a year's rent is worth ${pct(y[0].yield)} of the price. Here is what ${num(t.sales)} sales and ${(t.rents / 1e6).toFixed(1)} million rental contracts say.`;
  $("#t-price").textContent = `Each bubble is an area, sized by ready flats sold in the last 12 months. ${p[0].area} is the most expensive at ${aed(p[0].price)} per sqm. ${p.at(-1).area} costs ${aed(p.at(-1).price)}.`;
  const down = g.filter(a => a.growth < 0).length;
  $("#t-growth").textContent = `${list(g.slice(0, 3).map(a => `${a.area} (${signed(a.growth)})`))} rose most. ${g[0].area} had only ${g[0].sales} matching sales, so its true rise is likely between ${pct(g[0].low, 0)} and ${pct(g[0].high, 0)}. Of ${g.length} areas, ${down} fell, but only ${g.filter(a => a.high < 0).length} by a clear margin.`;
  $("#t-yield").textContent = `This is a year's rent as a share of the price, before costs. ${y[0].area} leads at ${pct(y[0].yield)}. ${y.at(-1).area} is lowest at ${pct(y.at(-1).yield)}.`;
  const big = (id, v) => { $("#b-" + id).textContent = $("#b-" + id).dataset.v = v; };
  big("price", aed(p[0].price)); big("growth", signed(g[0].growth)); big("yield", pct(y[0].yield));
  const both = g.filter(a => a.growth > .08 && a.yield > .07);
  $("#t-scatter").textContent = `Further right means faster price growth. Higher means more rent for the price. The shaded box holds the ${both.length} areas that grew over 8% with rent above 7% of the price: ${list(both.map(a => a.area))}.`;
  big("scatter", `${both.length} of ${g.length}`);
  $("#period").textContent = `${t.from_month} to ${t.to_month}`;
  $("#n-size").innerHTML = `<b>${num(t.sales)} home sales and ${num(t.rents)} home rents</b> since January 2018, cleaned with SQL in DuckDB. Sales run to ${d3.utcFormat("%-d %B %Y")(new Date(t.data_date))}.`;
}

function story(areas, coast, by) {
  const svg = d3.select("#map"), axes = svg.append("g").style("opacity", 0), scene = svg.append("g"), land = scene.append("g");
  const shade = svg.append("defs").append("linearGradient").attr("id", "shade");
  [[0, .12], [.3, 0], [1, .55]].forEach(([o, a]) => shade.append("stop").attr("offset", o).attr("stop-color", "#071a21").attr("stop-opacity", a));
  // One view for everything: tilt 1 is the opening 3D-style map, tilt 0 is flat.
  const view = { tilt: 1, grow: still ? 1 : 0 };
  const marks = scene.append("g").selectAll("g").data(areas.map(area => ({ area, x: 0, y: 0, r: 0, h: 0 }))).join("g").attr("class", "mark")
    .on("pointermove", (e, { area: a }) => showTip(`<b>${a.area}</b>${aed(a.price)} per sqm<br>Price change: ${signed(a.growth)} (likely ${range(a)})<br>Rent: ${pct(a.yield)} of price<br>${num(a.sales)} matching sales`, e)).on("pointerleave", hideTip);
  marks.append("path"); marks.append("path").attr("fill", "url(#shade)"); marks.append("ellipse").attr("class", "dot");
  const names = svg.append("g").selectAll("text").data(areas).join("text").attr("class", "name").attr("text-anchor", "middle").style("opacity", 0).text(a => a.area.replace(/ \(.+\)| & .+|, .+/g, ""));
  const seq = k => d3.scaleSequential(d3.interpolateLab("#3f7f90", "#ffe6b0")).domain(d3.extent(areas, d => d[k]));
  const top = d3.max(areas, a => Math.abs(a.growth)), cap = Math.min(.2, top);
  const color = {
    price: seq("price"), yield: seq("yield"),
    growth: d3.scaleDiverging([-cap, 0, cap], t => t < .5 ? d3.interpolateLab(RENT, "#8a9a9d")(t * 2) : d3.interpolateLab("#8a9a9d", "#ff8655")(t * 2 - 1)).clamp(true)
  };
  color.scatter = color.growth;
  const label = { price: by("price").slice(0, 3).concat(by("price").slice(-1)), growth: by("growth").slice(0, 5), yield: by("yield").slice(0, 3).concat(by("yield").slice(-1)), scatter: [...new Set([...by("growth").slice(0, 5), ...by("yield").slice(0, 1), ...by("price").slice(0, 1), ...by("growth").slice(-1)])] };
  let W, H, small, r, at, pivot, stacked, now = null;

  function draw() {
    const t = view.tilt, turn = t * 1.06, k = Math.cos(turn), up = Math.sin(turn) * view.grow, zoom = 1 + t * (small ? .12 : .16);
    const sx = small ? W / 2 : W * .66, down = t * (small ? H * .74 - pivot : H * .1);
    scene.attr("transform", `translate(${sx * (1 - zoom)},${pivot * (1 - zoom) + down}) scale(${zoom})`);
    land.attr("transform", `matrix(1,0,0,${k},0,${pivot * (1 - k)})`);
    marks.each(function (n) {
      const y = pivot + (n.y - pivot) * k, rx = n.r * (1 - .52 * t), ry = rx * k, h = n.h * up, el = this.lastChild;
      el.setAttribute("cx", n.x); el.setAttribute("cy", y - h); el.setAttribute("rx", rx); el.setAttribute("ry", ry);
      const side = h > .5 ? `M${n.x - rx},${y - h}V${y}A${rx},${ry} 0 0 0 ${n.x + rx},${y}V${y - h}Z` : "";
      this.children[0].setAttribute("d", side); this.children[1].setAttribute("d", side);
    });
    land.select(".sea").style("opacity", Math.max(0, 1 - t * 2));
    const far = t > .03; // standing columns overlap from the north; flat bubbles put small ones on top
    if (far !== stacked) { stacked = far; marks.sort(far ? (a, b) => b.area.lat - a.area.lat : (a, b) => b.area.sales - a.area.sales); }
  }
  const paint = (step, t) => marks.each(function ({ area: a }) {
    const c = d3.color(color[step](a[step === "scatter" ? "growth" : step]));
    gsap.to(this.lastChild, { fill: c.formatRgb(), duration: t, overwrite: true });
    gsap.to(this.firstChild, { fill: d3.interpolateLab(c, "#0c2730")(.2), duration: t, overwrite: true });
  });

  function size() {
    W = svg.node().clientWidth; H = svg.node().clientHeight; small = W <= 800;
    svg.attr("viewBox", `0 0 ${W} ${H}`);
    const k = Math.cos(25.07 * Math.PI / 180), b = { w: 55.04, e: 55.45, s: 24.89, n: 25.25 };
    const card = small ? d3.max(document.querySelectorAll(".card"), c => c.offsetHeight) + 24 : 0;
    const box = small ? [10, 215, W - 10, Math.max(400, H - card - 10)] : [Math.max(430, (W - 1120) / 2 + 420), H * .16, W - 60, H - 50];
    const s = Math.min((box[2] - box[0]) / ((b.e - b.w) * k), (box[3] - box[1]) / (b.n - b.s));
    const ox = (box[0] + box[2]) / 2 - (b.e + b.w) / 2 * k * s, oy = (box[1] + box[3]) / 2 + (b.n + b.s) / 2 * s;
    const xy = (lon, lat) => [lon * k * s + ox, oy - lat * s];
    pivot = (box[1] + box[3]) / 2;
    r = d3.scaleSqrt([0, d3.max(areas, a => a.sales)], [0, small ? 17 : 30]);
    const line = pts => "M" + pts.map(p => xy(...p).map(v => v.toFixed(1)).join()).join("L");
    const open = coast.find(w => w[0].join() !== w.at(-1).join()), islands = coast.filter(w => w !== open);
    const shore = line(open), isles = islands.map(line).join("");
    land.selectAll("*").remove();
    // Shallow water: two soft bands along the shore, like a sea chart.
    [[small ? 22 : 40, "#0e2d37"], [small ? 9 : 16, "#113540"]].forEach(([w, c]) => land.append("path").attr("d", shore).attr("fill", "none").attr("stroke", c).attr("stroke-width", w).attr("stroke-linejoin", "round"));
    land.append("path").attr("class", "land").attr("d", line([...open, [54.2, 24.2], [56.6, 24.2], [56.6, 25.9]]) + "Z");
    land.append("path").attr("d", isles).attr("class", "land").attr("stroke", "#3a6b77").attr("stroke-width", .8);
    land.append("path").attr("d", shore).attr("fill", "none").attr("stroke", "#3a6b77").attr("stroke-width", 1.2);
    if (!small) land.append("text").attr("class", "sea").attr("transform", `translate(${xy(55.06, 25.2)}) rotate(-50)`).text("Arabian Gulf");
    const m = small ? { l: 44, r: 20, t: 96, b: card + 64 } : { l: box[0] + 20, r: 60, t: 110, b: 90 };
    const x = d3.scaleLinear(d3.extent(areas, a => a.growth), [m.l + 24, W - m.r - 24]).nice(), y = d3.scaleLinear(d3.extent(areas, a => a.yield), [H - m.b - 20, m.t + 20]).nice();
    axes.selectAll("*").remove();
    axes.append("rect").attr("x", x(.08)).attr("y", m.t).attr("width", W - m.r - x(.08)).attr("height", y(.07) - m.t).attr("fill", "#123440").attr("rx", 10);
    axes.append("text").attr("class", "corner").attr("x", W - m.r - 14).attr("y", m.t + 26).attr("text-anchor", "end").text(small ? "Both" : "High on both");
    axes.append("g").attr("class", "axis").attr("transform", `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(small ? 4 : 6).tickFormat(v => pct(v, 0)).tickSize(0).tickPadding(10));
    axes.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat(v => pct(v, 0)).tickSize(0).tickPadding(8));
    axes.append("text").attr("class", "lbl").attr("x", W - m.r).attr("y", H - m.b + 44).attr("text-anchor", "end").text("Price growth in a year →");
    axes.append("text").attr("class", "lbl").attr("x", m.l - 24).attr("y", m.t - 12).text("↑ Yearly rent, % of price");
    at = { map: a => xy(a.lon, a.lat), scatter: a => [x(a.growth), y(a.yield)] };
    const tall = d3.scaleLinear([0, d3.max(areas, a => a.price)], [0, H * (small ? .17 : .3)]);
    if (!now) marks.each(n => { [n.x, n.y] = at.map(n.area); n.r = Math.max(small ? 6 : 9, r(n.area.sales)); });
    marks.each(n => { n.h = tall(n.area.price); });
  }
  function go(step, instant) {
    now = step;
    const t = instant || still ? 0 : .9;
    document.querySelector(".stage").classList.toggle("open", !step);
    if (!step) { gsap.to(names.nodes(), { opacity: 0, duration: t / 3, overwrite: true }); return; }
    const chart = step === "scatter", pos = chart ? at.scatter : at.map;
    const rad = a => chart ? Math.max(5, r(a.sales) * .6) : Math.max(small ? 5 : 6, r(a.sales));
    gsap.to(land.node(), { opacity: chart ? 0 : 1, duration: t, overwrite: true });
    gsap.to(axes.node(), { opacity: chart ? 1 : 0, duration: t, overwrite: true });
    marks.each((n, i) => { const [x, y] = pos(n.area); gsap.to(n, { x, y, r: rad(n.area), duration: t, delay: t && i * .012, ease: "power3.inOut", overwrite: true }); });
    gsap.to({}, { duration: t ? t + .5 : 0, onUpdate: draw, onComplete: draw });
    paint(step, t);
    // Labels go above the bubble, or below if that spot is taken.
    const used = [], place = new Map();
    for (const a of label[step]) {
      const [cx, cy] = pos(a), n = names.nodes()[areas.indexOf(a)], w = n.getComputedTextLength() + 6;
      const lx = Math.max(w / 2 + 4, Math.min(W - w / 2 - 4, cx));
      const spot = [cy - rad(a) - 7, cy + rad(a) + 17].find(ly => !used.some(u => Math.abs(u[0] - lx) < (u[2] + w) / 2 && Math.abs(u[1] - ly) < 17));
      if (spot != null) { used.push([lx, spot, w]); place.set(a, [lx, spot]); }
    }
    names.each(function (a) {
      const p = place.get(a);
      gsap.killTweensOf(this);
      if (!p) return gsap.to(this, { opacity: 0, duration: t / 3 });
      gsap.set(this, { opacity: 0, attr: { x: p[0], y: p[1] } });
      gsap.to(this, { opacity: 1, duration: t / 2, delay: t });
    });
    const c = color[step], dom = c.domain(), growth = step === "growth" || chart, a = dom[0], b = dom.at(-1);
    const f = growth ? v => signed(v).replace(".0", "") : step === "price" ? v => num(Math.round(v)) : v => pct(v);
    $("#legend").style.display = chart ? "none" : "";
    $("#legend").innerHTML = `${growth ? "Price change in a year" : step === "price" ? "Price per sqm, AED" : "Yearly rent, % of price"}<i style="background:linear-gradient(90deg,${d3.range(0, 1.01, .1).map(q => c(a + (b - a) * q))})"></i><span><b>${f(a)}</b><b>${f(b)}${growth && top > cap ? " or more" : ""}</b></span><a href="https://www.openstreetmap.org/copyright">Map © OpenStreetMap</a>`;
    if (!instant) countUp($("#b-" + step));
  }
  size(); paint("price", 0); go(null, true); draw();
  if (!still) gsap.to(view, { grow: 1, duration: 1.8, ease: "power3.out", delay: .15, onUpdate: draw });
  const flat = v => { view.tilt = v; draw(); };
  if (still) ScrollTrigger.create({ trigger: ".hero", start: "bottom 80%", onEnter: () => flat(0), onLeaveBack: () => flat(1) });
  else gsap.to(view, { tilt: 0, ease: "power1.inOut", onUpdate: draw, scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom 65%", scrub: .5 } });
  document.querySelectorAll(".step").forEach((el, i) => ScrollTrigger.create({
    trigger: el, start: "top 55%", end: "bottom 55%",
    onEnter: () => go(el.dataset.step), onEnterBack: () => go(el.dataset.step), onLeaveBack: () => { if (!i) go(null); }
  }));
  redraw.push(() => { size(); go(now, true); draw(); });
}

// Counts a headline number up from zero, keeping its text and decimals.
function countUp(el) {
  const m = el?.dataset.v?.match(/^(.*?)([\d,.]+)(.*)$/);
  if (!m || still) return;
  const end = +m[2].replace(/,/g, ""), d = (m[2].split(".")[1] || "").length, f = d3.format(`,.${d}f`), o = { v: end * .6 };
  gsap.to(o, { v: end, duration: .9, ease: "power2.out", overwrite: true, onUpdate: () => { el.textContent = m[1] + f(o.v) + m[3]; }, onComplete: () => { el.textContent = el.dataset.v; } });
}

// A line chart with a crosshair. series: [{name, color, points: [[x, y]]}]
function lines(el, { series, x, y, xText, tip: tipY, zero, label = true, xTicks = 5, smooth, fill, at: pick }) {
  return first => {
    const node = $(el); node.innerHTML = "";
    const W = node.clientWidth, H = node.clientHeight, m = { t: 14, r: label ? 96 : 14, b: 28, l: 52 };
    const all = series.flatMap(s => s.points);
    const sx = (x === "time" ? d3.scaleUtc() : d3.scaleLinear()).domain(d3.extent(all, p => p[0])).range([m.l, W - m.r]);
    const lo = d3.min(all, p => p[1]), sy = d3.scaleLinear().domain([zero ? Math.min(0, lo) : lo, d3.max(all, p => p[1])]).nice().range([H - m.b, m.t]);
    const svg = d3.select(node).append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img").attr("aria-label", series.map(s => `${s.name}: from ${y(s.points[0][1])} to ${y(s.points.at(-1)[1])}`).join(". "));
    svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(sy).ticks(5).tickFormat(y).tickSize(-(W - m.l - m.r)).tickPadding(10));
    const ax = d3.axisBottom(sx).tickSize(0).tickPadding(12);
    x === "time" ? ax.ticks(W < 480 ? 4 : 7).tickFormat(d3.utcFormat("%Y")) : ax.ticks(xTicks).tickFormat(d3.format("d"));
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${H - m.b})`).call(ax);
    const path = d3.line(p => sx(p[0]), p => sy(p[1])), wipe = svg.append("clipPath").attr("id", el.slice(1) + "-w").append("rect").attr("height", H).attr("width", W);
    const plot = svg.append("g").attr("clip-path", `url(${el}-w)`);
    if (fill === "between") plot.append("path").attr("d", d3.area().x((p, i) => sx(p[0])).y0((p, i) => sy(series[1].points[i][1])).y1(p => sy(p[1]))(series[0].points)).attr("fill", "#5d858f").attr("opacity", .2);
    const ends = series.map(s => sy(s.points.at(-1)[1]));
    if (ends.length === 2 && Math.abs(ends[0] - ends[1]) < 18) { const up = ends[0] <= ends[1] ? 0 : 1, c = (ends[0] + ends[1]) / 2; ends[up] = c - 9; ends[1 - up] = c + 9; }
    series.forEach((s, i) => {
      if (fill === "under") plot.append("path").attr("d", d3.area().x(p => sx(p[0])).y0(sy(0)).y1(p => sy(p[1]))(s.points)).attr("fill", s.color).attr("opacity", .16);
      if (smooth) plot.append("path").attr("d", path(s.points)).attr("fill", "none").attr("stroke", s.color).attr("stroke-width", 1).attr("opacity", .45);
      const pts = smooth ? s.points.map((p, j) => [p[0], d3.mean(s.points.slice(Math.max(0, j - smooth + 1), j + 1), q => q[1])]) : s.points;
      plot.append("path").attr("d", path(pts)).attr("fill", "none").attr("stroke", s.color).attr("stroke-width", 2.5).attr("stroke-linejoin", "round").attr("stroke-linecap", "round");
      if (label) {
        const last = pts.at(-1); if (smooth) ends[i] = sy(last[1]);
        svg.append("circle").attr("cx", sx(last[0])).attr("cy", sy(last[1])).attr("r", 4.5).attr("fill", s.color);
        svg.append("text").attr("class", "lbl").attr("x", sx(last[0]) + 11).attr("y", ends[i] + 4).text(s.name);
      }
    });
    if (pick != null) {
      svg.append("line").attr("x1", sx(pick)).attr("x2", sx(pick)).attr("y1", m.t).attr("y2", H - m.b).attr("stroke", "#eaf3f2").attr("stroke-width", 1.5).attr("stroke-dasharray", "3 4");
      series.forEach(s => svg.append("circle").attr("cx", sx(pick)).attr("cy", sy(s.points.find(p => p[0] === pick)[1])).attr("r", 6).attr("fill", s.color).attr("stroke", "#eaf3f2").attr("stroke-width", 2));
    }
    if (first && !still) gsap.from(wipe.node(), { attr: { width: m.l }, duration: 1.5, ease: "power2.inOut", scrollTrigger: { trigger: node, start: "top 80%" } });
    crosshair(svg, { series, sx, W, H, m, text: v => `<b>${xText(v)}</b>` + series.map(s => { const p = s.points.find(q => +q[0] === v); return p ? `${s.name}: ${(tipY || y)(p[1])}` : ""; }).filter(Boolean).join("<br>") });
  };
}

function crosshair(svg, { series, sx, W, H, m, text }) {
  const line = svg.append("line").attr("class", "cross").attr("y1", m.t).attr("y2", H - m.b).style("opacity", 0);
  const xs = [...new Set(series.flatMap(s => s.points.map(p => +p[0])))].sort((a, b) => a - b);
  svg.append("rect").attr("x", m.l).attr("width", W - m.l - m.r).attr("height", H).attr("fill", "transparent").style("touch-action", "pan-y")
    .on("pointermove", e => {
      const v = xs[d3.bisectCenter(xs, +sx.invert(d3.pointer(e, svg.node())[0]))];
      line.attr("x1", sx(v)).attr("x2", sx(v)).style("opacity", 1); showTip(text(v), e);
    }).on("pointerleave", () => { line.style("opacity", 0); hideTip(); });
}

function market(rows) {
  const pick = (stage, k) => rows.filter(r => r.stage === stage).map(r => [month(r.m), r[k]]);
  const mk = k => [{ name: "Off-plan", color: BUY, points: pick("Off-plan", k) }, { name: "Ready", color: RENT, points: pick("Ready", k) }];
  const last = rows.at(-1).m, prior = (+last.slice(0, 4) - 1) + last.slice(4);
  const sum = m => d3.sum(rows.filter(r => r.m === m), r => r.sales), change = sum(last) / sum(prior) - 1;
  const ready = m => rows.find(r => r.m === m && r.stage === "Ready").p;
  $("#h-market").textContent = change < 0 ? "Fewer flats are selling, but ready prices are holding" : "More flats are selling";
  $("#t-market").textContent = `${num(sum(last))} flats sold in ${d3.utcFormat("%B %Y")(month(last))}, ${pct(Math.abs(change), 0)} ${change < 0 ? "fewer" : "more"} than a year before. The typical ready flat cost ${aed(ready(last))} per sqm, against ${aed(ready(prior))}.`;
  const a = lines("#c-price", { series: mk("p"), x: "time", y: num, tip: aed, xText: v => nice(v), smooth: 3 }), b = lines("#c-sales", { series: mk("sales"), x: "time", y: num, zero: true, fill: "under", xText: v => nice(v) });
  a(true); b(true); redraw.push(a, b);
}

function gap(rows) {
  const last = rows.at(-1), peak = rows.reduce((a, b) => b.gap > a.gap ? b : a), low = rows.reduce((a, b) => b.gap < a.gap ? b : a);
  const q = s => `the ${["first", "second", "third", "fourth"][Math.floor((+s.slice(5) - 1) / 3)]} quarter of ${s.slice(0, 4)}`;
  $("#h-gap").textContent = "Moving costs renters more, but the gap is closing";
  $("#t-gap").textContent = `For the same area and number of bedrooms, new tenants paid ${pct(Math.abs(low.gap), 0)} less than renewing tenants in ${q(low.q)}. That flipped to ${pct(peak.gap, 0)} more in ${q(peak.q)}. In ${q(last.q)} it was ${pct(last.gap, 0)}.`;
  const points = rows.map(r => [month(r.q), r.gap]);
  const draw = first => {
    const node = $("#c-gap"); node.innerHTML = "";
    const W = node.clientWidth, H = node.clientHeight, m = { t: 44, r: 30, b: 34, l: 48 };
    const sx = d3.scaleUtc(d3.extent(points, p => p[0]), [m.l, W - m.r]), sy = d3.scaleLinear([-.1, .2], [H - m.b, m.t]);
    const svg = d3.select(node).append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img").attr("aria-label", $("#t-gap").textContent);
    svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(sy).ticks(4).tickFormat(v => v ? signed(v).replace(".0", "") : "Same").tickSize(-(W - m.l - m.r)).tickPadding(10));
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${H - m.b})`).call(d3.axisBottom(sx).ticks(W < 480 ? 4 : 8).tickFormat(d3.utcFormat("%Y")).tickSize(0).tickPadding(14));
    const wipe = svg.append("clipPath").attr("id", "gap-w").append("rect").attr("width", W).attr("height", H);
    const area = d3.area(p => sx(p[0]), sy(0), p => sy(p[1])).curve(d3.curveMonotoneX)(points), plot = svg.append("g").attr("clip-path", "url(#gap-w)");
    [["up", 0, sy(0), "#c4532b"], ["dn", sy(0), H - sy(0), "#1c7bab"]].forEach(([id, y, h, c]) => {
      svg.append("clipPath").attr("id", "gap-" + id).append("rect").attr("y", y).attr("width", W).attr("height", h);
      const g = plot.append("g").attr("clip-path", `url(#gap-${id})`);
      g.append("path").attr("d", area).attr("fill", c).attr("opacity", .22);
      g.append("path").attr("d", d3.line(p => sx(p[0]), p => sy(p[1])).curve(d3.curveMonotoneX)(points)).attr("fill", "none").attr("stroke", c).attr("stroke-width", 3.5);
    });
    svg.append("line").attr("x1", m.l).attr("x2", W - m.r).attr("y1", sy(0)).attr("y2", sy(0)).attr("stroke", "#1b3a44").attr("stroke-width", 1.5);
    [[peak, -16, "middle", 0], [low, 28, "middle", 0], [last, 34, "end", 8]].forEach(([d, dy, anchor, dx]) => {
      svg.append("circle").attr("cx", sx(month(d.q))).attr("cy", sy(d.gap)).attr("r", 6).attr("fill", d.gap > 0 ? "#c4532b" : "#1c7bab").attr("stroke", "#f3ead6").attr("stroke-width", 2.5);
      svg.append("text").attr("class", "call").attr("x", sx(month(d.q)) + dx).attr("y", sy(d.gap) + dy).attr("text-anchor", anchor).text(signed(d.gap).replace(/\.\d/, "") === "" ? "" : (d.gap > 0 ? "+" : "") + pct(d.gap, 0));
    });
    const tight = W < 600, words = [[tight ? "Pay more" : "New tenants pay more", sy(0) - 14], [tight ? "Pay less" : "New tenants pay less", sy(0) + 24]];
    words.forEach(([s, y]) => svg.append("text").attr("class", "side").attr("x", sx(points[tight ? 19 : 24][0])).attr("y", y).text(s));
    if (first && !still) gsap.from(wipe.node(), { attr: { width: m.l }, duration: 1.8, ease: "power2.inOut", scrollTrigger: { trigger: node, start: "top 75%" } });
    crosshair(svg, { series: [{ points }], sx, W, H, m, text: v => `<b>Quarter from ${nice(v)}</b>New vs renewing: ${signed(points.find(p => +p[0] === v)[1])}` });
  };
  draw(true); redraw.push(draw);
}

const options = areas => [...areas].sort((a, b) => a.area.localeCompare(b.area)).map(a => `<option value="${a.id}">${a.area}</option>`).join("");

function compare(areas) {
  const s1 = $("#a1"), s2 = $("#a2"); s1.innerHTML = s2.innerHTML = options(areas); s1.value = 330; s2.value = 441;
  [s1, s2].forEach(dropdown);
  let draw;
  const facts = [["Price per sqm", "price", a => aed(a.price)], ["Price change in a year", "growth", a => signed(a.growth)], ["Yearly rent, % of price", "yield", a => pct(a.yield)], ["Matching flats sold", "sales", a => num(a.sales)]];
  $("#strips").innerHTML = facts.map(([n, k]) => { const [lo, hi] = d3.extent(areas, a => a[k]), x = v => (v - lo) / (hi - lo) * 100; return `<div class="strip"><p>${n}</p><div class="vals"><span class="key" style="--k:var(--buy)"></span><span class="key" style="--k:var(--rent)"></span></div><div class="rail" aria-hidden="true">${areas.map(a => `<i style="left:${x(a[k])}%"></i>`).join("")}<b class="p1"></b><b class="p2"></b></div></div>`; }).join("");
  const show = first => {
    const A = areas.find(a => a.id == s1.value), B = areas.find(a => a.id == s2.value);
    const short = a => a.area.match(/\((.+)\)/)?.[1] || a.area.split(/ & |, /)[0].split(" ").slice(0, 2).join(" ");
    document.querySelectorAll(".strip").forEach((el, i) => {
      const [, k, f] = facts[i], [lo, hi] = d3.extent(areas, a => a[k]);
      [A, B].forEach((a, j) => { el.querySelectorAll(".key")[j].innerHTML = `<span class="sr">${a.area}: </span>${f(a)}`; el.querySelector(".p" + (j + 1)).style.left = (a[k] - lo) / (hi - lo) * 100 + "%"; });
    });
    const beds = [...new Set([...A.homes, ...B.homes].map(h => h.bedrooms))].sort((a, b) => (b === "Studio") - (a === "Studio") || a.localeCompare(b));
    const cell = (a, b) => { const h = a.homes.find(h => h.bedrooms === b); return h ? `<b>${num(Math.round(h.price / 1000) * 1000)}</b><small>rent ${num(Math.round(h.rent / 1000) * 1000)} a year</small>` : "<small>Too few sales</small>"; };
    $("#homes").innerHTML = `<table><caption>Typical flat price and yearly rent, AED</caption><thead><tr><th scope="col">Area</th>${beds.map(b => `<th scope="col">${b}</th>`).join("")}</tr></thead><tbody>${(A === B ? [A] : [A, B]).map((a, i) => `<tr><th scope="row"><span class="key" style="--k:var(--${i ? "rent" : "buy"})">${a.area}</span></th>${beds.map(b => `<td>${cell(a, b)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    const mk = (a, c) => ({ name: short(a), color: c, points: a.trend });
    draw = lines("#c-compare", { series: A === B ? [mk(A, BUY)] : [mk(A, BUY), mk(B, RENT)], y: num, tip: aed, xText: v => v, xTicks: 5 });
    draw(first);
  };
  s1.onchange = s2.onchange = () => show(false); show(true); redraw.push(() => draw(false));
}

function calculator(areas) {
  const f = k => $("#f-" + k), keys = ["price", "rent", "years", "deposit", "rate", "term", "fees", "sell", "service", "growth", "rentgrowth", "savings"];
  f("area").innerHTML = options(areas.filter(a => a.homes.length)); f("area").value = 441;
  const boxes = keys.filter(k => k !== "years");
  boxes.forEach(k => stepper(f(k))); dropdown(f("area")); dropdown(f("beds"));
  let home, draw;
  const area = () => areas.find(a => a.id == f("area").value);
  const fill = () => { home = area().homes.find(h => h.bedrooms === f("beds").value); writeNumber(f("price"), Math.round(home.price / 1000) * 1000); writeNumber(f("rent"), Math.round(home.rent / 1000) * 1000); };
  const beds = () => { const old = f("beds").value || "1 bed", hs = area().homes; f("beds").innerHTML = hs.map(h => `<option>${h.bedrooms}</option>`).join(""); f("beds").value = hs.some(h => h.bedrooms === old) ? old : hs[0].bedrooms; f("beds").sync(); fill(); };
  // The track is blue in years where renting costs less and orange where buying does.
  const slide = (years, res) => {
    const pos = y => (y - 1) / 19 * 100, s = f("years"), o = $("#o-years");
    o.textContent = years; o.style.setProperty("--p", pos(years) / 100);
    s.setAttribute("aria-valuetext", `${years} year${years > 1 ? "s" : ""}`);
    s.style.setProperty("--track", res ? `linear-gradient(90deg,${res.years.map(e => { const c = e.buy <= e.rent ? BUY : RENT; return `${c} ${pos(e.year - .5)}%,${c} ${pos(e.year + .5)}%`; }).join(",")})` : "#5d858f");
  };
  const run = () => {
    const v = { sqm: home.sqm };
    for (const k of keys) v[k] = readNumber(f(k));
    const wrong = k => Number.isNaN(v[k]) || v[k] < +f(k).min || (f(k).max && v[k] > +f(k).max);
    boxes.forEach(k => f(k).setAttribute("aria-invalid", wrong(k)));
    slide(v.years, null);
    if (boxes.some(wrong)) { $("#verdict").textContent = "Check the numbers"; $("#verdict-more").textContent = "One of the boxes is empty or out of range."; return; }
    const res = rentVsBuy(v, 20); slide(v.years, res);
    const y = res.years[v.years - 1], d = Math.abs(y.buy - y.rent), stay = `${v.years} year${v.years > 1 ? "s" : ""}`;
    $("#verdict").textContent = `If you stay ${stay}, ${y.buy < y.rent ? "buying" : "renting"} costs about ${aed(Math.round(d / 1000) * 1000)} less.`;
    $("#verdict-more").textContent = (res.breakEven ? (res.breakEven === 1 ? "With these numbers, buying is cheaper from the first year." : `Buying becomes cheaper if you stay ${res.breakEven} years or more.`) : "With these numbers, buying doesn't stay cheaper within 20 years.") +
      ` You'd need ${aed(Math.round(res.upfront / 1000) * 1000)} up front and pay ${aed(Math.round(res.monthly / 10) * 10)} a month on the mortgage. Service charges for a ${Math.round(v.sqm)} sqm flat rise with rents.`;
    const most = Math.max(y.buy, y.rent, 1);
    $("#versus").innerHTML = [["Buying", y.buy, BUY], ["Renting", y.rent, RENT]].map(([n, v, c]) => `<div><span>${n}</span><b>${aed(Math.round(v / 1000) * 1000)}</b><i style="width:${Math.max(0, v / most * 100)}%;background:${c}"></i></div>`).join("");
    draw = lines("#c-calc", { series: [{ name: "Buying", color: BUY, points: res.years.map(e => [e.year, e.buy]) }, { name: "Renting", color: RENT, points: res.years.map(e => [e.year, e.rent]) }], y: d3.format("~s"), tip: aed, zero: true, fill: "between", at: v.years, xText: n => `Leave after ${n} year${n > 1 ? "s" : ""}`, xTicks: 6 });
    draw(false);
  };
  f("area").onchange = () => { beds(); run(); }; f("beds").onchange = () => { fill(); run(); };
  keys.forEach(k => f(k).addEventListener("input", run)); $("#form").onsubmit = e => e.preventDefault();
  beds(); run(); redraw.push(run);
}

function model(m) {
  const r = [...m.results].sort((a, b) => a.typical_error_pct - b.typical_error_pct), rule = r.find(x => x.model.includes("rule")), best = r[0];
  $("#h-model").textContent = `A model gets half of prices within ${Math.round(best.typical_error_pct)}%`;
  $("#t-model").textContent = `I trained models on ${num(m.train)} sales from 2023 to 2025 and tested them on ${num(m.test)} sales from 2026. The simple rule is size times the area's usual price. The random forest beat it. Linear regression did not. Typical error means half the guesses were closer than this. Lower is better.`;
  $("#c-model").innerHTML = r.map(x => `<div class="bar${x === best ? " best" : ""}"><span><b>${x === rule ? "Simple rule" : x.model}</b><b>${x.typical_error_pct.toFixed(1)}% typical error</b></span><i style="width:${x.typical_error_pct / r.at(-1).typical_error_pct * 100}%"></i></div>`).join("");
  if (!still) gsap.from("#c-model i", { scaleX: 0, duration: .9, stagger: .12, ease: "power3.out", scrollTrigger: { trigger: "#c-model", start: "top 85%" } });
}

function table(areas) {
  // The range drawn on one shared scale: dot for the estimate, line for the likely range, tick at zero.
  const lo = d3.min(areas, a => a.low), hi = d3.max(areas, a => a.high), x = v => ((v - lo) / (hi - lo) * 100).toFixed(1);
  const whisker = a => `<span class="whisk" title="${range(a)}"><span class="sr">${range(a)}</span><u style="left:${x(0)}%"></u><i style="left:${x(a.low)}%;right:${100 - x(a.high)}%"></i><b style="left:${x(a.growth)}%"></b></span>`;
  const cols = [["area", "Area", a => a.area], ["price", "AED per sqm", a => num(a.price)], ["growth", "Price change", a => signed(a.growth)], ["low", "Likely range", whisker], ["yield", "Rent, % of price", a => pct(a.yield)], ["sales", "Matching sales", a => num(a.sales)]];
  let key = "growth", desc = true;

  const draw = () => {
    const s = [...areas].sort((a, b) => (key === "area" ? a.area.localeCompare(b.area) : a[key] - b[key]) * (desc ? -1 : 1));
    $("#table").innerHTML = `<thead><tr>${cols.map(c => `<th scope="col"${c[0] === key ? ` aria-sort="${desc ? "descending" : "ascending"}"` : ""}><button data-k="${c[0]}">${c[1]}</button></th>`).join("")}</tr></thead><tbody>${s.map(a => `<tr>${cols.map(c => `<td>${c[2](a)}</td>`).join("")}</tr>`).join("")}</tbody>`;
  };
  $("#table").onclick = e => { const k = e.target.dataset.k; if (!k) return; desc = k === key ? !desc : k !== "area"; key = k; draw(); $(`#table [data-k="${k}"]`).focus(); };
  draw();
}

// The menu appears once the opening has scrolled away.
ScrollTrigger.create({ start: () => innerHeight * .7, end: "max", onToggle: s => $(".top").classList.toggle("on", s.isActive) });
