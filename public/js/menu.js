// The menu button opens the menu, and can be dragged anywhere on the page.
const nav = document.querySelector(".nav");
const button = nav.querySelector(".hamburger");
const items = nav.querySelector(".nav-items");
let start = null;
let moved = false;

button.addEventListener("pointerdown", e => {
    button.setPointerCapture(e.pointerId);
    start = { x: e.clientX - nav.offsetLeft, y: e.clientY - nav.offsetTop, px: e.clientX, py: e.clientY };
    moved = false;
});
button.addEventListener("pointermove", e => {
    if (!start) return;
    // A finger wobbles a little on a tap, so ignore tiny movements.
    if (!moved && Math.hypot(e.clientX - start.px, e.clientY - start.py) < 6) return;
    moved = true;
    const maxX = document.documentElement.clientWidth - button.offsetWidth;
    nav.style.left = `${Math.min(Math.max(e.clientX - start.x, 0), maxX)}px`;
    nav.style.top = `${Math.max(e.clientY - start.y, 0)}px`;
});
["pointerup", "pointercancel"].forEach(type => button.addEventListener(type, () => { start = null; }));
button.addEventListener("click", () => {
    if (moved) { moved = false; return; }
    items.hidden = !items.hidden;
    button.classList.toggle("is-active", !items.hidden);
    button.setAttribute("aria-expanded", !items.hidden);
});
