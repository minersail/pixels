import { loadPic } from "./pixels.js";

document.querySelectorAll(".picture").forEach(c => loadPic(c, c.dataset.pixels));
