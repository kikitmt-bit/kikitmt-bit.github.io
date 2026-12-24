// Les douze têtes de profil, dessinées comme une affiche en sérigraphie : des cercles qui partent du cerveau,
// et des cheveux où les couleurs s'inversent. Rien n'est une image : tout est tracé ici.
export const BG = "#F25C3B", RING = "#FF7F5C", INK = "#3A0E26", CREAM = "#FFE9DC", PINK = "#F7A8C4", GOLD = "#FFC247";
export const BRAIN = [172, 188], BOX = [-90, -70, 520, 600]; // centre des cercles, cadre du dessin
const BANDS = [CREAM, INK, PINK, INK], W = 38;

// Courbe douce qui passe par tous les points (un point avec un 3e terme est un angle franc)
export function curve(p, close = false) {
  const n = p.length, at = (i) => (close ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]), f = (v) => +v.toFixed(1);
  let d = `M${p[0][0]} ${p[0][1]}`;
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), e = at(i + 2), t = 1 / 6, tb = b[2] ? 0 : t, tc = c[2] ? 0 : t;
    d += `C${f(b[0] + (c[0] - a[0]) * tb)} ${f(b[1] + (c[1] - a[1]) * tb)} ${f(c[0] - (e[0] - b[0]) * tc)} ${f(c[1] - (e[1] - b[1]) * tc)} ${c[0]} ${c[1]}`;
  }
  return d + (close ? "z" : "");
}

// Le visage : du bas de la nuque au bas du cou, en passant par le crâne. n = nez, m = menton, f = front, l = lèvres.
function face({ n = 0, u = 0, m = 0, f = 0, l = 0, c = 0, b = 0 } = {}) {
  return curve([[70, 545, 1], [86, 470], [80, 414], [54, 362], [28 - b, 300], [16 - b, 232], [26 - b, 160], [62, 96], [120, 54], [188, 40], [252, 52], [298 + f, 88], [317 + f, 136], [322 + f, 176], [315, 203],
    [327 + n * 0.5, 230 + u * 0.3], [346 + n * 0.9, 259 + u], [361 + n, 283 + u], [356 + n, 297 + u * 0.7], [338 + n * 0.4, 304], [325, 309], [328, 321], [340 + l, 333], [337 + l, 343], [321, 347, 1], [336 + l, 354], [333 + l, 368], [317, 379], [321 + m, 398], [317 + m, 420 + c], [294 + m * 0.6, 435 + c], [258, 432 + c * 0.6], [226, 430], [208, 446], [203, 478], [222, 545, 1]], false) + "z";
}
const EAR = "M150 262C132 236 104 246 106 274c2 26 22 30 28 50 4 12 20 10 22-6M146 270c-10-12-24-6-22 10 1 9 8 12 10 20";
const o = (d, w = 9, c = INK) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const two = (d, w = 8) => o(d, w + 9, CREAM) + o(d, w); // un trait lisible sur toutes les bandes
const LASH = "M250 216C266 240 304 240 320 212M262 231l-9 13M280 237l-4 15M300 235l3 14";
const LID = o("M252 214C262 188 306 186 318 210", 17, CREAM) + o(LASH, 17, CREAM) + `<path d="M250 216C260 188 306 186 320 212 304 240 266 240 250 216z" fill="${GOLD}" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` + o(LASH, 8);
const BROW = (d = "M250 176C268 156 298 154 318 168", w = 11) => two(d, w);
const lips = `<path d="M308 348C314 334 326 326 335 327 342 328 346 334 344 341 340 346 334 348 328 348 336 350 342 354 341 361 338 371 322 371 314 362 311 358 309 353 308 348z" fill="${BG}" stroke="${CREAM}" stroke-width="5" stroke-linejoin="round"/>` + o("M308 348C318 344 330 346 340 344", 4);
const OREILLE = two(EAR, 7);
// hair : formes où les couleurs s'inversent ; over : détails dessinés par-dessus ; k : la forme du visage
const H = [
  { k: { n: 4, m: 4 }, // 0 court, bien peigné
    hair: ["M318 122C312 70 262 26 188 24 96 24 10 84 6 196 2 262 20 318 48 356 62 340 84 330 98 306 88 258 104 236 132 230 150 224 158 196 164 170 214 176 280 160 318 122z"], over: OREILLE + o("M176 158C150 128 116 118 74 128M190 150C164 104 124 88 88 92", 7, CREAM) + BROW() + LID },
  { k: { n: -10, u: -8, l: 3, m: -2 }, // 1 chignon
    hair: ["M314 118C296 62 246 28 184 26 90 24 8 90 8 196 8 262 30 312 60 338 92 330 112 300 112 262 116 214 172 196 220 176 264 158 296 142 314 118z", "M96 66C56 74 4 58-14 14-30-30 2-66 48-62 98-58 126-14 118 28 116 44 108 58 96 66z"], over: o("M60 30C30 20 14-4 26-28M88 34C80-6 58-30 30-34", 7, CREAM) + OREILLE + `<circle cx="146" cy="346" r="15" fill="${GOLD}" stroke="${INK}" stroke-width="6"/>` + BROW("M252 172C270 154 296 152 314 164", 7) + LID + lips },
  { k: { n: -14, u: -6, m: -8, c: -14, f: 4 }, // 2 le petit, avec l'épi
    hair: ["M320 128C330 76 262 26 190 24 170 0 176-26 206-44 170-46 140-20 142 22 60 30 4 96 6 200 8 256 22 300 42 332 70 316 92 300 98 268 104 232 128 214 150 176 176 150 206 176 226 142 246 164 270 132 284 150 296 124 306 142 320 128z"], over: OREILLE + BROW("M256 172C272 160 298 158 314 168", 9) + LID + `<g fill="${BG}"><circle cx="292" cy="276" r="5"/><circle cx="276" cy="288" r="5"/><circle cx="300" cy="294" r="5"/></g>` },
  { k: { n: 8, u: 6, l: -4, m: 6 }, // 3 mamie : bouclettes et lunettes
    hair: ["M316 126C346 104 334 62 300 64 306 28 262 2 232 24 220-10 166-14 150 16 122-10 72 6 74 44 36 36 2 70 20 106-18 114-32 160-4 186-36 206-32 256 4 264-16 296 10 336 46 328 56 356 100 350 106 318 136 312 140 276 116 262 140 244 138 214 116 204 146 200 160 176 148 154 176 164 204 152 206 128 230 148 262 142 268 118 282 134 302 138 316 126z"],
    over: o("M112 88q22-22 44 0M56 160q22-22 40 6M196 78q22-20 40 4M60 240q24-14 34 12", 7, CREAM) + LID + `<g fill="none" stroke="${CREAM}" stroke-width="20"><path d="M238 218C236 178 262 164 290 166 320 168 334 188 332 218 330 252 308 266 284 264 256 262 240 246 238 218zM238 214L122 240"/></g><g fill="none" stroke="${INK}" stroke-width="10"><path d="M238 218C236 178 262 164 290 166 320 168 334 188 332 218 330 252 308 266 284 264 256 262 240 246 238 218zM238 214L122 240"/></g>` + `<circle cx="126" cy="330" r="11" fill="${GOLD}" stroke="${INK}" stroke-width="6"/>` },
  { k: { n: 12, u: 4, m: 14, c: 10 }, // 4 crâne lisse et grande barbe
    hair: ["M136 236L172 244C182 292 204 322 240 332 270 338 296 324 318 308 338 300 364 314 362 334 352 344 338 346 324 348 346 354 362 374 366 402 368 448 336 504 282 530 232 508 186 458 160 402 140 352 130 296 136 236z"], over: o("M196 352C206 408 240 456 284 480M244 366C256 402 286 430 318 438", 7, CREAM) + OREILLE + BROW("M246 176C266 152 302 150 324 168", 14) + LID },
  { k: { n: -6, u: -10, l: 2 }, // 5 queue de cheval
    hair: ["M316 122C300 60 248 26 186 26 96 26 20 80 12 174 12 226 24 270 48 296 82 292 106 268 118 236 172 214 262 190 316 122z", "M40 150C4 126-40 134-62 176-90 232-62 300-74 356-78 382-88 398-104 410-52 420-4 390 8 330 18 276 12 226 40 196z"], over: `<path d="M24 142C12 158 12 186 26 204L46 190C40 178 40 166 44 156z" fill="${GOLD}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>` + o("M-34 192C-52 250-28 300-46 366M-6 200C-14 262 2 300-20 352", 7, CREAM) + OREILLE + BROW("M252 172C270 154 298 152 315 165", 8) + LID + lips },
  { k: { n: 16, u: 8, m: 2 }, // 6 béret et moustache
    hair: ["M326 128C250 128 120 140 26 190-30 176-48 122-10 78 40 22 150-6 236 8 316 20 362 62 354 98 350 116 340 126 326 128z", "M330 306C304 300 268 312 250 344 240 360 222 362 212 352 214 384 248 396 276 382 298 372 312 356 322 346 334 346 346 340 346 328 344 316 338 308 330 306z", "M26 190C20 240 28 290 48 340 66 330 84 310 92 286 96 246 92 214 100 174z"], over: `<path d="M156 16C154-8 156-24 166-36L184-30C176-20 176-4 178 14z" fill="${INK}"/>` + o("M20 160C90 118 220 96 326 104", 7, CREAM) + OREILLE + BROW("M248 174C268 154 302 152 324 170", 13) + LID },
  { k: { n: -4, l: 4 }, // 7 le carré, avec la frange
    hair: ["M322 172C334 90 270 20 184 20 84 20 2 92-2 206-6 286 6 356-10 404 48 424 134 420 178 396 162 344 170 280 190 236 206 202 226 186 240 172 268 180 300 182 322 172z"], over: o("M196 40C120 90 96 230 112 392M262 74C250 104 244 138 242 164", 7, CREAM) + LID + lips },
  { k: { n: 6, u: -4, l: 7 }, // 8 grande coupe afro
    hair: ["M322 140C356 96 338 26 280-8 214-52 104-56 28-14-52 30-84 122-68 208-54 292-2 348 56 356 96 352 118 324 116 286 116 240 142 214 176 204 236 190 296 176 322 140z"], over: o("M-20 90C0 40 50 6 108-4M-34 180C-34 150-28 130-20 116M190-6C232-2 268 18 288 48M40 296C22 280 6 256-2 232", 7, CREAM) + `<circle cx="138" cy="344" r="20" fill="none" stroke="${INK}" stroke-width="13"/><circle cx="138" cy="344" r="20" fill="none" stroke="${GOLD}" stroke-width="7"/>` + BROW("M250 172C268 154 298 152 317 166", 9) + LID + lips },
  { k: { n: 0, u: -2, m: 2 }, // 9 la casquette
    hair: ["M318 130C330 66 262 14 180 16 88 18 14 74 8 158 100 172 230 160 318 130z", "M300 104C350 100 412 116 434 146 396 152 350 146 300 140z", "M8 158C4 226 16 290 46 336 74 322 92 300 98 268 100 226 100 196 104 164z"], over: o("M180 18C150 60 142 110 146 162", 7, CREAM) + `<circle cx="180" cy="14" r="11" fill="${GOLD}" stroke="${INK}" stroke-width="6"/>` + o("M300 122C340 118 390 128 428 146", 6, INK) + OREILLE + BROW("M250 174C268 158 298 156 316 168", 10) + LID },
  { k: { n: 10, u: 2, m: 8, f: -2 }, // 10 la crête
    hair: ["M300 92C330 60 336 16 322-22 304-6 290-2 282-4 286-32 276-56 256-68 246-44 230-32 218-32 212-56 194-70 170-70 170-46 158-30 146-24 128-42 104-46 82-36 92-14 88 6 78 18 54 10 30 16 14 34 34 48 38 66 32 82 10 84-8 98-16 118 8 122 18 134 20 152 60 84 130 48 194 44 236 42 276 60 300 92z"], over: OREILLE + `<g fill="${GOLD}" stroke="${INK}" stroke-width="5"><circle cx="108" cy="262" r="8"/><circle cx="112" cy="286" r="8"/><circle cx="136" cy="328" r="8"/></g>` + BROW("M248 164C270 156 298 160 322 176", 13) + LID },
  { k: { n: -8, u: -6, l: 3, m: -4 }, // 11 la longue tresse
    hair: ["M316 122C300 60 250 24 184 24 88 24 10 88 8 196 6 262 26 306 54 330 88 326 112 296 114 256 128 206 262 190 316 122z", "M50 316C18 326-2 350 6 380-22 394-26 426-4 444-22 464-18 492 4 504-4 522-8 536-10 548L48 548C52 530 58 516 60 500 82 484 82 458 66 444 88 424 86 398 68 382 92 366 92 336 76 322z"], over: o("M8 380C30 366 52 368 68 382M-4 444C20 428 46 430 66 444M4 504C24 490 44 490 60 500", 8, CREAM) + o("M184 26C200 70 190 130 150 190", 7, CREAM) + OREILLE + BROW("M252 172C270 156 296 154 314 165", 7) + LID + lips },
];
export const COUNT = H.length;

let ids = 0;
const rings = (n, shift, cls) => { let s = ""; for (let i = n; i >= 0; i--) s += `<circle class="${cls}" data-i="${i}" cx="${BRAIN[0]}" cy="${BRAIN[1]}" r="${(i + 1) * W}" fill="${BANDS[(i + shift) % 4]}"/>`; return s; };
// Une tête. center : ce qu'on écrit dans le cerveau (déjà échappé). shadow : le décalage d'encre de l'affiche.
export function head(i, { cls = "", center = "", brow = false } = {}) {
  const h = H[((i % COUNT) + COUNT) % COUNT], k = "h" + ++ids, f = face(h.k), hair = h.hair.map((d) => `<path d="${d}"/>`).join("");
  return `<svg class="hd ${cls}" viewBox="${BOX.join(" ")}" aria-hidden="true"><defs><clipPath id="${k}f"><path d="${f}"/></clipPath><clipPath id="${k}h">${hair}</clipPath><clipPath id="${k}b"><rect x="${BOX[0]}" y="${BOX[1]}" width="${BOX[2]}" height="${BOX[3]}"/></clipPath></defs>
<g clip-path="url(#${k}b)"><g transform="translate(-9 8)" fill="${GOLD}" opacity=".9"><path d="${f}"/>${hair}</g>
<g clip-path="url(#${k}f)"><rect x="-200" y="-200" width="900" height="900" fill="${INK}"/>${rings(12, 0, "rg")}</g>
<g clip-path="url(#${k}h)"><rect x="-200" y="-200" width="900" height="900" fill="${INK}"/>${rings(12, 1, "rg")}</g>
<g class="traits">${h.over}</g></g>${center ? `<g class="coeur"><circle cx="${BRAIN[0]}" cy="${BRAIN[1]}" r="86" fill="${CREAM}" stroke="${INK}" stroke-width="10"/>${center}</g>` : ""}</svg>`;
}
