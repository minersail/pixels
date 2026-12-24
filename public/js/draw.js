import { NUM_PIXELS, WHITE, getColor, loadPic } from "./pixels.js";

const canvas = document.getElementById("mainCanvas");
const palette = document.querySelector(".palette");
const swatches = [...document.querySelectorAll(".swatches button")];
const form = document.querySelector(".form");
const message = document.getElementById("message");

const pixels = Array(NUM_PIXELS * NUM_PIXELS).fill(WHITE);
let color = 0;
let last = null; // the pixel the finger or mouse was over, while drawing
let erasing = false;

const draw = () => loadPic(canvas, pixels);

function pickColor(id) {
    color = id;
    palette.className = `palette c-${getColor(id)}`;
    swatches.forEach(s => s.setAttribute("aria-pressed", Number(s.dataset.color) === id));
}
swatches.forEach(s => s.addEventListener("click", () => pickColor(Number(s.dataset.color))));
palette.addEventListener("click", () => pickColor((color + 1) % 7));

function pixelAt(e) {
    const box = canvas.getBoundingClientRect();
    return {
        x: Math.floor((e.clientX - box.left) / box.width * NUM_PIXELS),
        y: Math.floor((e.clientY - box.top) / box.height * NUM_PIXELS),
    };
}

// Fills every pixel between two points, so a fast stroke leaves no gaps.
function stroke(from, to) {
    const steps = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y), 1);
    for (let i = 0; i <= steps; i++) {
        const x = Math.round(from.x + (to.x - from.x) * i / steps);
        const y = Math.round(from.y + (to.y - from.y) * i / steps);
        if (x < 0 || y < 0 || x >= NUM_PIXELS || y >= NUM_PIXELS) continue;
        pixels[y * NUM_PIXELS + x] = erasing ? WHITE : color;
    }
    draw();
}

canvas.addEventListener("pointerdown", e => {
    if (!e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    erasing = e.button === 2;
    last = pixelAt(e);
    stroke(last, last);
});
canvas.addEventListener("pointermove", e => {
    if (!last || !e.isPrimary) return;
    const next = pixelAt(e);
    stroke(last, next);
    last = next;
});
["pointerup", "pointercancel"].forEach(type => canvas.addEventListener(type, () => { last = null; }));
canvas.addEventListener("contextmenu", e => e.preventDefault());

form.addEventListener("submit", async e => {
    e.preventDefault();
    const button = form.querySelector(".submit");
    button.disabled = true;
    message.textContent = "Submitting...";
    try {
        const res = await fetch("/api/submit", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                pixels: pixels.join(""),
                name: form.elements.name.value,
                author: form.elements.author.value,
            }),
        });
        const { id, error } = await res.json();
        if (id === undefined) throw new Error(error);
        window.location.assign(`/id/${id}`);
    } catch (err) {
        message.textContent = err instanceof TypeError || err instanceof SyntaxError
            ? "Couldn't reach Pixels. Your drawing is still here, so try again." : err.message;
        button.disabled = false;
    }
});

pickColor(0);
draw();
