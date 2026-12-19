// Generates the DEMO_MODE sample renders in public/demo (clearly labelled).
import { writeFileSync } from "node:fs";

function figurine({ head, shirt, pants, hair, skin = "#f3c6a5", label }) {
  const cx = 300;
  const headY = 60 + head;
  const bodyTop = headY + head - 8;
  const bodyH = 150 - (head - 95) * 0.6;
  const legTop = bodyTop + bodyH - 10;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="600" height="600">
  <rect width="600" height="600" fill="#ffffff"/>
  <ellipse cx="${cx}" cy="566" rx="120" ry="14" fill="#111214" opacity=".08"/>
  <!-- legs -->
  <rect x="${cx - 52}" y="${legTop}" width="44" height="${560 - legTop - 18}" rx="20" fill="${pants}"/>
  <rect x="${cx + 8}" y="${legTop}" width="44" height="${560 - legTop - 18}" rx="20" fill="${pants}"/>
  <rect x="${cx - 60}" y="540" width="56" height="24" rx="12" fill="#2b2735"/>
  <rect x="${cx + 4}" y="540" width="56" height="24" rx="12" fill="#2b2735"/>
  <!-- arms -->
  <rect x="${cx - 112}" y="${bodyTop + 14}" width="40" height="${bodyH - 20}" rx="20" fill="${shirt}"/>
  <rect x="${cx + 72}" y="${bodyTop + 14}" width="40" height="${bodyH - 20}" rx="20" fill="${shirt}"/>
  <circle cx="${cx - 92}" cy="${bodyTop + bodyH - 2}" r="18" fill="${skin}"/>
  <circle cx="${cx + 92}" cy="${bodyTop + bodyH - 2}" r="18" fill="${skin}"/>
  <!-- torso -->
  <rect x="${cx - 80}" y="${bodyTop}" width="160" height="${bodyH}" rx="44" fill="${shirt}"/>
  <path d="M${cx - 26} ${bodyTop + 2} Q${cx} ${bodyTop + 30} ${cx + 26} ${bodyTop + 2}" fill="${skin}"/>
  <!-- head -->
  <circle cx="${cx}" cy="${headY}" r="${head}" fill="${skin}"/>
  <path d="M${cx - head} ${headY - 4} Q${cx - head + 6} ${headY - head - 14} ${cx} ${headY - head - 6} Q${cx + head - 6} ${headY - head - 14} ${cx + head} ${headY - 4} Q${cx + head * 0.55} ${headY - head * 0.62} ${cx + 8} ${headY - head * 0.5} Q${cx - head * 0.5} ${headY - head * 0.62} ${cx - head} ${headY - 4}Z" fill="${hair}"/>
  <ellipse cx="${cx - head * 0.36}" cy="${headY + 6}" rx="${head * 0.12}" ry="${head * 0.16}" fill="#111214"/>
  <ellipse cx="${cx + head * 0.36}" cy="${headY + 6}" rx="${head * 0.12}" ry="${head * 0.16}" fill="#111214"/>
  <circle cx="${cx - head * 0.32}" cy="${headY}" r="${head * 0.045}" fill="#fff"/>
  <circle cx="${cx + head * 0.4}" cy="${headY}" r="${head * 0.045}" fill="#fff"/>
  <circle cx="${cx - head * 0.6}" cy="${headY + head * 0.32}" r="${head * 0.12}" fill="#ff8a7a" opacity=".45"/>
  <circle cx="${cx + head * 0.6}" cy="${headY + head * 0.32}" r="${head * 0.12}" fill="#ff8a7a" opacity=".45"/>
  <path d="M${cx - head * 0.22} ${headY + head * 0.38} Q${cx} ${headY + head * 0.58} ${cx + head * 0.22} ${headY + head * 0.38}" stroke="#7a3b2e" stroke-width="${Math.max(4, head * 0.06)}" fill="none" stroke-linecap="round"/>
  <!-- ${label} (demo sample; the studio shows a "Demo mode" badge) -->
</svg>
`;
}

writeFileSync("public/demo/figurine-stylized.svg", figurine({ head: 118, shirt: "#c9a96e", pants: "#2b2d32", hair: "#3b2a20", label: "Stylized" }));
writeFileSync("public/demo/figurine-realistic.svg", figurine({ head: 84, shirt: "#1f8a7a", pants: "#3a3550", hair: "#2c211b", label: "Semi-realistic" }));
writeFileSync("public/demo/figurine-edited.svg", figurine({ head: 118, shirt: "#b8412f", pants: "#2b2d32", hair: "#3b2a20", label: "Edited" }));
console.log("demo art written");

// Landing-page hero illustration: same character on a pedestal, no label,
// transparent background.
const hero = figurine({ head: 112, shirt: "#c9a96e", pants: "#2b2d32", hair: "#3b2a20", label: "" })
  .replace('<rect width="600" height="600" fill="#ffffff"/>', "")
  .replace(
    '<ellipse cx="300" cy="566" rx="120" ry="14" fill="#111214" opacity=".08"/>',
    `<ellipse cx="300" cy="592" rx="170" ry="26" fill="#111214" opacity=".12"/>
  <path d="M130 566 v14 a170 26 0 0 0 340 0 v-14z" fill="#111214"/>
  <ellipse cx="300" cy="566" rx="170" ry="26" fill="#2b2d32"/>
  <ellipse cx="300" cy="563" rx="150" ry="20" fill="none" stroke="#c9a96e" stroke-width="3" opacity=".7"/>`,
  )
  .replace('viewBox="0 0 600 600" width="600" height="600"', 'viewBox="0 0 600 630" width="600" height="630"');
writeFileSync("public/hero-figurine.svg", hero);
console.log("hero art written");
