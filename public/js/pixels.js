export const NUM_PIXELS = 16;
export const WHITE = 9;
const COLORS = ["black", "red", "orange", "yellow", "green", "blue", "purple"];
export const getColor = id => COLORS[id] ?? "white";

export function loadPic(canvas, pixels) {
    const ctx = canvas.getContext("2d");
    const size = canvas.width / NUM_PIXELS;
    [...pixels].forEach((p, i) => {
        ctx.fillStyle = getColor(p);
        ctx.fillRect((i % NUM_PIXELS) * size, Math.floor(i / NUM_PIXELS) * size, size, size);
    });
}
