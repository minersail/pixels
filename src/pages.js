import { COLORS, LIMITS } from "./rules.js";

class Html { constructor(text) { this.text = text; } }
const escapes = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const show = v => v instanceof Html ? v.text
  : Array.isArray(v) ? v.map(show).join("")
  : v == null || v === false ? "" : String(v).replace(/[&<>"']/g, c => escapes[c]);
// Everything put into a page is escaped unless it is itself made with html``.
const html = (parts, ...values) =>
  new Html(parts.reduce((out, part, i) => out + show(values[i - 1]) + part));

const page = (title, body, scripts = []) => show(html`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title ? `${title} | Pixels` : "Pixels"}</title>
  <meta name="description" content="Draw 16 by 16 pixel art and browse everyone else's.">
  <meta property="og:title" content="Pixels">
  <meta property="og:description" content="Draw 16 by 16 pixel art and browse everyone else's.">
  <meta property="og:image" content="https://pixels.jkwoo.dev/pixels.png">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Quicksand:wght@400;700&display=swap">
  <link rel="stylesheet" href="/css/hamburgers.css">
  <link rel="stylesheet" href="/css/main.css">
  ${["menu", ...scripts].map(s => html`<script type="module" src="/js/${s}.js"></script>
  `)}
</head>
<body>
  <nav class="nav">
    <button class="hamburger hamburger--collapse" type="button" aria-label="Menu" aria-expanded="false">
      <span class="hamburger-box"><span class="hamburger-inner"></span></span>
    </button>
    <div class="nav-items" hidden>
      <a href="/">Home</a>
      <a href="/submit">Submit</a>
      <a href="/color/black">Colors</a>
      <a href="/time?sort=ascending">By Time</a>
      <a href="/density?sort=ascending">Density</a>
      <a href="/authors">Authors</a>
      <a href="/random">Random</a>
    </div>
  </nav>
  ${body}
</body>
</html>
`);

const canvas = (d, size) => html`<canvas class="picture" width="${size}" height="${size}"
  data-pixels="${d.pixels}" role="img" aria-label="${d.name} by ${d.author}"></canvas>`;

const gallery = (drawings, empty) => drawings.length ? html`
  <div class="canvasses">
    ${drawings.map(d => html`<a class="canvasContainer" href="/id/${d.id}">
      ${canvas(d, 160)}
      <div class="overlay"><span>${d.name}</span></div>
      ${d.status === "pending" && html`<div class="waiting">Waiting for approval</div>`}
    </a>`)}
  </div>` : html`<p class="empty">${empty}</p>`;

const pager = ({ page, more, path, query = {} }) => {
  const link = n => `${path}?${new URLSearchParams({ ...query, page: n })}`;
  return (page > 1 || more) && html`<div class="pager">
    ${page > 1 && html`<a href="${link(page - 1)}">Previous</a>`}
    ${more && html`<a href="${link(page + 1)}">Next</a>`}
  </div>`;
};

export const home = ({ drawings, search, paging }) => page("", html`
<div class="searchWrapper">
  <h1>${search ? `Drawings named “${search}”` : "Welcome to Pixels!"}</h1>
  ${!search && html`<a class="draw-link" href="/submit">Draw your own</a>`}
  ${gallery(drawings, "Nothing by that name yet.")}
  ${pager(paging)}
  <form class="searchBar" action="/">
    <svg viewBox="0 0 24 24" width="32" height="32" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15l7 7"/></svg>
    <input type="search" name="q" value="${search}" maxlength="${LIMITS.name}" placeholder="Search by name..." aria-label="Search by name">
  </form>
</div>`, ["gallery"]);

export const filtered = ({ title, drawings, footer, paging }) => page(title, html`
<div class="searchWrapper">
  <h1>${title}</h1>
  ${gallery(drawings, "Nothing here yet.")}
  ${pager(paging)}
  <div class="filter">${footer}</div>
</div>`, ["gallery"]);

export const sortFooter = (path, asc) => asc
  ? html`<strong>Ascending</strong> | <a class="filter-toggle" href="${path}?sort=descending">Descending</a>`
  : html`<a class="filter-toggle" href="${path}?sort=ascending">Ascending</a> | <strong>Descending</strong>`;

export const colorFooter = selected => html`<div class="color-selector">
  <div class="bigcolor c-${selected}"></div>
  ${Object.keys(COLORS).filter(c => c !== selected).map(c =>
    html`<a href="/color/${c}" class="c-${c}" aria-label="${c}"></a>`)}
</div>`;

export const authorFooter = () => html`<a href="/authors" class="filter-toggle">« All authors</a>`;

export const authors = names => page("Authors", html`
<h1>Authors</h1>
<div class="authorsWrapper">
  ${names.map(n => html`<a class="author" href="/authors/${encodeURIComponent(n)}">${n}</a>`)}
</div>`);

export const picture = d => page(d.name, html`
<div class="picWrapper">
  <h1>${d.name} by <a href="/authors/${encodeURIComponent(d.author)}">${d.author}</a></h1>
  ${canvas(d, 400)}
  ${d.status === "pending" && html`<p class="note">Your drawing is saved. Only you can see it until it's approved for the gallery.</p>`}
  <p class="note"><a href="/submit">Draw ${d.status === "pending" ? "another" : "your own"}</a></p>
</div>`, ["gallery"]);

export const submit = () => page("Submit your own", html`
<div class="submitWrapper">
  <h1>Submit your own!</h1>
  <canvas id="mainCanvas" width="400" height="400" aria-label="Drawing area, 16 by 16 pixels"></canvas>
  <div class="swatches" role="group" aria-label="Colors">
    ${Object.keys(COLORS).map(c => html`<button type="button" class="c-${c}" data-color="${COLORS[c]}" aria-label="${c}"></button>`)}
    <button type="button" class="c-white" data-color="9" aria-label="Eraser" title="Eraser">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 20h12M5 15l9-10 6 5-9 10H8z"/></svg></button>
  </div>
  <form class="form">
    <button type="button" class="palette c-black" aria-label="Next color"></button>
    <input type="text" name="name" maxlength="${LIMITS.name}" placeholder="Name your drawing!" aria-label="Name your drawing" autocomplete="off" required>
    <input type="text" name="author" maxlength="${LIMITS.author}" placeholder="Created by... (a nickname)" aria-label="Created by, a nickname" autocomplete="off">
    <button class="submit">Submit</button>
  </form>
  <p class="note" id="message" role="status">New drawings join the gallery once they're approved.</p>
</div>`, ["draw"]);

export const message = (title, text) => page(title, html`<div class="wrapper404"><h1>${text}</h1></div>`);

const reviewList = (drawings, actions) => html`<div class="canvasses">
  ${drawings.map(d => html`<form class="reviewCard" method="post" action="/review">
    ${canvas(d, 160)}
    <strong>${d.name}</strong><span>by ${d.author}</span>
    <input type="hidden" name="id" value="${d.id}">
    <div>${actions.map(([value, label]) => html`<button name="status" value="${value}">${label}</button>`)}</div>
  </form>`)}
</div>`;

export const review = ({ pending, approved, declined, waiting }) => page("Review", html`
<div class="reviewWrapper">
  <h1>Review drawings</h1>
  <h2>Waiting (${waiting})</h2>
  ${pending.length ? reviewList(pending, [["approved", "Approve"], ["declined", "Decline"]])
    : html`<p class="empty">Nothing is waiting.</p>`}
  <h2>In the gallery (latest)</h2>
  ${reviewList(approved, [["declined", "Remove"]])}
  ${declined.length > 0 && html`<h2>Declined (deleted after 30 days)</h2>
  ${reviewList(declined, [["approved", "Approve"]])}`}
</div>`, ["gallery"]);
