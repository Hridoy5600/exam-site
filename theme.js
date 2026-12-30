// Runs before first paint so a saved dark/light choice does not flash.
try { var t = localStorage.getItem("theme"); if (t) document.documentElement.dataset.theme = t; } catch (e) {}
