// ============================================================================
// Sections, in order: state, storage, text helpers, URL, labels, filtering,
// cards and table, cook state, the recipe sheet, copy text, validation, start-up.
// siteConfig, i18n and recipes are read from the JSON blocks in the page
// (site-config and recipe-data). The build writes them from assets/config.json
// and recipes/.
// ============================================================================

// ===== state =====
// One object holds everything that changes. Write to it only through the
// functions below, then call render() or renderSheet().
const state = {
  lang: "en",
  course: "all",
  country: "all",
  appliance: "all",
  difficulty: "all",
  timeMax: "all",
  query: "",
  sortColumn: "id",
  sortDirection: "asc",
  view: "grid", // "grid" (cards) or "table"
  sheetId: null, // the recipe open in the sheet, or null
  firstRender: true,
  swipeBusy: false,
};

const $ = (id) => document.getElementById(id);
const recipeById = (id) => recipes.find((r) => r.id === id) || null;
const pick = (o) => (o && (o[state.lang] || o.fr)) || "";

// ===== icons and chips =====
// Icons live in one sprite in the page (template.html, region "icons"). A label in
// config.json may start with an emoji for the dropdowns; chips drop it and show an icon.
const SVG_NS = "http://www.w3.org/2000/svg";

const APPLIANCE_ICON = {
  stovetop_pan: "pan",
  stovetop_pot: "pot",
  oven: "oven",
  microwave: "microwave",
  deep_fry: "fry",
  no_cook: "nocook",
};

const COURSE_ICON = {
  flatbread_dough: "bread",
  main_savory: "main",
  dessert_sweet: "dessert",
  starter_snack: "starter",
  soup_veloute: "soup",
};

function svgIcon(name, cls = "") {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", `icon ${cls}`.trim());
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(SVG_NS, "use");
  use.setAttribute("href", `#i-${name}`);
  svg.appendChild(use);
  return svg;
}

// "🍳 Skillet" and "★★☆ Intermediate" become "Skillet" and "Intermediate"
const labelText = (s) =>
  String(s || "")
    .replace(/^[^\p{L}\p{N}]+/u, "")
    .trim();

// "25 min", "1 h 10", "2 h"
function formatDuration(min) {
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  const rest = m % 60;
  return rest
    ? `${Math.floor(m / 60)} h ${String(rest).padStart(2, "0")}`
    : `${m / 60} h`;
}

// An icon and a word in a chip; variant is "heat", "cool" or "" for the plain chip
function setChip(el, iconName, text, variant = "") {
  el.classList.remove("chip-heat", "chip-cool");
  if (variant) el.classList.add(`chip-${variant}`);
  el.replaceChildren(svgIcon(iconName), document.createTextNode(text));
}

function applianceChip(el, appliance) {
  const t = i18n[state.lang];
  const variant =
    appliance === "oven" || appliance === "deep_fry"
      ? "heat"
      : appliance === "no_cook"
        ? "cool"
        : "";
  setChip(
    el,
    APPLIANCE_ICON[appliance] || "pot",
    labelText(t.applianceLabels[appliance] || appliance),
    variant,
  );
}

function courseChip(el, course) {
  const t = i18n[state.lang];
  setChip(
    el,
    COURSE_ICON[course] || "starter",
    labelText(t.courseLabels[course] || course),
  );
}

// Difficulty is a three-dot meter and a word, not stars
function difficultyChip(el, level) {
  const meter = document.createElement("span");
  meter.className = "meter";
  meter.dataset.level = [1, 2, 3].includes(level) ? level : 1;
  for (let i = 0; i < 3; i++) meter.appendChild(document.createElement("i"));
  el.replaceChildren(
    meter,
    document.createTextNode(labelText(getLocalizedDifficulty(level))),
  );
}

function originChip(el, origin) {
  if (origin && origin.flag) {
    const name = pick(origin.country);
    el.textContent = name ? `${origin.flag} ${name}` : origin.flag;
    el.hidden = false;
  } else {
    el.hidden = true;
  }
}

const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ===== storage =====
// rfStore (guarded localStorage with a memory fallback) lives in timers.js, loaded first.

// ===== text helpers =====

// Text without the recipe markup (**bold**, *italic*, [alert], ==mark==),
// for places that show a preview instead of rich text.
function plainText(raw) {
  return String(raw || "")
    .replace(/\[\/?(?:accent|alert|warm|info|success)\]/gi, "")
    .replace(/==|`/g, "")
    .replace(/\*+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Recipe markup to safe HTML. Styling lives in components.css (.rt-*), not here.
function formatRichText(raw) {
  if (!raw) return "";
  let text = String(raw)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  // Bold: **text** or __text__
  text = text.replace(/(\*\*|__)(.*?)\1/g, '<strong class="rt-b">$2</strong>');

  // Italic: *text* or _text_. A letter or digit next to the mark means it is not italic
  // (snake_case, 2*3). Checked without lookbehind, which older iOS Safari cannot parse.
  text = text.replace(
    /(^|[^a-zA-Z0-9])(\*|_)(.+?)\2(?![a-zA-Z0-9])/g,
    '$1<em class="rt-i">$3</em>',
  );

  // Highlight: ==text==
  text = text.replace(/==(.*?)==/g, '<mark class="rt-mark">$1</mark>');

  // Semantic marks
  ["accent", "alert", "warm", "info", "success"].forEach((tag) => {
    text = text.replace(
      new RegExp(`\\[${tag}\\](.*?)\\[\\/${tag}\\]`, "gi"),
      `<span class="rt-${tag}">$1</span>`,
    );
  });

  // Inline code / metric: `code`
  text = text.replace(/`([^`]+)`/g, '<code class="rt-code">$1</code>');

  return text;
}

// Filter and sort changes glide where the browser supports view transitions.
function renderAnimated() {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (document.startViewTransition && !reduce) {
    document.startViewTransition(() => render());
  } else {
    render();
  }
}

// ===== URL state =====
// Only non-default values are written, so the bare page has a clean address.
// ?recipe=<id>&q=<text>&course=&country=&appliance=&level=&time=&sort=&dir=&view=&lang=
const SORTABLE_COLUMNS = [
  "id",
  "title",
  "course",
  "appliance",
  "difficulty",
  "cookMin",
  "totalMin",
];

function isFilePage() {
  return location.protocol === "file:";
}

// push = true adds a history entry (opening the sheet), so the Android back
// gesture closes the sheet instead of leaving the page.
function syncUrl(push = false) {
  const p = new URLSearchParams();
  if (state.lang !== "en") p.set("lang", state.lang);
  if (state.query.trim() !== "") p.set("q", state.query.trim());
  if (state.course !== "all") p.set("course", state.course);
  if (state.country !== "all") p.set("country", state.country);
  if (state.appliance !== "all") p.set("appliance", state.appliance);
  if (state.difficulty !== "all") p.set("level", state.difficulty);
  if (state.timeMax !== "all") p.set("time", state.timeMax);
  if (state.sortColumn !== "id") p.set("sort", state.sortColumn);
  if (state.sortDirection !== "asc") p.set("dir", state.sortDirection);
  if (state.view !== "grid") p.set("view", state.view);
  if (state.sheetId) p.set("recipe", state.sheetId);
  const qs = p.toString();
  // A page opened from disk (file://) is its own origin, and the browser refuses to change
  // its query string. The part after # is always allowed, so state goes there instead.
  // The file URL is only ever "#..." with no path: a path, even the page's own, makes
  // Chrome log "Unsafe attempt to load URL" and treat the change as a navigation.
  let url;
  if (isFilePage()) {
    if (!qs && !location.hash) return;
    url = `#${qs}`;
  } else {
    url = location.pathname + (qs ? `?${qs}` : "");
  }
  try {
    if (push) history.pushState({ sheet: true }, "", url);
    else history.replaceState(history.state, "", url);
  } catch (_) {
    /* sandboxed frames may still refuse; the page works without the address */
  }
}

// The shared state, from ?query on a server or #fragment on a local file.
function readUrlParams() {
  const fromHash = new URLSearchParams(location.hash.replace(/^#/, ""));
  return isFilePage() || location.search === ""
    ? fromHash
    : new URLSearchParams(location.search);
}

function applyUrlState() {
  const p = readUrlParams();
  if (p.get("lang") === "fr") state.lang = "fr";
  state.query = p.get("q") || "";
  state.course = p.get("course") || "all";
  state.country = p.get("country") || "all";
  state.appliance = p.get("appliance") || "all";
  state.difficulty = p.get("level") || "all";
  state.timeMax = p.get("time") || "all";
  if (SORTABLE_COLUMNS.includes(p.get("sort")))
    state.sortColumn = p.get("sort");
  if (p.get("dir") === "desc") state.sortDirection = "desc";
  if (p.get("view") === "table") state.view = "table";
}

// Push state into the controls; a value the page does not offer falls back to "all".
function syncControls() {
  $("searchInput").value = state.query;
  [
    ["courseFilter", "course"],
    ["countryFilter", "country"],
    ["applianceFilter", "appliance"],
    ["difficultyFilter", "difficulty"],
    ["timeFilter", "timeMax"],
  ].forEach(([id, key]) => {
    const el = $(id);
    if (!el) return;
    el.value = state[key];
    if (el.value !== state[key]) {
      el.value = "all";
      state[key] = "all";
    }
  });
  updateSortIcons();
}

// ===== labels =====

function getLocalizedDifficulty(diff) {
  const t = i18n[state.lang];
  if (diff === 1) return t.diffBeginner;
  if (diff === 2) return t.diffInter;
  return t.diffAdv;
}

// Every label in the HTML says which key it shows. A missing key keeps the
// text already in the HTML, so a label is never blanked.
//   data-i18n="key"                      text
//   data-i18n-map="courseLabels"         text, looked up by the element's value
//   data-i18n-attr="title:key;aria-label:key"   attributes
function applyI18n() {
  const t = i18n[state.lang] || {};
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const value = t[el.dataset.i18n];
    if (typeof value === "string") el.textContent = value;
  });
  document.querySelectorAll("[data-i18n-map]").forEach((el) => {
    const value = (t[el.dataset.i18nMap] || {})[el.value];
    if (typeof value === "string") el.textContent = value;
  });
  document.querySelectorAll("[data-i18n-attr]").forEach((el) => {
    el.dataset.i18nAttr.split(";").forEach((pair) => {
      const [attr, key] = pair.split(":");
      if (typeof t[key] === "string") el.setAttribute(attr, t[key]);
    });
  });
}

function updateUILabels() {
  const t = i18n[state.lang];
  document.documentElement.lang = state.lang;
  $("langFlag").textContent = state.lang === "en" ? "🇬🇧" : "🇫🇷";
  $("langText").textContent = state.lang === "en" ? "EN / FR" : "FR / EN";
  $("modalLangFlag").textContent = state.lang === "en" ? "🇫🇷" : "🇬🇧";
  $("modalLangText").textContent = state.lang === "en" ? "FR" : "EN";
  applyI18n();
  syncThemeButton();
  // The course filter shows how many recipes there are in all
  const allCourses = document.querySelector(
    '#courseFilter option[value="all"]',
  );
  if (allCourses) allCourses.textContent = `${t.catAll} (${recipes.length})`;
  updateCountryFilterOptions();
}

function updateCountryFilterOptions() {
  const select = $("countryFilter");
  if (!select) return;

  const t = i18n[state.lang];

  // Extract unique countries from recipes with origin
  const countryMap = new Map();
  recipes.forEach((r) => {
    if (r.origin && r.origin.country) {
      const code = r.origin.flag || "";
      const name = r.origin.country[state.lang] || r.origin.country.fr;
      const key = r.origin.country.en || r.origin.country.fr;
      if (!countryMap.has(key)) {
        countryMap.set(key, { code, name, key });
      }
    }
  });

  const sortedCountries = Array.from(countryMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name),
  );

  select.innerHTML = "";
  const allOpt = document.createElement("option");
  allOpt.value = "all";
  allOpt.textContent = t.countryAll || "🌐 All Countries";
  select.appendChild(allOpt);

  sortedCountries.forEach((c) => {
    const opt = document.createElement("option");
    opt.value = c.key;
    opt.textContent = `${c.code} ${c.name}`.trim();
    select.appendChild(opt);
  });

  select.value = countryMap.has(state.country) ? state.country : "all";
  state.country = select.value;
}

// ===== filtering =====

// What a search looks in, built once per language and recipe.
const searchIndex = {};

function searchText(item) {
  const cache =
    searchIndex[state.lang] || (searchIndex[state.lang] = new Map());
  let text = cache.get(item.id);
  if (text === undefined) {
    text = [
      pick(item.title),
      pick(item.subtitle),
      plainText(pick(item.science)),
      item.tags.join(" "),
      item.ingredients.map((i) => pick(i.item)).join(" "),
    ]
      .join("\n")
      .toLowerCase();
    cache.set(item.id, text);
  }
  return text;
}

function getFilteredData() {
  const q = state.query.trim().toLowerCase();
  return recipes
    .filter((item) => {
      if (state.course !== "all" && item.course !== state.course) return false;
      if (state.country !== "all") {
        if (!item.origin || !item.origin.country) return false;
        const itemKey = item.origin.country.en || item.origin.country.fr;
        if (itemKey !== state.country) return false;
      }
      if (state.appliance !== "all" && item.appliance !== state.appliance)
        return false;
      if (
        state.difficulty !== "all" &&
        item.difficulty.toString() !== state.difficulty
      )
        return false;
      if (state.timeMax !== "all") {
        if (item.timings.totalMin > parseInt(state.timeMax, 10)) return false;
      }
      if (q !== "" && !searchText(item).includes(q)) return false;
      return true;
    })
    .sort((a, b) => {
      let cmp = 0;
      const col = state.sortColumn;
      if (col === "id") {
        cmp = a.id.localeCompare(b.id);
      } else if (col === "cookMin") {
        cmp = a.timings.cookMin - b.timings.cookMin;
      } else if (col === "totalMin") {
        cmp = a.timings.totalMin - b.timings.totalMin;
      } else if (col === "difficulty") {
        cmp = a.difficulty - b.difficulty;
      } else if (col === "title") {
        cmp = plainText(pick(a.title)).localeCompare(plainText(pick(b.title)));
      } else {
        cmp = String(a[col] || "").localeCompare(String(b[col] || ""));
      }

      if (cmp === 0) cmp = a.id.localeCompare(b.id);
      return state.sortDirection === "asc" ? cmp : -cmp;
    });
}

// ===== cards and table =====

function createCardElement(item) {
  const fragment = $("tmpl-card").content.cloneNode(true);
  const card = fragment.querySelector(".card-root");
  card.dataset.id = item.id;

  const t = i18n[state.lang];

  applianceChip(card.querySelector(".card-appliance"), item.appliance);
  courseChip(card.querySelector(".card-course"), item.course);
  difficultyChip(card.querySelector(".card-difficulty"), item.difficulty);
  originChip(card.querySelector(".card-origin"), item.origin);

  card.querySelector(".card-title").innerHTML = formatRichText(
    pick(item.title),
  );
  card.querySelector(".card-subtitle").textContent = pick(item.subtitle);
  card.querySelector(".card-science").textContent = plainText(
    pick(item.science),
  );

  card.querySelector(".card-lbl-cook").textContent = t.thCook;
  card.querySelector(".card-cook-time").textContent = formatDuration(
    item.timings.cookMin,
  );
  card.querySelector(".card-lbl-total").textContent = t.thTotal;
  card.querySelector(".card-total-time").textContent = formatDuration(
    item.timings.totalMin,
  );
  card.querySelector(".card-lbl-yield").textContent = yieldText(
    item,
    item.baseServings,
  );
  card.querySelector(".card-servings").textContent = item.baseServings;

  return fragment;
}

function createRowElement(item) {
  const fragment = $("tmpl-row").content.cloneNode(true);
  const row = fragment.querySelector(".table-row");
  row.dataset.id = item.id;

  const t = i18n[state.lang];

  row.querySelector(".row-title").innerHTML = formatRichText(pick(item.title));
  row.querySelector(".row-subtitle").textContent = pick(item.subtitle);
  courseChip(row.querySelector(".row-course"), item.course);
  applianceChip(row.querySelector(".row-appliance"), item.appliance);
  difficultyChip(row.querySelector(".row-difficulty"), item.difficulty);

  row.querySelector(".row-cook-time").textContent = formatDuration(
    item.timings.cookMin,
  );
  row.querySelector(".row-total-time").textContent = formatDuration(
    item.timings.totalMin,
  );
  row.querySelector(".row-btn-sheet").textContent = t.btnSheet;

  return fragment;
}

function renderCards() {
  const data = getFilteredData();
  const cardContainer = $("cardViewContainer");
  const emptyState = $("emptyState");
  $("total-count-badge").textContent = data.length;

  cardContainer.innerHTML = "";
  emptyState.hidden = data.length > 0;
  if (data.length === 0) return;

  cardContainer.classList.toggle("is-first-render", state.firstRender);
  const fragment = document.createDocumentFragment();
  data.forEach((item, i) => {
    const cardFragment = createCardElement(item);
    const root = cardFragment.querySelector(".card-root");
    root.style.setProperty("--i", i);
    root.style.viewTransitionName = `card-${item.id}`;
    fragment.appendChild(cardFragment);
  });
  cardContainer.appendChild(fragment);
  paintCardClocks(Date.now());
}

function renderTable() {
  const data = getFilteredData();
  const tbody = $("tableBody");
  const emptyState = $("emptyState");
  $("total-count-badge").textContent = data.length;

  tbody.innerHTML = "";
  emptyState.hidden = data.length > 0;
  if (data.length === 0) return;

  const fragment = document.createDocumentFragment();
  data.forEach((item) => fragment.appendChild(createRowElement(item)));
  tbody.appendChild(fragment);
}

function render() {
  const table = state.view === "table";
  $("tableViewContainer").hidden = !table;
  $("cardViewContainer").hidden = table;
  if (table) renderTable();
  else renderCards();
  state.firstRender = false;
  updateFiltersBadge();
  syncUrl();
}

// How many dropdown filters are active, shown on the folded "Filters" button
function updateFiltersBadge() {
  const badge = $("filtersActiveBadge");
  if (!badge) return;
  const active = [
    state.course,
    state.country,
    state.appliance,
    state.difficulty,
    state.timeMax,
  ].filter((v) => v !== "all").length;
  badge.textContent = active;
  badge.hidden = active === 0;
  // Reset shows only when there is something to reset
  const reset = $("resetFiltersBtn");
  if (reset) {
    reset.hidden =
      active === 0 &&
      state.query.trim() === "" &&
      state.sortColumn === "id" &&
      state.sortDirection === "asc";
  }
}

// Filters are always open on wide screens and folded on phones
function syncFiltersFold() {
  const fold = $("filtersFold");
  if (!fold) return;
  fold.open = window.matchMedia("(min-width: 640px)").matches;
}

function setViewMode(mode) {
  if (mode === "table" && window.matchMedia("(max-width: 639px)").matches) {
    mode = "grid";
  }
  state.view = mode;
  [
    ["viewGridBtn", "grid"],
    ["viewTableBtn", "table"],
  ].forEach(([id, value]) => {
    const btn = $(id);
    btn.classList.toggle("is-active", mode === value);
    btn.setAttribute("aria-pressed", String(mode === value));
  });
  render();
}

function sortTable(col) {
  if (state.sortColumn === col) {
    state.sortDirection = state.sortDirection === "asc" ? "desc" : "asc";
  } else {
    state.sortColumn = col;
    state.sortDirection = "asc";
  }
  updateSortIcons();
  render();
}

function updateSortIcons() {
  ["title", "course", "appliance", "difficulty", "cookMin", "totalMin"].forEach(
    (c) => {
      const icon = $(`sort-icon-${c}`);
      if (icon) {
        icon.textContent = "↕";
        icon.classList.remove("is-active");
      }
    },
  );
  const currentIcon = $(`sort-icon-${state.sortColumn}`);
  if (currentIcon) {
    currentIcon.textContent = state.sortDirection === "asc" ? "↑" : "↓";
    currentIcon.classList.add("is-active");
  }
}

function resetFilters() {
  state.course = "all";
  state.country = "all";
  state.appliance = "all";
  state.difficulty = "all";
  state.timeMax = "all";
  state.query = "";
  state.sortColumn = "id";
  state.sortDirection = "asc";
  syncControls();
  renderAnimated();
}

// ===== light / dark =====
// The choice is data-theme on <html>, saved under THEME_KEY. The inline script in the
// page head applies it before the first paint. With no choice the system decides.
const THEME_KEY = "rf-recipes:theme:v1";
const systemDark = window.matchMedia("(prefers-color-scheme: dark)");

function effectiveTheme() {
  return (
    document.documentElement.getAttribute("data-theme") ||
    (systemDark.matches ? "dark" : "light")
  );
}

// The button names the mode it switches to, and shows that mode's icon
function syncThemeButton() {
  const t = i18n[state.lang] || {};
  const dark = effectiveTheme() === "dark";
  const label = dark ? t.themeToLight : t.themeToDark;
  const btn = $("themeToggleBtn");
  if (typeof label === "string") {
    btn.title = label;
    btn.setAttribute("aria-label", label);
  }
  $("themeIcon").setAttribute("href", dark ? "#i-sun" : "#i-moon");
}

function toggleTheme() {
  const next = effectiveTheme() === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch (_) {
    /* the choice lasts for this visit only */
  }
  syncThemeButton();
}

function toggleLanguage() {
  state.lang = state.lang === "en" ? "fr" : "en";
  updateUILabels();
  render();
  // Only the words change: ticks, servings and the open fold stay as they are.
  if (state.sheetId) {
    renderSheet({ resetFold: false });
    updateSheetNav();
  }
  traySig = ""; // the tray's words changed
  renderTray();
  paintTimers();
}

// ===== cook state =====
// What the cook has done on each recipe, kept so a language switch, a swipe or a
// reload does not lose it. Dropped after 12 hours. Two recipes at once is fine.
const COOK_KEY = "rf-recipes:cook:v1";
const COOK_TTL_MS = 12 * 60 * 60 * 1000;
let cook = {}; // recipeId -> { servings, doneSteps: [], doneIngredients: [], at }

function isPristine(c, item) {
  return (
    c.doneSteps.length === 0 &&
    c.doneIngredients.length === 0 &&
    c.servings === item.baseServings
  );
}

function loadCook() {
  const raw = rfStore.get(COOK_KEY);
  const now = Date.now();
  cook = {};
  if (!raw || typeof raw !== "object") return;
  Object.entries(raw).forEach(([id, c]) => {
    if (
      recipeById(id) &&
      c &&
      typeof c.at === "number" &&
      now - c.at < COOK_TTL_MS &&
      Array.isArray(c.doneSteps) &&
      Array.isArray(c.doneIngredients) &&
      typeof c.servings === "number"
    ) {
      cook[id] = c;
    }
  });
}

function saveCook() {
  const keep = {};
  Object.entries(cook).forEach(([id, c]) => {
    if (!isPristine(c, recipeById(id))) keep[id] = c;
  });
  rfStore.set(COOK_KEY, keep);
}

function cookFor(id) {
  if (!cook[id]) {
    cook[id] = {
      servings: recipeById(id).baseServings,
      doneSteps: [],
      doneIngredients: [],
      at: Date.now(),
    };
  }
  return cook[id];
}

// Flip one tick. Returns true when the item is now done.
function toggleDone(kind, idx) {
  const c = cookFor(state.sheetId);
  const at = c[kind].indexOf(idx);
  if (at >= 0) c[kind].splice(at, 1);
  else c[kind].push(idx);
  c.at = Date.now();
  saveCook();
  return at < 0;
}

function setRowDone(row, checkboxSelector, done) {
  row.classList.toggle("is-done", done);
  row.querySelector(checkboxSelector).checked = done;
}

function adjustServings(delta) {
  if (!state.sheetId) return;
  const c = cookFor(state.sheetId);
  const next = c.servings + delta;
  if (next < 1 || next > 60) return;
  c.servings = next;
  c.at = Date.now();
  saveCook();
  $("modalServingsCount").textContent = next;
  $("modalServingsUnit").textContent = yieldText(
    recipeById(state.sheetId),
    next,
  );
  renderIngredients();
  renderIdeas(recipeById(state.sheetId));
  updateStepper();
  updateCookReset();
}

// "Start over": clears the ticks and puts the servings back to the recipe's own.
function resetCook() {
  if (!state.sheetId) return;
  delete cook[state.sheetId];
  saveCook();
  renderSheet({ resetFold: false });
}

function updateCookReset() {
  const item = recipeById(state.sheetId);
  const btn = $("modalCookReset");
  if (!item || !btn) return;
  btn.hidden = isPristine(cookFor(item.id), item);
}

// The first step not yet ticked is the one in hand, shown at full strength.
function markCurrentStep() {
  let found = false;
  Array.from($("modalSteps").children).forEach((row) => {
    const current = !found && !row.classList.contains("is-done");
    row.classList.toggle("is-current", current);
    if (current) found = true;
  });
}

// ===== the recipe sheet =====
// showSheet() decides which recipe is open (state). renderSheet() draws it from the
// state and the cook state. Drawing never resets anything.

let lastTrigger = null;

function formatAmount(ing, ratio) {
  if (ing.amount === null || ing.amount === undefined) return "";
  const scaled = Math.round(ing.amount * ratio * 10) / 10;
  const units = i18n[state.lang].unitLabels || {};
  return `${scaled} ${units[ing.unit] || ing.unit || ""}`.trim();
}

function renderIngredients() {
  const item = recipeById(state.sheetId);
  if (!item) return;
  const c = cookFor(item.id);
  const listEl = $("modalIngredientsList");
  listEl.innerHTML = "";

  const ratio = c.servings / item.baseServings;
  const tmpl = $("tmpl-ingredient-item");
  const fragment = document.createDocumentFragment();

  item.ingredients.forEach((ing, idx) => {
    const clone = tmpl.content.cloneNode(true);
    const row = clone.querySelector(".ing-row");
    row.dataset.idx = idx;
    setRowDone(row, ".ing-checkbox", c.doneIngredients.includes(idx));

    clone.querySelector(".ing-amount-str").textContent = formatAmount(
      ing,
      ratio,
    );
    clone.querySelector(".ing-name").textContent = pick(ing.item);

    const notesEl = clone.querySelector(".ing-notes");
    if (ing.notes) {
      notesEl.innerHTML = formatRichText(pick(ing.notes));
    } else {
      notesEl.remove();
    }
    fragment.appendChild(clone);
  });
  listEl.appendChild(fragment);
}

function renderSteps(item) {
  const c = cookFor(item.id);
  const container = $("modalSteps");
  container.innerHTML = "";
  const tmpl = $("tmpl-step-item");
  const fragment = document.createDocumentFragment();
  item.steps.forEach((st, idx) => {
    const clone = tmpl.content.cloneNode(true);
    const row = clone.querySelector(".step-row");
    row.dataset.step = idx;
    setRowDone(row, ".step-checkbox", c.doneSteps.includes(idx));
    clone.querySelector(".step-num").textContent = idx + 1;
    clone.querySelector(".step-text").innerHTML = formatRichText(pick(st));
    if (st.timer) setupStepTimer(row, st.timer);
    fragment.appendChild(clone);
  });
  container.appendChild(fragment);
  markCurrentStep();
  paintTimers();
}

// One callout per entry. The list's data-tone ("tip", "alert", "idea") picks the
// colour in CSS; the icon is set here.
const CALLOUT_ICON = { tip: "bulb", alert: "alert", idea: "sparkle" };

function calloutFrom(entry, tone) {
  const clone = $("tmpl-callout-item").content.cloneNode(true);
  clone
    .querySelector(".callout-icon use")
    .setAttribute("href", `#i-${CALLOUT_ICON[tone]}`);
  clone.querySelector(".callout-text").innerHTML = formatRichText(pick(entry));
  return clone;
}

function renderTextList(containerId, list, tone) {
  const container = $(containerId);
  container.innerHTML = "";
  list.forEach((entry) => {
    const clone = calloutFrom(entry, tone);
    clone.querySelector(".idea-ings").remove();
    container.appendChild(clone);
  });
}

function renderIdeas(item) {
  const section = $("modalIdeasSection");
  const ideas = item.ideas || [];
  section.hidden = ideas.length === 0;
  const container = $("modalIdeasList");
  container.innerHTML = "";
  const ratio = cookFor(item.id).servings / item.baseServings;
  ideas.forEach((idea) => {
    const clone = calloutFrom(idea, "idea");
    const list = clone.querySelector(".idea-ings");
    if (!idea.ingredients || idea.ingredients.length === 0) {
      list.remove();
    } else {
      // Each extra ingredient is a small "+" chip with the scaled amount
      idea.ingredients.forEach((ing) => {
        const li = document.createElement("li");
        li.className = "chip chip-plain";
        const amount = document.createElement("span");
        amount.className = "idea-ing-amount";
        amount.textContent = formatAmount(ing, ratio);
        const note = ing.notes ? ` (${plainText(pick(ing.notes))})` : "";
        li.append(
          svgIcon("plus", "icon-sm"),
          amount,
          document.createTextNode(`${pick(ing.item)}${note}`),
        );
        list.appendChild(li);
      });
    }
    container.appendChild(clone);
  });
}

// The minus and plus of the servings stepper stop at 1 and 60
function updateStepper() {
  const item = recipeById(state.sheetId);
  if (!item) return;
  const servings = cookFor(item.id).servings;
  $("servingsLess").disabled = servings <= 1;
  $("servingsMore").disabled = servings >= 60;
}

function renderSheet({ resetFold = false } = {}) {
  const item = recipeById(state.sheetId);
  if (!item) return;
  const t = i18n[state.lang];
  const c = cookFor(item.id);

  $("modalTitle").innerHTML = formatRichText(pick(item.title));
  $("modalBarTitle").textContent = plainText(pick(item.title));
  $("modalSubtitle").textContent = pick(item.subtitle);

  originChip($("modalOriginTag"), item.origin);
  courseChip($("modalCourseTag"), item.course);
  difficultyChip($("modalDifficultyTag"), item.difficulty);

  // The four stat chips. The label words come from config.json (data-i18n), so a
  // missing key keeps the English word in the HTML and never blanks the chip.
  $("modalApplianceIcon").setAttribute(
    "href",
    `#i-${APPLIANCE_ICON[item.appliance] || "pot"}`,
  );
  $("modalApplianceVal").textContent = labelText(
    t.applianceLabels[item.appliance] || item.appliance,
  );
  $("modalThermalVal").textContent = pick(item.thermal.label);
  $("modalCookVal").textContent = formatDuration(item.timings.cookMin);
  $("modalTotalVal").textContent = formatDuration(item.timings.totalMin);

  const scienceEl = $("modalScience");
  scienceEl.innerHTML = String(pick(item.science))
    .split(/\n\s*\n/)
    .map((para) => `<p>${formatRichText(para.trim())}</p>`)
    .join("");
  if (resetFold) scienceEl.closest("details").open = false;

  $("modalServingsCount").textContent = c.servings;
  $("modalServingsUnit").textContent = yieldText(item, c.servings);
  renderIngredients();
  renderSteps(item);
  renderTextList("modalProTipsList", item.proTips, "tip");
  renderTextList("modalGotchasList", item.gotchas, "alert");
  renderIdeas(item);
  updateStepper();
  updateCookReset();
}

function updateSheetNav() {
  const prev = $("modalPrevBtn");
  const next = $("modalNextBtn");
  const list = getFilteredData();
  const idx = state.sheetId
    ? list.findIndex((r) => r.id === state.sheetId)
    : -1;
  prev.hidden = idx <= 0;
  next.hidden = idx < 0 || idx >= list.length - 1;
}

// Put a recipe in the sheet. push = true when the sheet was closed a moment ago.
function showSheet(id, { resetFold = true, push = false } = {}) {
  if (!recipeById(id)) return;
  const box = $("modalBox");
  if (!state.swipeBusy) {
    // A sheet never opens displaced or transparent
    if (box.getAnimations) box.getAnimations().forEach((a) => a.cancel());
    resetSheetDrag();
  }
  state.sheetId = id;
  renderSheet({ resetFold });
  const sheet = $("recipeModal");
  sheet.classList.add("modal-open");
  sheet.setAttribute("aria-hidden", "false");
  document.body.classList.add("sheet-open");
  document.body.style.overflow = "hidden";
  updateSheetNav();
  syncUrl(push);
  if (push) {
    // A fresh open: back to the top, sections rise in once
    $("modalBox").scrollTop = 0;
    $("modalTopbar").classList.remove("is-scrolled");
    enterSheetSections();
    $("modalBox").focus({ preventScroll: true });
  }
}

// The staggered entrance runs once per open. A language switch, a swipe or a
// re-render never plays it again.
let enterTimer = null;
function enterSheetSections() {
  const body = $("modalBody");
  body.classList.remove("is-entering");
  if (prefersReducedMotion()) return;
  void body.offsetWidth; // restart the animation if it is already running
  body.classList.add("is-entering");
  clearTimeout(enterTimer);
  enterTimer = setTimeout(() => body.classList.remove("is-entering"), 900);
}

// Drag state for the swipe between recipes. One helper clears every trace of it,
// so a cancelled or interrupted touch can never leave the sheet displaced.
let isSwiping = false;
let sheetEpoch = 0; // bumped on close, so a running swipe knows the sheet is gone

function resetSheetDrag() {
  const box = $("modalBox");
  isSwiping = false;
  box.classList.remove("tinder-swiping", "tinder-reset");
  box.style.transform = "";
  box.style.opacity = "";
}

// Snap back from a drag that did not lead to a step, then clear
function snapSheetBack() {
  const box = $("modalBox");
  isSwiping = false;
  if (prefersReducedMotion()) {
    resetSheetDrag();
    return;
  }
  box.classList.remove("tinder-swiping");
  box.classList.add("tinder-reset");
  setTimeout(resetSheetDrag, 240);
}

function openSheet(id) {
  lastTrigger = document.activeElement;
  const fresh = !state.sheetId;
  showSheet(id, { resetFold: true, push: fresh });
}

function hideSheet() {
  sheetEpoch++;
  const box = $("modalBox");
  if (box.getAnimations) box.getAnimations().forEach((a) => a.cancel());
  resetSheetDrag();
  state.swipeBusy = false;
  const sheet = $("recipeModal");
  sheet.classList.remove("modal-open");
  sheet.setAttribute("aria-hidden", "true");
  document.body.classList.remove("sheet-open");
  document.body.style.overflow = "";
  state.sheetId = null;
  syncUrl();
  if (lastTrigger && document.contains(lastTrigger)) {
    lastTrigger.focus({ preventScroll: true });
  }
  lastTrigger = null;
}

// Closing goes back one history entry when opening pushed one, so the back
// gesture and the close button do the same thing.
function closeSheet() {
  if (!state.sheetId) return;
  if (history.state && history.state.sheet) history.back();
  else hideSheet();
}

async function stepSheet(dir) {
  if (!state.sheetId || state.swipeBusy) {
    snapSheetBack();
    return;
  }
  const list = getFilteredData();
  const idx = list.findIndex((r) => r.id === state.sheetId);
  const item = list[idx + dir];
  if (!item) {
    snapSheetBack();
    return;
  }

  const box = $("modalBox");
  box.classList.remove("tinder-swiping", "tinder-reset");

  // One sequenced animation (Web Animations API), so no CSS class or
  // transition fights it: old card fades out a short way, content swaps
  // while invisible, new card fades in from the side the swipe heads to.
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || !box.animate) {
    resetSheetDrag();
    showSheet(item.id);
    box.scrollTop = 0;
    return;
  }

  const epoch = sheetEpoch;
  state.swipeBusy = true;
  try {
    const start = box.style.transform || "translateX(0)";
    const startOpacity = box.style.opacity || "1";
    const out = box.animate(
      [
        { transform: start, opacity: startOpacity },
        { transform: `translateX(${-dir * 48}px)`, opacity: 0 },
      ],
      { duration: 200, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" },
    );
    await out.finished.catch(() => {});
    if (epoch !== sheetEpoch) return; // closed while animating

    resetSheetDrag();
    showSheet(item.id);
    box.scrollTop = 0;

    const enter = box.animate(
      [
        { transform: `translateX(${dir * 48}px)`, opacity: 0 },
        { transform: "translateX(0)", opacity: 1 },
      ],
      { duration: 320, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
    );
    out.cancel();
    await enter.finished.catch(() => {});
  } finally {
    // A cancelled animation must never leave swiping dead or the box displaced.
    if (epoch === sheetEpoch) {
      box.getAnimations().forEach((a) => a.cancel());
      resetSheetDrag();
    }
    state.swipeBusy = false;
  }
}

// ===== copy text =====

// WhatsApp formatting: *bold*, _italic_, "• " bullets, "1." numbers. No markdown headings.
function toWhatsApp(raw) {
  if (!raw) return "";
  return String(raw)
    .replace(
      /\[alert\](.*?)\[\/alert\]/gi,
      (_, s) => `**${s.replace(/\*\*/g, "")}**`,
    )
    .replace(/\[\/?(?:accent|warm|info|success)\]/gi, "")
    .replace(/==(.*?)==/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*(.+?)\*\*/g, "\u0001$1\u0001")
    .replace(/\*(.+?)\*/g, "_$1_")
    .replace(/\u0001/g, "*");
}

function buildWhatsAppText() {
  const item = recipeById(state.sheetId);
  if (!item) return "";
  const t = i18n[state.lang];
  const plain = (s) => String(s).replace(/\*/g, "");
  const servings = cookFor(item.id).servings;
  const ratio = servings / item.baseServings;

  const meta = [];
  if (item.origin && item.origin.flag) {
    meta.push(`${item.origin.flag} ${pick(item.origin.country)}`.trim());
  }
  meta.push(`⏱ ${item.timings.totalMin} min`);
  meta.push(`🍽 ${servings} ${yieldText(item, servings)}`);

  const ingredientLine = (ing) => {
    const amount = formatAmount(ing, ratio);
    const note = ing.notes ? ` _(${plain(pick(ing.notes))})_` : "";
    return `${amount ? `${amount} ` : ""}${plain(pick(ing.item))}${note}`;
  };

  const blocks = [
    [`*${plain(pick(item.title))}*`, `_${pick(item.subtitle)}_`].join("\n"),
    meta.join("  ·  "),
    `🌡 ${pick(item.thermal.label)}`,
    [
      `🛒 *${t.modalIngredients}*`,
      ...item.ingredients.map((ing) => `• ${ingredientLine(ing)}`),
    ].join("\n"),
    [
      `🍳 *${t.modalSteps}*`,
      ...item.steps.map((s, i) => `${i + 1}. ${toWhatsApp(pick(s))}`),
    ].join("\n"),
  ];
  if (item.proTips && item.proTips.length) {
    blocks.push(
      [
        `💡 *${t.modalProTips}*`,
        ...item.proTips.map((s) => `• ${toWhatsApp(pick(s))}`),
      ].join("\n"),
    );
  }
  if (item.gotchas && item.gotchas.length) {
    blocks.push(
      [
        `⚠️ *${t.modalGotchas}*`,
        ...item.gotchas.map((s) => `• ${toWhatsApp(pick(s))}`),
      ].join("\n"),
    );
  }
  if (item.ideas && item.ideas.length) {
    const lines = [`✨ *${t.modalIdeas}*`];
    item.ideas.forEach((idea) => {
      lines.push(`• ${toWhatsApp(pick(idea))}`);
      (idea.ingredients || []).forEach((ing) =>
        lines.push(`   + ${ingredientLine(ing)}`),
      );
    });
    blocks.push(lines.join("\n"));
  }
  if (/^https?:$/.test(location.protocol)) blocks.push(location.href);
  return blocks.join("\n\n");
}

let copyTimer = null;

async function copyRecipe() {
  const text = buildWhatsAppText();
  if (!text) return;
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch (_) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      ok = document.execCommand("copy");
    } catch (_) {
      ok = false;
    }
    ta.remove();
  }
  if (!ok) return;

  const btn = $("modalCopyBtn");
  const t = i18n[state.lang];
  btn.classList.add("copied");
  btn.title = t.modalCopied;
  clearTimeout(copyTimer);
  copyTimer = setTimeout(() => {
    btn.classList.remove("copied");
    btn.title = i18n[state.lang].modalCopy;
  }, 1800);
}

// "1 serving", "2 servings": the unit is a plain {en, fr} word, so the singular comes
// from the yieldSingular map in site-config. No singular known: the text as written.
function yieldText(item, count) {
  const unit = String(pick(item.yieldUnit));
  if (Number(count) !== 1) return unit;
  const map = i18n[state.lang].yieldSingular || {};
  return map[unit] || map[unit.toLowerCase()] || unit;
}

// "Round {n} of {total}" with its numbers filled in
function fillText(template, vars) {
  return String(template).replace(/\{(\w+)\}/g, (m, k) =>
    k in vars ? vars[k] : m,
  );
}

// ===== timers (page side) =====
// The engine is in timers.js and knows nothing of the page. This section draws it:
// the step row, the tray, the card clock, the tab title. One 1-second interval
// runs only while a timer runs (or is finished and counting up) and the page is
// visible. A paint always computes from the stored deadline, never from a counter.
let timers = {};
let ticker = null;
let traySig = "";
let ringing = new Set(); // finished during this page's life, not yet acknowledged
let alarmInterval = null;
let audioCtx = null;
let soundMuted = false; // loaded in initTimers; sound only, vibration carries on
let ringCount = 0; // how many times the current alarm has repeated
const nudgeBanners = new Map(); // timer key -> when the banner clears itself
const NUDGE_BANNER_MS = 10000;
let wakeLock = null;
let wakeLockBusy = false;
let askedForAlerts = false;
const BASE_TITLE = document.title;

const stepTimerDef = (recipeId, step) => {
  const r = recipeById(recipeId);
  return (r && r.steps[step] && r.steps[step].timer) || null;
};

function timerLabelText(t) {
  const def = stepTimerDef(t.recipeId, t.step);
  return def ? pick(def.label) : "";
}

function timerRecipeTitle(t) {
  const r = recipeById(t.recipeId);
  return r ? plainText(pick(r.title)) : "";
}

// "Ends 19:42", in the reader's own clock
function clockTime(ms) {
  return new Date(ms).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function setTimers(next) {
  timers = next;
  timersSave(timers);
  timersChanged();
}

// Everything that follows a change in the set of timers
function timersChanged() {
  ensureTicker();
  ensureWakeLock();
  updateAlarm();
  renderTray();
  paintTimers();
}

function ensureTicker() {
  const need =
    document.visibilityState === "visible" &&
    Object.values(timers).some(
      (t) => t.status === "running" || t.status === "done",
    );
  if (need && !ticker) ticker = setInterval(tick, 1000);
  if (!need && ticker) {
    clearInterval(ticker);
    ticker = null;
  }
}

function tick() {
  const now = Date.now();
  const before = timers;
  timers = timerSettle(timers, now);
  const fresh = timersNewlyDone(before, timers);
  // A nudge due while the page slept is reported once, for the latest missed
  const nudges = timersDueNudges(timers, now);
  timers = nudges.timers;
  nudgeBanners.forEach((until, key) => {
    if (until <= now) nudgeBanners.delete(key);
  });
  if (fresh.length || nudges.due.length) {
    timersSave(timers);
    fresh.forEach(onTimerDone);
    nudges.due.forEach(onTimerNudge);
    timersChanged();
    return;
  }
  paintTimers();
}

// ---- painting ----

// Write a custom property only when its value changed
function setVar(el, name, value) {
  if (el && el.style.getPropertyValue(name) !== value)
    el.style.setProperty(name, value);
}

// "Round 2 of 4" for a timer with rounds, else ""
function roundText(stored, key = "timerRound") {
  if (!stored || !(stored.rounds > 1)) return "";
  return fillText(i18n[state.lang][key], {
    n: stored.round || 1,
    total: stored.rounds,
  });
}

// "Next: Stir 1:12" while a nudge is left in this round, else ""
function nextNudgeText(def, stored, now) {
  const label = def && def.every ? pick(def.every.label) : "";
  const next = label ? timerNextNudge(stored, now) : null;
  return next
    ? `${i18n[state.lang].timerNext} ${label} ${formatClock(next.inMs)}`
    : "";
}

// The OK button of a finished timer means "Next round" while rounds are left
function paintOkButton(btn, stored) {
  const t = i18n[state.lang];
  const more = timerHasNextRound(stored);
  setAttr(btn, "data-action", more ? "timer-next-round" : "timer-ack");
  setText(btn, more ? t.timerNextRound : t.timerAck);
}

function paintTicks(row, stored) {
  const ticks = row.querySelector(".timer-ticks");
  const n = timerNudgeCount(stored);
  ticks.hidden = n === 0;
  if (n === 0) return;
  setVar(ticks, "--tw", `${((n * stored.everyMs) / stored.durationMs) * 100}%`);
  setVar(ticks, "--tp", `${100 / n}%`);
}

function setRowTimer(row, def, stored, now, key) {
  const t = i18n[state.lang];
  const v = stored ? timerView(stored, now) : null;
  row.dataset.timer = v ? v.status : "idle";
  const banner = row.querySelector(".timer-nudge");
  const showBanner = Boolean(v) && nudgeBanners.has(key) && v.status !== "done";
  banner.hidden = !showBanner;
  if (showBanner) setText(banner, def.every ? pick(def.every.label) : "");
  if (!v) return;
  setAttr(row, "data-more", String(timerHasNextRound(stored)));
  paintTicks(row, stored);
  const more = timerHasNextRound(stored);
  setText(
    row.querySelector(".timer-round"),
    v.status === "done" && more
      ? roundText(stored, "timerRoundDone")
      : roundText(stored),
  );
  setText(
    row.querySelector(".timer-next"),
    v.status === "running" ? nextNudgeText(def, stored, now) : "",
  );
  paintOkButton(row.querySelector(".tb-ok"), stored);
  row.style.setProperty("--p", v.progress.toFixed(4));
  const digits = row.querySelector(".timer-digits");
  const sub = row.querySelector(".timer-sub");
  const label = row.querySelector(".timer-label");
  if (v.status === "done") {
    setText(digits, `+${formatClock(v.overMs)}`);
    setText(sub, t.timerOver);
    setText(label, `${pick(def.label)}: ${t.timerDone}`);
  } else {
    setText(digits, formatClock(v.remainingMs));
    setText(
      sub,
      v.status === "running" ? `${t.timerEnds} ${clockTime(v.endsAt)}` : "",
    );
    setText(label, pick(def.label));
  }
  // Pause and resume are one button with two icons; CSS shows the right one
  setAttr(
    row.querySelector(".tb-toggle"),
    "aria-label",
    v.status === "paused" ? t.timerResume : t.timerPause,
  );
  row.querySelector(".tb-minus").disabled = !timerCanSubtract(stored, now);
}

// Write only what changed, so a tick touches as little of the page as possible
function setText(el, text) {
  if (el && el.textContent !== text) el.textContent = text;
}

function setAttr(el, name, value) {
  if (el && el.getAttribute(name) !== value) el.setAttribute(name, value);
}

function paintSheetTimers(now) {
  const item = recipeById(state.sheetId);
  if (!item) return;
  $("modalSteps")
    .querySelectorAll(".step-row")
    .forEach((row) => {
      const step = Number(row.dataset.step);
      const def = item.steps[step].timer;
      if (def) {
        const key = timerKey(item.id, step);
        setRowTimer(row, def, timers[key], now, key);
      }
    });
}

function trayTime(v) {
  return v.status === "done"
    ? `+${formatClock(v.overMs)}`
    : formatClock(v.remainingMs);
}

// ---- the dock ----
// Collapsed it is one slim pill with the soonest timer (done ones first), a "+N"
// when there are more. Expanded it lists every timer. The pill and the list are
// painted from the same stored deadlines as the step rows.

function setDockOpen(open) {
  const dock = $("timerTray");
  dock.dataset.open = String(open);
  $("dockPill").setAttribute("aria-expanded", String(open));
}

const dockIsOpen = () => $("timerTray").dataset.open === "true";

function dockItem(key, t) {
  const tr = i18n[state.lang];
  const item = document.createElement("div");
  item.className = "dock-item";
  item.dataset.key = key;

  const open = document.createElement("button");
  open.type = "button";
  open.className = "dock-open";
  open.dataset.action = "timer-open";
  open.dataset.key = key;
  const recipe = document.createElement("span");
  recipe.className = "dock-recipe";
  recipe.textContent = timerRecipeTitle(t);
  const label = document.createElement("span");
  label.className = "dock-label";
  label.textContent = timerLabelText(t);
  const sub = document.createElement("span");
  sub.className = "dock-sub";
  open.append(recipe, label, sub);

  const time = document.createElement("span");
  time.className = "dock-time";

  const actions = document.createElement("div");
  actions.className = "dock-actions";
  const button = (cls, action, aria, ...content) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `timer-btn ${cls}`;
    b.dataset.action = action;
    b.setAttribute("aria-label", aria);
    b.append(...content);
    return b;
  };
  const plusLabel = document.createElement("span");
  plusLabel.setAttribute("aria-hidden", "true");
  plusLabel.textContent = "+1";
  actions.append(
    button(
      "tb-toggle",
      "timer-toggle",
      tr.timerPause,
      svgIcon("pause", "ic-pause"),
      svgIcon("play", "ic-resume"),
    ),
    button("tb-plus", "timer-adjust", `+1 ${tr.timerMin}`, plusLabel),
    button("tb-cancel", "timer-cancel", tr.timerCancel, svgIcon("x")),
    button("tb-ok", "timer-ack", tr.timerAck),
  );
  actions.querySelector(".tb-plus").dataset.arg = "1";
  actions.querySelector(".tb-ok").textContent = tr.timerAck;

  const bar = document.createElement("div");
  bar.className = "dock-bar";
  item.append(open, time, actions, bar);
  return item;
}

function paintTray(list) {
  const tr = i18n[state.lang];
  const dock = $("timerTray");
  if (!list.length) return;

  // The pill shows the soonest timer
  const first = list[0];
  dock.dataset.state = first.v.status;
  dock.style.setProperty("--p", first.v.progress.toFixed(4));
  setText(
    $("dockPill").querySelector(".dock-pill-label"),
    timerLabelText(first.t),
  );
  // The line under the label is the next nudge when there is one, else the recipe
  const pillNext =
    first.v.status === "running"
      ? nextNudgeText(
          stepTimerDef(first.t.recipeId, first.t.step),
          first.t,
          Date.now(),
        )
      : "";
  setText(
    $("dockPill").querySelector(".dock-pill-recipe"),
    pillNext || timerRecipeTitle(first.t),
  );
  setText($("dockPill").querySelector(".dock-pill-time"), trayTime(first.v));
  const more = $("dockPill").querySelector(".dock-more");
  more.hidden = list.length < 2;
  setText(more, `+${list.length - 1}`);
  setAttr(
    $("dockPill"),
    "aria-label",
    `${tr.timersTitle}: ${timerLabelText(first.t)} ${trayTime(first.v)}${list.length > 1 ? `, +${list.length - 1}` : ""}`,
  );

  // The list
  list.forEach(({ key, t, v }) => {
    const item = $("trayChips").querySelector(
      `[data-key="${CSS.escape(key)}"]`,
    );
    if (!item) return;
    item.dataset.state = v.status;
    setAttr(item, "data-more", String(timerHasNextRound(t)));
    const more = timerHasNextRound(t);
    const bits = [
      v.status === "done" && more
        ? roundText(t, "timerRoundDone")
        : roundText(t),
      v.status === "running"
        ? nextNudgeText(stepTimerDef(t.recipeId, t.step), t, Date.now())
        : "",
    ].filter(Boolean);
    setText(item.querySelector(".dock-sub"), bits.join(" · "));
    paintOkButton(item.querySelector(".tb-ok"), t);
    item.style.setProperty("--p", v.progress.toFixed(4));
    setText(item.querySelector(".dock-time"), trayTime(v));
    setAttr(
      item.querySelector(".tb-toggle"),
      "aria-label",
      v.status === "paused" ? tr.timerResume : tr.timerPause,
    );
  });
}

function renderTray() {
  const dock = $("timerTray");
  if (!dock) return;
  const now = Date.now();
  const list = timersSorted(timers, now);
  dock.hidden = list.length === 0;
  document.body.classList.toggle("has-tray", list.length > 0);
  if (list.length === 0) setDockOpen(false);

  const sig = `${state.lang}|${list.map((x) => x.key).join("|")}`;
  if (sig !== traySig) {
    traySig = sig;
    const items = $("trayChips");
    items.innerHTML = "";
    list.forEach(({ key, t }) => items.appendChild(dockItem(key, t)));
  }
  paintTray(list);

  // The bell: pressed once alerts are allowed. The screen icon: awake while a timer runs.
  const tr = i18n[state.lang];
  const alerts = $("trayAlerts");
  const canAlert = typeof Notification !== "undefined";
  alerts.hidden = !canAlert;
  if (canAlert) {
    alerts.setAttribute(
      "aria-pressed",
      String(Notification.permission === "granted"),
    );
    alerts.disabled = Notification.permission === "denied";
  }
  const sound = $("traySound");
  const soundLabel = soundMuted ? tr.soundOff : tr.soundOn;
  sound.setAttribute("aria-pressed", String(!soundMuted));
  sound.title = soundLabel || "";
  sound.setAttribute("aria-label", soundLabel || "");
  const awake = $("trayAwake");
  awake.hidden = !wakeLock;
  awake.title = tr.wakeLockOn || "";
  awake.setAttribute("aria-label", tr.wakeLockOn || "");
}

// The small clock on a card whose recipe has a live timer
function paintCardClocks(now) {
  document.querySelectorAll(".card-root").forEach((card) => {
    const best = timersSorted(timers, now).find(
      (x) => x.t.recipeId === card.dataset.id,
    );
    const badge = card.querySelector(".card-timer");
    badge.hidden = !best;
    if (best)
      badge.querySelector(".card-timer-time").textContent = trayTime(best.v);
  });
}

function paintTitle(now) {
  const first = timersSorted(timers, now)[0];
  if (!first) {
    document.title = BASE_TITLE;
    return;
  }
  const label = timerLabelText(first.t);
  document.title =
    first.v.status === "done"
      ? `${i18n[state.lang].timerDone} · ${label} · ${BASE_TITLE}`
      : `${formatClock(first.v.remainingMs)} · ${label} · ${BASE_TITLE}`;
}

function paintTimers() {
  const now = Date.now();
  paintSheetTimers(now);
  paintTray(timersSorted(timers, now));
  paintCardClocks(now);
  paintTitle(now);
}

// Fill a step row's timer pill and button words. Called when the sheet is drawn.
function setupStepTimer(row, def) {
  const t = i18n[state.lang];
  const label = pick(def.label);
  const time = formatClock(def.minutes * 60 * 1000);
  row.querySelector(".step-timer").hidden = false;
  row.querySelector(".timer-pill-time").textContent = time;
  row.querySelector(".timer-pill-label").textContent = label;
  row
    .querySelector(".timer-pill")
    .setAttribute("aria-label", `${t.timerStart}: ${label}, ${time}`);
  row.querySelector(".timer-label").textContent = label;
  // The buttons are icons or short numerals, so their words live in aria-label
  row.querySelector(".tb-minus").setAttribute("aria-label", `−1 ${t.timerMin}`);
  row.querySelector(".tb-plus").setAttribute("aria-label", `+1 ${t.timerMin}`);
  row.querySelector(".tb-toggle").setAttribute("aria-label", t.timerPause);
  row.querySelector(".tb-cancel").setAttribute("aria-label", t.timerCancel);
  row.querySelector(".tb-ok").textContent = t.timerAck;
}

// ---- what happens at the end ----
// Sound, vibration and the screen staying on work from a single file. A system
// notification where the browser allows `new Notification` (desktop). Android
// Chrome throws on it, which is caught. Nothing here can fire while the browser
// has frozen the page: the screen is kept on while a timer runs for that reason.

function unlockAudio() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!audioCtx && Ctx) audioCtx = new Ctx();
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  } catch (_) {
    audioCtx = null;
  }
}

// Sounds come from sound.js, which is handed the AudioContext. Muted means no sound;
// vibration and the visuals carry on.
function playSound(kind, repeat = 0) {
  if (soundMuted || !audioCtx) return;
  try {
    if (kind === "nudge") soundNudge(audioCtx);
    else if (kind === "done") soundDone(audioCtx, repeat);
    else soundTick(audioCtx);
  } catch (_) {
    /* no sound: the screen still shows it */
  }
}

function vibrate(pattern) {
  try {
    if (navigator.vibrate) navigator.vibrate(pattern);
  } catch (_) {
    /* vibration is a bonus */
  }
}

function ring(repeat = 0) {
  playSound("done", repeat);
  vibrate(SOUND_VIBRATION.done);
}

function toggleSound() {
  soundMuted = !soundMuted;
  rfSoundMutedSave(soundMuted);
  unlockAudio();
  renderTray();
}

// Never throws: Android Chrome throws on `new Notification`, a file page has no worker
function notify(key, title, body, tag) {
  const stored = timers[key];
  if (!stored || typeof Notification === "undefined") return;
  if (Notification.permission !== "granted") return;
  try {
    const n = new Notification(title, { body, tag, lang: state.lang });
    n.onclick = () => {
      window.focus();
      openTimer(key);
      n.close();
    };
  } catch (_) {
    /* only a service worker could notify there */
  }
}

function notifyDone(key) {
  const stored = timers[key];
  if (!stored) return;
  const round = roundText(stored, "timerRoundDone");
  notify(
    key,
    timerLabelText(stored),
    `${timerRecipeTitle(stored)} · ${round || i18n[state.lang].timerDone}`,
    key,
  );
}

function onTimerNudge(key) {
  const stored = timers[key];
  if (!stored) return;
  const def = stepTimerDef(stored.recipeId, stored.step);
  const label = def && def.every ? pick(def.every.label) : "";
  nudgeBanners.set(key, Date.now() + NUDGE_BANNER_MS);
  $("timerLive").textContent = `${timerLabelText(stored)}: ${label}`;
  notify(
    key,
    label || timerLabelText(stored),
    timerRecipeTitle(stored),
    `${key}:nudge`,
  );
  playSound("nudge");
  vibrate(SOUND_VIBRATION.nudge);
}

function onTimerDone(key) {
  ringing.add(key);
  nudgeBanners.delete(key);
  const stored = timers[key];
  $("timerLive").textContent = stored
    ? `${timerLabelText(stored)}: ${roundText(stored, "timerRoundDone") || i18n[state.lang].timerDone}`
    : "";
  notifyDone(key);
  ring(0);
}

// The alarm repeats every 8 seconds, a little louder, until every finished timer is
// acknowledged (or moved on to its next round)
function updateAlarm() {
  ringing = new Set(
    Array.from(ringing).filter(
      (key) => timers[key] && timers[key].status === "done",
    ),
  );
  if (ringing.size > 0 && !alarmInterval) {
    ringCount = 0;
    alarmInterval = setInterval(() => {
      ringCount += 1;
      ring(ringCount);
    }, SOUND_DONE_REPEAT_MS);
  }
  if (ringing.size === 0 && alarmInterval) {
    clearInterval(alarmInterval);
    alarmInterval = null;
  }
}

// The permission is asked at the first Start, which is a tap, never at load.
function requestAlertPermission() {
  if (askedForAlerts) return;
  askedForAlerts = true;
  if (
    typeof Notification === "undefined" ||
    Notification.permission !== "default"
  )
    return;
  try {
    const result = Notification.requestPermission();
    if (result && result.then) result.then(() => renderTray());
  } catch (_) {
    /* an old browser: nothing to ask */
  }
}

// Keep the screen on while a timer runs or waits to be acknowledged. The browser
// releases the lock whenever the page is hidden, so it is taken again on return.
async function ensureWakeLock() {
  if (wakeLockBusy || !navigator.wakeLock) return;
  const want =
    document.visibilityState === "visible" &&
    Object.values(timers).some(
      (t) => t.status === "running" || t.status === "done",
    );
  wakeLockBusy = true;
  try {
    if (want && !wakeLock) {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => {
        wakeLock = null;
        renderTray();
      });
      renderTray();
    } else if (!want && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
      renderTray();
    }
  } catch (_) {
    wakeLock = null; // refused (low battery, not allowed here): the timer still works
  } finally {
    wakeLockBusy = false;
  }
}

// ---- actions ----

function timerContext(el) {
  const row = el.closest(".step-row");
  const step = Number(row.dataset.step);
  return {
    row,
    step,
    key: timerKey(state.sheetId, step),
    def: stepTimerDef(state.sheetId, step),
  };
}

function startTimer(el) {
  const { step, def } = timerContext(el);
  if (!def) return;
  unlockAudio();
  requestAlertPermission();
  playSound("tick");
  setTimers(
    timerStart(timers, state.sheetId, step, def.minutes, Date.now(), {
      everyMinutes: def.every ? def.every.minutes : 0,
      rounds: def.rounds || 0,
    }),
  );
}

// A button in the dock sits inside an item that names its timer (data-key); a button
// in a step row finds its timer from the row.
function keyOf(el) {
  const host = el.closest("[data-key]");
  return host ? host.dataset.key : timerContext(el).key;
}

function adjustTimer(el) {
  unlockAudio();
  playSound("tick");
  setTimers(timerAdjust(timers, keyOf(el), Number(el.dataset.arg), Date.now()));
}

function toggleTimer(el) {
  const key = keyOf(el);
  const stored = timers[key];
  if (!stored) return;
  const now = Date.now();
  setTimers(
    stored.status === "paused"
      ? timerResume(timers, key, now)
      : timerPause(timers, key, now),
  );
}

function cancelTimer(el) {
  nudgeBanners.delete(keyOf(el));
  setTimers(timerCancel(timers, keyOf(el)));
}

// "Next round": the cook starts it, it never starts by itself
function nextRound(el) {
  unlockAudio();
  playSound("tick");
  setTimers(timerNextRound(timers, keyOf(el), Date.now()));
}

function dismissNudge(el) {
  nudgeBanners.delete(keyOf(el));
  paintTimers();
}

// Tick a step of any recipe, open in the sheet or not
function markStepDone(recipeId, step) {
  const c = cookFor(recipeId);
  if (c.doneSteps.includes(step)) return;
  c.doneSteps.push(step);
  c.at = Date.now();
  saveCook();
  if (state.sheetId === recipeId) {
    const row = $("modalSteps").querySelector(`[data-step="${step}"]`);
    if (row) setRowDone(row, ".step-checkbox", true);
    markCurrentStep();
    updateCookReset();
  }
}

// OK on a finished timer: tick the step and clear the timer
function acknowledgeTimer(el) {
  const key = keyOf(el);
  const stored = timers[key];
  if (stored) markStepDone(stored.recipeId, stored.step);
  nudgeBanners.delete(key);
  setTimers(timerCancel(timers, key));
}

// Open the recipe a timer belongs to and bring its step into view
function openTimer(key) {
  const stored = timers[key];
  if (!stored || !recipeById(stored.recipeId)) return;
  setDockOpen(false);
  if (state.sheetId !== stored.recipeId) {
    lastTrigger = document.activeElement;
    showSheet(stored.recipeId, { resetFold: true, push: !state.sheetId });
  }
  const row = $("modalSteps").querySelector(`[data-step="${stored.step}"]`);
  if (row) {
    row.scrollIntoView({
      block: "center",
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  }
}

function initTimers() {
  const now = Date.now();
  soundMuted = rfSoundMutedLoad();
  const known = (id, step) => stepTimerDef(id, step) !== null;
  timers = timersPrune(timerSettle(timersLoad(), now), now, known);
  timersSave(timers);

  // Another tab changed a timer
  window.addEventListener("storage", (e) => {
    if (e.key !== RF_TIMERS_KEY) return;
    timers = timersLoad();
    timersChanged();
  });
  // A hidden page may have been throttled: catch up the moment it is seen again
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") tick();
    ensureTicker();
    ensureWakeLock();
  });
  // A restored timer has had no tap yet to unlock sound: the first touch does it
  if (Object.keys(timers).length > 0) {
    document.addEventListener("pointerdown", unlockAudio, { once: true });
  }
  timersChanged();
}

// ===== validation =====

// The longest wait a step names, in minutes ("8 to 10 minutes" gives 8, "2 hours" gives 120).
function longestWaitMinutes(text) {
  let longest = 0;
  const re =
    /(\d+(?:[.,]\d+)?)(?:\s*(?:to|-|–|à)\s*\d+(?:[.,]\d+)?)?\s*(hours?|heures?|minutes?|min)\b/gi;
  let m;
  while ((m = re.exec(String(text))) !== null) {
    const value = parseFloat(m[1].replace(",", "."));
    longest = Math.max(longest, /^h/i.test(m[2]) ? value * 60 : value);
  }
  return longest;
}

// Checks the recipe data the way the project's tests do, so a hand edit can be verified
// with no tooling. In the browser console: validateRecipes()
// It only reports: the page never blocks on a broken recipe.
function validateRecipes(list = recipes) {
  const problems = [];
  const add = (id, msg, level = "error") => problems.push({ id, level, msg });
  const seen = new Set();
  const required = [
    "id",
    "title",
    "subtitle",
    "collection",
    "course",
    "appliance",
    "difficulty",
    "baseServings",
    "yieldUnit",
    "timings",
    "thermal",
    "tags",
    "ingredients",
    "steps",
    "science",
    "proTips",
    "gotchas",
  ];
  const isBi = (v) => v && typeof v === "object" && "en" in v && "fr" in v;
  const marks = (s) => {
    const text = String(s);
    const withoutBold = text.replace(/\*\*(.+?)\*\*/g, "");
    return {
      bold: (text.match(/\*\*(.+?)\*\*/g) || []).length,
      italic: (withoutBold.match(/\*[^*\s][^*]*\*/g) || []).length,
      alert: (text.match(/\[alert\]/g) || []).length,
    };
  };
  const numbers = (s) =>
    (String(s).match(/\d+(?:[.,]\d+)?/g) || [])
      .map((n) => n.replace(",", "."))
      .sort()
      .join(" ");
  const collect = (node, path, out) => {
    if (isBi(node)) out.push([path, node]);
    else if (Array.isArray(node)) {
      node.forEach((n, i) => collect(n, `${path}[${i}]`, out));
    } else if (node && typeof node === "object") {
      Object.entries(node).forEach(([k, v]) =>
        collect(v, path ? `${path}.${k}` : k, out),
      );
    }
  };
  const labels = i18n.en || {};

  list.forEach((r, index) => {
    const id = r && r.id ? r.id : `#${index}`;
    if (!r || typeof r !== "object") return add(id, "not an object");

    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(r.id))) {
      add(id, "id must be lowercase words joined by hyphens");
    }
    if (seen.has(r.id)) add(id, "duplicate id");
    seen.add(r.id);

    const missing = required.filter((k) => !(k in r));
    if (missing.length) return add(id, `missing fields: ${missing.join(", ")}`);

    if (![1, 2, 3].includes(r.difficulty))
      add(id, "difficulty must be 1, 2 or 3");
    if (!(r.baseServings > 0)) add(id, "baseServings must be greater than 0");

    const t = r.timings;
    const sum = t.prepMin + t.cookMin + t.restMin;
    if (t.totalMin !== sum) {
      add(id, `totalMin is ${t.totalMin}, but prep + cook + rest is ${sum}`);
    }

    const pairs = [];
    collect(r, "", pairs);
    // collect() stops at an {en, fr} pair, so a step's timer label and an idea's
    // ingredients are gathered here.
    r.steps.forEach((st, i) => {
      if (st && st.timer && isBi(st.timer.label)) {
        pairs.push([`steps[${i}].timer.label`, st.timer.label]);
      }
      if (st && st.timer && st.timer.every && isBi(st.timer.every.label)) {
        pairs.push([`steps[${i}].timer.every.label`, st.timer.every.label]);
      }
    });
    (r.ideas || []).forEach((idea, i) =>
      collect(idea.ingredients || [], `ideas[${i}].ingredients`, pairs),
    );
    pairs.forEach(([path, bi]) => {
      const bad = ["en", "fr"].filter(
        (l) => typeof bi[l] !== "string" || !bi[l].trim(),
      );
      if (bad.length)
        return add(id, `${path}: empty or missing ${bad.join(" and ")}`);
      const en = marks(bi.en);
      const fr = marks(bi.fr);
      ["bold", "italic", "alert"].forEach((m) => {
        if (en[m] !== fr[m]) {
          add(id, `${path}: ${m} marks differ (en ${en[m]}, fr ${fr[m]})`);
        }
      });
      if (numbers(bi.en) !== numbers(bi.fr)) {
        add(id, `${path}: numbers differ between en and fr`, "warn");
      }
    });

    const needBold = (items, name) =>
      items.forEach((it, i) => {
        ["en", "fr"].forEach((l) => {
          if (!String(it[l] || "").includes("**")) {
            add(id, `${name}[${i}].${l} needs a **bold** phrase`);
          }
        });
      });
    needBold(r.steps, "steps");
    needBold(r.proTips, "proTips");
    needBold([r.science], "science");
    if (r.proTips.length === 0) add(id, "needs at least one proTip");
    if (r.gotchas.length === 0) add(id, "needs at least one gotcha");
    r.gotchas.forEach((g, i) => {
      ["en", "fr"].forEach((l) => {
        const s = String(g[l] || "");
        if (marks(s).alert !== 1 || !s.includes("[/alert]")) {
          add(id, `gotchas[${i}].${l} needs exactly one [alert]...[/alert]`);
        }
      });
    });

    const checkIngredients = (list, name) =>
      list.forEach((ing, i) => {
        if (ing.amount !== null && typeof ing.amount !== "number") {
          add(id, `${name}[${i}].amount must be a number or null`);
        }
        if (ing.amount !== null && !ing.unit) {
          add(id, `${name}[${i}] has an amount but no unit`, "warn");
        }
        if (ing.unit && !(labels.unitLabels || {})[ing.unit]) {
          add(id, `${name}[${i}] unit "${ing.unit}" has no label`, "warn");
        }
      });
    checkIngredients(r.ingredients, "ingredients");

    // Timers: the minutes must also be written in the step, in both languages.
    const near = (a, b) => Math.abs(a - b) < 1e-9;
    let timerTotal = 0;
    const wordsEn =
      "two three four five six seven eight nine ten eleven twelve".split(" ");
    const wordsFr =
      "deux trois quatre cinq six sept huit neuf dix onze douze".split(" ");
    const hasMinutes = (text, minutes) =>
      (String(text).match(/\d+(?:[.,]\d+)?/g) || [])
        .map((n) => parseFloat(n.replace(",", ".")))
        .some(
          (n) =>
            near(n, minutes) || near(n, minutes * 60) || near(n, minutes / 60),
        );
    const hasCount = (text, count, words) =>
      new RegExp(`(^|[^\\d.,])${count}([^\\d]|$)`).test(String(text)) ||
      new RegExp(`\\b${words[count - 2]}\\b`, "i").test(String(text));
    r.steps.forEach((st, i) => {
      const tm = st.timer;
      if (!tm) {
        const wait = longestWaitMinutes(st.en);
        if (wait > 0) {
          add(id, `steps[${i}] states ${wait} min and has no timer`, "warn");
        }
        return;
      }
      if (
        typeof tm.minutes !== "number" ||
        !(tm.minutes > 0) ||
        tm.minutes > 1440
      ) {
        add(id, `steps[${i}].timer.minutes must be above 0 and at most 1440`);
      } else {
        timerTotal +=
          tm.minutes * (Number.isInteger(tm.rounds) ? tm.rounds : 1);
        ["en", "fr"].forEach((l) => {
          const found = (String(st[l]).match(/\d+(?:[.,]\d+)?/g) || []).map(
            (n) => parseFloat(n.replace(",", ".")),
          );
          const hit = found.some(
            (n) =>
              near(n, tm.minutes) ||
              near(n, tm.minutes * 60) ||
              near(n, tm.minutes / 60),
          );
          if (!hit) {
            add(
              id,
              `steps[${i}].${l}: timer is ${tm.minutes} min, the text says ${found.join(", ")}`,
            );
          }
        });
      }
      if (tm.every) {
        const ev = tm.every;
        if (typeof ev.minutes !== "number" || !(ev.minutes > 0)) {
          add(id, `steps[${i}].timer.every.minutes must be above 0`);
        } else {
          if (ev.minutes >= tm.minutes) {
            add(
              id,
              `steps[${i}].timer.every.minutes must be less than minutes`,
            );
          }
          ["en", "fr"].forEach((l) => {
            if (!hasMinutes(st[l], ev.minutes)) {
              add(
                id,
                `steps[${i}].${l}: timer.every is ${ev.minutes} min, not written in the text`,
              );
            }
          });
        }
        if (!isBi(ev.label)) {
          add(id, `steps[${i}].timer.every.label needs en and fr`);
        } else {
          ["en", "fr"].forEach((l) => {
            if (/\*|\[\/?[a-z]+\]|==|`/.test(ev.label[l])) {
              add(id, `steps[${i}].timer.every.label.${l} must be plain text`);
            }
            if (ev.label[l].length > 32) {
              add(
                id,
                `steps[${i}].timer.every.label.${l} is over 32 characters`,
              );
            }
          });
        }
      }
      if (tm.rounds !== undefined && tm.rounds !== null) {
        if (!Number.isInteger(tm.rounds) || tm.rounds < 2 || tm.rounds > 12) {
          add(
            id,
            `steps[${i}].timer.rounds must be a whole number from 2 to 12`,
          );
        } else {
          [
            ["en", wordsEn],
            ["fr", wordsFr],
          ].forEach(([l, words]) => {
            if (!hasCount(st[l], tm.rounds, words)) {
              add(
                id,
                `steps[${i}].${l}: timer.rounds is ${tm.rounds}, not written in the text`,
              );
            }
          });
        }
      }
      if (!isBi(tm.label)) {
        add(id, `steps[${i}].timer.label needs en and fr`);
      } else {
        ["en", "fr"].forEach((l) => {
          if (/\*|\[\/?[a-z]+\]|==|`/.test(tm.label[l])) {
            add(id, `steps[${i}].timer.label.${l} must be plain text`);
          }
        });
      }
    });
    if (timerTotal > t.totalMin) {
      add(id, `timers add up to ${timerTotal} min, totalMin is ${t.totalMin}`);
    }

    // Ideas: aim for two, at most three, each with a bold name and ingredients like the main list.
    const ideas = r.ideas || [];
    if (ideas.length > 3) add(id, "at most three ideas");
    if (ideas.length === 0) add(id, "has no ideas (aim for two)", "warn");
    if (ideas.length === 1) add(id, "has only one idea (aim for two)", "warn");
    needBold(ideas, "ideas");
    ideas.forEach((idea, i) =>
      checkIngredients(idea.ingredients || [], `ideas[${i}].ingredients`),
    );

    [
      ["course", "courseLabels"],
      ["appliance", "applianceLabels"],
      ["collection", "collectionLabels"],
    ].forEach(([field, table]) => {
      if (!(labels[table] || {})[r[field]]) {
        add(
          id,
          `${field} "${r[field]}" has no label in site-config (${table})`,
          "warn",
        );
      }
    });
  });

  const errors = problems.filter((p) => p.level === "error").length;
  const warns = problems.length - errors;
  if (problems.length === 0) {
    console.info(`validateRecipes: all ${list.length} recipes OK`);
  } else {
    console.warn(
      `validateRecipes: ${errors} error(s), ${warns} warning(s) in ${list.length} recipes`,
    );
    console.table(problems);
  }
  return problems;
}

// ===== start-up =====

// One click listener for every data-action in the page.
const actions = {
  "toggle-lang": () => toggleLanguage(),
  "toggle-theme": () => toggleTheme(),
  "set-view": (el) => setViewMode(el.dataset.arg),
  "reset-filters": () => resetFilters(),
  sort: (el) => sortTable(el.dataset.arg),
  open: (el) => openSheet(el.dataset.id),
  "close-sheet": () => closeSheet(),
  "step-sheet": (el) => stepSheet(Number(el.dataset.arg)),
  copy: () => copyRecipe(),
  servings: (el) => adjustServings(Number(el.dataset.arg)),
  "reset-cook": () => resetCook(),
  "timer-start": (el) => startTimer(el),
  "timer-adjust": (el) => adjustTimer(el),
  "timer-toggle": (el) => toggleTimer(el),
  "timer-cancel": (el) => cancelTimer(el),
  "timer-ack": (el) => acknowledgeTimer(el),
  "timer-next-round": (el) => nextRound(el),
  "timer-nudge-dismiss": (el) => dismissNudge(el),
  "sound-toggle": () => toggleSound(),
  "timer-open": (el) => openTimer(el.dataset.key),
  "dock-toggle": () => setDockOpen(!dockIsOpen()),
  "timer-alerts": () => {
    askedForAlerts = false;
    requestAlertPermission();
  },
};

window.addEventListener("DOMContentLoaded", () => {
  validateRecipes();
  loadCook();

  document.addEventListener("click", (e) => {
    // A tap outside the dock folds its list
    if (dockIsOpen() && !e.target.closest("#timerTray")) setDockOpen(false);
    const el = e.target.closest("[data-action]");
    if (el && actions[el.dataset.action]) {
      actions[el.dataset.action](el, e);
      return;
    }
    // A click on the dim backdrop, outside the sheet, closes it
    if (e.target === $("recipeModal")) closeSheet();
  });

  // Search input
  $("searchInput").addEventListener("input", (e) => {
    state.query = e.target.value;
    render();
  });

  // Dropdown filters
  [
    ["courseFilter", "course"],
    ["countryFilter", "country"],
    ["applianceFilter", "appliance"],
    ["difficultyFilter", "difficulty"],
    ["timeFilter", "timeMax"],
  ].forEach(([id, key]) => {
    const el = $(id);
    if (!el) return;
    el.addEventListener("change", (e) => {
      state[key] = e.target.value;
      renderAnimated();
    });
  });

  // Ingredient rows: a tap anywhere on the row ticks it
  $("modalIngredientsList").addEventListener("click", (e) => {
    const row = e.target.closest(".ing-row");
    if (!row) return;
    const done = toggleDone("doneIngredients", Number(row.dataset.idx));
    setRowDone(row, ".ing-checkbox", done);
    updateCookReset();
  });

  // Step rows: a tap on the row ticks the step. A button inside the row (the timer)
  // does its own job and does not tick.
  $("modalSteps").addEventListener("click", (e) => {
    if (e.target.closest("[data-action]")) return;
    const row = e.target.closest(".step-row");
    if (!row) return;
    const done = toggleDone("doneSteps", Number(row.dataset.step));
    setRowDone(row, ".step-checkbox", done);
    markCurrentStep();
    updateCookReset();
  });

  // Escape closes the sheet; arrows move between recipes in the current list
  document.addEventListener("keydown", (e) => {
    // Enter or Space on a focused card opens it
    if (
      (e.key === "Enter" || e.key === " ") &&
      e.target.matches &&
      e.target.matches('[data-action="open"][role="button"]')
    ) {
      e.preventDefault();
      e.target.click();
      return;
    }
    // Escape folds the dock first, then closes the sheet
    if (e.key === "Escape" && dockIsOpen()) {
      setDockOpen(false);
      return;
    }
    if (!state.sheetId) return;
    if (e.key === "Escape") closeSheet();
    if (e.key === "ArrowLeft") stepSheet(-1);
    if (e.key === "ArrowRight") stepSheet(1);
  });

  // The back gesture or button: show the recipe the address names, or close the sheet
  window.addEventListener("popstate", () => {
    const wanted = readUrlParams().get("recipe");
    if (wanted && recipeById(wanted)) {
      if (state.sheetId !== wanted) showSheet(wanted);
    } else if (state.sheetId) {
      hideSheet();
    }
  });

  // Swipe between recipes: the sheet follows the finger, flat, at half the distance
  const modalBox = $("modalBox");
  // The slim bar shows the recipe's title once the big one has scrolled away
  modalBox.addEventListener(
    "scroll",
    () =>
      $("modalTopbar").classList.toggle("is-scrolled", modalBox.scrollTop > 72),
    { passive: true },
  );
  let startX = 0;
  let startY = 0;
  let currentX = 0;

  modalBox.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      currentX = startX;
      isSwiping = false;
    },
    { passive: true },
  );

  modalBox.addEventListener(
    "touchmove",
    (e) => {
      if (!state.sheetId || e.touches.length !== 1) return;
      const x = e.touches[0].clientX;
      const y = e.touches[0].clientY;
      const dx = x - startX;
      const dy = y - startY;

      if (!isSwiping) {
        // Only start when the horizontal gesture dominates
        if (Math.abs(dx) > 16 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          isSwiping = true;
          modalBox.classList.add("tinder-swiping");
        } else {
          return;
        }
      }

      currentX = x;
      // Follow the finger at half speed, flat, with a gentle fade
      modalBox.style.transform = `translateX(${dx * 0.5}px)`;
      modalBox.style.opacity = `${Math.max(0.6, 1 - Math.abs(dx) / 600)}`;
    },
    { passive: true },
  );

  modalBox.addEventListener("touchend", () => {
    if (!isSwiping) return;
    const dx = currentX - startX;
    if (Math.abs(dx) > 75 && !state.swipeBusy) {
      modalBox.classList.remove("tinder-swiping");
      isSwiping = false;
      stepSheet(dx < 0 ? 1 : -1);
    } else {
      snapSheetBack();
    }
  });

  // The browser took the touch over (a scroll, a system gesture): no touchend comes
  modalBox.addEventListener("touchcancel", () => {
    if (isSwiping || modalBox.style.transform) snapSheetBack();
  });

  // Initial UI text setup & render
  systemDark.addEventListener("change", syncThemeButton);
  applyUrlState();
  updateUILabels();
  syncControls();
  syncFiltersFold();
  window
    .matchMedia("(min-width: 640px)")
    .addEventListener("change", syncFiltersFold);
  window.matchMedia("(max-width: 639px)").addEventListener("change", (e) => {
    if (e.matches && state.view === "table") setViewMode("grid");
  });
  // Read the wanted recipe before the first render rewrites the address
  const wantedRecipe = readUrlParams().get("recipe");
  setViewMode(state.view);
  if (wantedRecipe && recipeById(wantedRecipe)) {
    showSheet(wantedRecipe, { push: false });
  }
  initTimers();
});
