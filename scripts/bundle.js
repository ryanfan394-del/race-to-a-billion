// Packs the whole game into one file, to share or try before it goes live: node scripts/bundle.js
const fs = require("fs"), dir = __dirname + "/../", read = (f) => fs.readFileSync(dir + f, "utf8"); let h = read("index.html");
const css = read("style.css").replace("url(font.woff2)", () => `url(data:font/woff2;base64,${fs.readFileSync(dir + "font.woff2").toString("base64")})`);
h = h.replace(/<link rel="preload"[^>]*>/, "").replace('<link rel="stylesheet" href="style.css">', () => `<style>${css}</style>`);
h = h.replace(/<script src="([\w-]+\.js)"><\/script>/g, (_, f) => { const js = read(f); if (/<\/script/i.test(js)) throw new Error("script tag inside " + f); return `<script>\n${js}\n</script>`; });
fs.mkdirSync(dir + "dist", { recursive: true }); fs.writeFileSync(dir + "dist/index.html", h); console.log("dist/index.html", Math.round(h.length / 1024) + " KB");
