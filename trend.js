import { KEYS, INFO, fmt, aggregate, dayLabel } from "./core.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const DASH = "—";
const COMBINED = "combined";
const ACID = "#cdfb66";
const compact = new Intl.NumberFormat("en", {
  notation: "compact", maximumFractionDigits: 1
});
const countLabel = (n) => fmt(n);
const el = (tag, attrs = {}, value) => {
  const node = document.createElement(tag);
  for (const [key, val] of Object.entries(attrs)) node.setAttribute(key, String(val));
  if (value !== undefined) node.textContent = value;
  return node;
};
const svgEl = (tag, attrs = {}, value) => {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, val] of Object.entries(attrs)) node.setAttribute(key, String(val));
  if (value !== undefined) node.textContent = value;
  return node;
};
const clean = (n) => typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : null;
const nameOf = (key) => key === COMBINED ? "Combined" : INFO[key].name;
const colorOf = (key) => key === COMBINED ? ACID : INFO[key].color;
function seriesValue(row, series) {
  if (series === COMBINED) {
    return aggregate(KEYS.map(key => clean(row[key])));
  }
  const value = clean(row[series]);
  return { value, count: value === null ? 0 : 1 };
}
function isComplete(v, series) {
  return v.value !== null && v.count === (series === COMBINED ? KEYS.length : 1);
}
function coverageText(v, series) {
  if (v.value === null) return "Unavailable";
  if (series === COMBINED && v.count < KEYS.length) return "Partial total · " + v.count + "/" + KEYS.length + " platforms";
  return null;
}
function niceTop(max, count = 4) {
  const raw = Math.max(1, max / count);
  const magnitude = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map(v => v * magnitude).find(n => n >= raw) || magnitude * 10;
  const top = step * count;
  return Number.isFinite(top) ? top : max;
}

export function setupTrend() {
  const tools = document.querySelector("#chart-tools");
  const chart = document.querySelector("#chart");
  const wrapper = chart.parentElement;
  const tip = document.querySelector("#chart-tip");
  const summary = document.querySelector("#chart-summary");
  const range = document.querySelector("#trend-range");
  const dailyRows = document.querySelector("#daily-rows");
  if (![tools, chart, wrapper, tip, summary, range, dailyRows].every(Boolean)) return () => {};
  const seriesList = [COMBINED, ...KEYS];
  const chips = new Map();
  let days = [];
  let selected = COMBINED;
  let activeDay = 0;
  let activeDate = null;
  let geometry = null;
  let focusTargets = [];
  let guide = null;
  let marker = null;
  let lastWidth = 0;
  let tipSignature = "";
  let resizeFrame = 0;

  chart.setAttribute("role", "group");
  chart.setAttribute("aria-label", "Daily views chart. Use arrow keys, Home or End to explore dates. Exact values are also available in the table below.");
  for (const key of seriesList) {
    const button = el("button", {
      type: "button", class: "chip", "data-platform": key,
      "aria-pressed": String(key === selected)
    }, nameOf(key));
    button.addEventListener("click", () => {
      selected = key;
      for (const [id, chip] of chips) chip.setAttribute("aria-pressed", String(id === selected));
      draw();
    });
    chips.set(key, button);
    tools.append(button);
  }

  function describe(index) {
    const v = geometry.points[index];
    const day = dayLabel(days[index].date, "long");
    const label = day + " · " + nameOf(selected);
    const state = coverageText(v, selected);
    const val = v.value === null ? DASH : countLabel(v.value);
    return {label, state, val};
  }
  function updateSelection(index, options = {}) {
    if (!geometry || !days.length) return;
    index = Math.max(0, Math.min(days.length - 1, index));
    const old = activeDay;
    activeDay = index;
    activeDate = days[index].date;
    if (focusTargets[old]) focusTargets[old].setAttribute("tabindex", "-1");
    if (focusTargets[index]) focusTargets[index].setAttribute("tabindex", "0");
    const { points, xAt, yAt } = geometry;
    const cx = xAt(index);
    guide.setAttribute("x1", cx);
    guide.setAttribute("x2", cx);
    const v = points[index];
    if (v.value === null) {
      marker.setAttribute("visibility", "hidden");
    } else {
      marker.setAttribute("visibility", "visible");
      marker.setAttribute("cx", cx);
      marker.setAttribute("cy", yAt(v.value));
      marker.setAttribute("fill", isComplete(v, selected) ? colorOf(selected) : "#101414");
      marker.setAttribute("stroke-dasharray", isComplete(v, selected) ? "none" : "2 2");
    }
    const { label, state, val } = describe(index);
    const signature = label + "|" + val + "|" + state;
    if (tipSignature !== signature) {
      tipSignature = signature;
      tip.replaceChildren(el("span", {}, label), el("strong", {}, val));
      if (state) tip.append(el("span", {class:"data-badge"}, state));
    }
    if (options.focus) focusTargets[index]?.focus({preventScroll: true});
  }

  function renderSummary(points) {
    const full = points.filter(p => isComplete(p, selected)).length;
    const partial = points.filter(p => p.value !== null && !isComplete(p, selected)).length;
    const unavailable = points.length - full - partial;
    if (!full && !partial) {
      summary.textContent = "No daily views available for this series in the last 30 days.";
      return;
    }
    const pieces = [full + " of " + days.length + " days fully reported"];
    if (partial) pieces.push(partial + " partial " + (partial === 1 ? "day" : "days") + " (open markers, not connected to the total line)");
    if (unavailable) pieces.push(unavailable + " " + (unavailable === 1 ? "day" : "days") + " unavailable");
    summary.textContent = pieces.join(" · ");
  }

  function draw() {
    if (!days.length) return;
    const refocus = chart.contains(document.activeElement);
    const width = Math.max(120, Math.floor(wrapper.clientWidth || 300));
    lastWidth = wrapper.clientWidth;
    const mobile = width < 550;
    const height = mobile ? 202 : 212;
    const inset = {left: mobile ? 39 : 57, top: 16, right: mobile ? 11 : 20, bottom: 29};
    const left = inset.left, right = width - inset.right;
    const top = inset.top, bottom = height - inset.bottom;
    const points = days.map(row => seriesValue(row, selected));
    const numbers = points.map(p => p.value).filter(v => v !== null);
    const max = Math.max(0, ...numbers);
    const scaleTop = niceTop(max);
    const xAt = i => left + (right-left) * i / Math.max(1, points.length - 1);
    const yAt = n => bottom - (bottom-top) * n / scaleTop;
    geometry = { points, xAt, yAt, width, left, right };
    chart.setAttribute("viewBox", "0 0 " + width + " " + height);
    chart.setAttribute("width", width);
    chart.setAttribute("height", height);
    chart.replaceChildren();
    renderSummary(points);

    const grid = svgEl("g", {"aria-hidden":"true"});
    for (let i = 0; i <= 4; i++) {
      const n = scaleTop * i / 4;
      const y = yAt(n);
      grid.append(svgEl("line", {
        x1:left,x2:right,y1:y,y2:y,class:"grid-line"
      }),svgEl("text", {
        x:left-7,y:y+3.5,"text-anchor":"end",class:"axis-text"
      }, n > 999 ? compact.format(n) : String(Number(n.toFixed(2)))));
    }
    const ticks = mobile ? [0, 10, 20, 29] : [0, 5, 10, 15, 20, 25, 29];
    for (const i of ticks) {
      if (!days[i]) continue;
      grid.append(svgEl("text", {
        class:"axis-text",x:xAt(i), y:height-9,
        "text-anchor":i === 0 ? "start" : i === 29 ? "end" : "middle"
      }, dayLabel(days[i].date, "axis")));
    }
    chart.append(grid);

    if (!numbers.length) {
      chart.append(svgEl("text", {x:(left+right)/2,y:(top+bottom)/2,class:"chart-empty-label","text-anchor":"middle","aria-hidden":"true"},"No daily views available"));
    }
    const visuals = svgEl("g", {"aria-hidden":"true"});
    const ink = colorOf(selected);
    let path = "";
    let prevComplete = false;
    for (let i = 0; i < points.length; i++) {
      const v = points[i];
      if (!isComplete(v, selected)) { prevComplete = false; continue; }
      path += (prevComplete ? " L" : " M") + xAt(i).toFixed(2) + " " + yAt(v.value).toFixed(2);
      prevComplete = true;
    }
    if (path) visuals.append(svgEl("path", {d:path.trim(),class:"trace",stroke:ink}));
    for (let i=0; i < points.length; i++) {
      const v=points[i];
      if (v.value === null) continue;
      const complete = isComplete(v, selected);
      visuals.append(svgEl("circle", {
        cx:xAt(i), cy:yAt(v.value), r:complete?2.4:3.7,
        class:complete?"trace-point":"trace-point partial-point",
        fill:complete?ink:"#101414", stroke:ink,
        "stroke-width":complete?".5":"1.6",
        "stroke-dasharray":complete?"none":"2 1"
      }));
    }
    chart.append(visuals);
    guide = svgEl("line", {
      class:"pointer-line",x1:left,x2:left,y1:top,y2:bottom,"aria-hidden":"true"
    });
    marker = svgEl("circle", {class:"selected-marker",cx:left,cy:bottom,r:"5.1",fill:ink,stroke:ink,"stroke-width":"2","aria-hidden":"true"});
    chart.append(guide, marker);
    focusTargets = [];
    for (let i=0; i < days.length; i++) {
      const cellLeft = i === 0 ? left-5 : (xAt(i-1)+xAt(i))/2;
      const cellRight = i === days.length-1 ? right+5 : (xAt(i)+xAt(i+1))/2;
      const desc = describe(i);
      const hit=svgEl("rect",{class:"axis-hit",x:cellLeft,y:top-6,width:Math.max(1,cellRight-cellLeft),height:bottom-top+12,fill:"transparent",role:"button",tabindex:"-1","data-day-index":i,"aria-label":[desc.label,desc.val,desc.state].filter(Boolean).join(", ")});
      // Pointer movement follows dates without creating keyboard focus; click/tap and keyboard expose the same values.
      hit.addEventListener("pointerenter", () => updateSelection(i));
      hit.addEventListener("pointerdown", () => updateSelection(i));
      hit.addEventListener("click", () => updateSelection(i,{focus:true}));
      hit.addEventListener("focus", () => updateSelection(i));
      hit.addEventListener("keydown", event => {
        let index = i;
        switch(event.key) {
          case "ArrowLeft": case "ArrowUp": index--; break;
          case "ArrowRight": case "ArrowDown": index++; break;
          case "Home": index=0; break;
          case "End": index=days.length-1; break;
          case " ": case "Enter": break;
          default: return;
        }
        event.preventDefault();
        updateSelection(index,{focus:true});
      });
      focusTargets.push(hit);
      chart.append(hit);
    }
    updateSelection(activeDay, {focus:refocus});
  }

  function renderDailyTable() {
    const fragment = document.createDocumentFragment();
    for (const row of [...days].reverse()) {
      const tr = el("tr");
      tr.append(el("th", {scope:"row"}, dayLabel(row.date, "short")));
      for (const key of KEYS) tr.append(el("td", {}, countLabel(clean(row[key]))));
      const a = seriesValue(row, COMBINED);
      const total = el("td", {}, countLabel(a.value));
      if (a.value !== null && a.count < KEYS.length) {
        total.append(el("small", {class:"table-partial"}, "Partial · "+a.count+"/"+KEYS.length));
      }
      tr.append(total);
      fragment.append(tr);
    }
    dailyRows.replaceChildren(fragment);
  }

  function queueResize() {
    if (!days.length || wrapper.clientWidth === lastWidth || resizeFrame) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      if (wrapper.clientWidth !== lastWidth) draw();
    });
  }
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(queueResize).observe(wrapper);
  else window.addEventListener("resize", queueResize);

  return function update(model) {
    days = Array.isArray(model?.days) ? model.days : [];
    if (!days.length) {
      chart.replaceChildren();
      dailyRows.replaceChildren();
      tip.textContent = "Daily views are unavailable.";
      summary.textContent = "No daily data available.";
      range.textContent = "Last 30 days";
      geometry = null;
      return;
    }
    const preserved = days.findIndex(d => d.date === activeDate);
    activeDay = preserved < 0 ? days.length-1 : preserved;
    activeDate = days[activeDay].date;
    range.textContent = dayLabel(days[0].date, "short") + " – " + dayLabel(days[days.length-1].date, "short");
    renderDailyTable();
    draw();
  };
}
