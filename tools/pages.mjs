// Writes see/<place>/index.html: a small page with its own title, text and preview picture that opens the place in the 3D world.
import { mkdirSync, writeFileSync } from 'node:fs';
import { PLACES } from '../src/places.js';
const site = 'https://nileshranjan404.github.io', safe = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
for (const [id, [hash, title, text]] of Object.entries(PLACES)) {
  mkdirSync(`see/${id}`, { recursive: true });
  writeFileSync(`see/${id}/index.html`, `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safe(title)} | Nilesh Ranjan Bharti</title>
<meta name="description" content="${safe(text)}">
<link rel="canonical" href="${site}/see/${id}/">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Nilesh Ranjan Bharti">
<meta property="og:url" content="${site}/see/${id}/">
<meta property="og:title" content="${safe(title)}">
<meta property="og:description" content="${safe(text)}">
<meta property="og:image" content="${site}/assets/share/${id}.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${safe(title)}, in the 3D world of Nilesh Ranjan Bharti">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="../../assets/mark.svg" type="image/svg+xml">
<script>location.replace('../../${hash}')</script>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:start;gap:14px;padding:24px;background:#0b0f17;color:#e6edf3;font:18px/1.5 Inter,-apple-system,"Segoe UI",sans-serif}h1{margin:0;font-size:34px;line-height:1.15}p{margin:0;max-width:56ch}a{color:#ffd43b}img{max-width:min(100%,600px);height:auto;border-radius:12px}</style>
</head>
<body>
<h1>${safe(title)}</h1>
<p>${safe(text)}</p>
<img src="../../assets/share/${id}.jpg" width="1200" height="630" alt="">
<p><a href="../../${hash}">Open it in 3D</a> or <a href="../../#projects">read about all projects</a>.</p>
</body>
</html>
`);
}
