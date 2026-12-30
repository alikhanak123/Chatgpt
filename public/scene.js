// Salah Tracker — the little Omani town under the sky: jebel, white houses, date palms and a mosque that lights up at night.
// Drawn once as an SVG; its colours are CSS variables (--land-*) that follow the real time of day.
const palm = (x, y, s, flip = 1) => `<g transform="translate(${x} ${y}) scale(${s * flip} ${s})"><path class="trunk" d="M-3 0 Q-1 -30 5 -56 L10 -55 Q5 -28 5 0Z"/>${
  ["M7 -56Q-10 -76 -32 -60Q-14 -64 7 -52Z", "M7 -56Q-14 -62 -28 -40Q-12 -54 8 -51Z", "M7 -56Q22 -80 44 -64Q26 -66 8 -52Z", "M7 -56Q30 -62 42 -40Q26 -54 7 -51Z", "M7 -56Q4 -82 20 -90Q14 -74 10 -54Z"].map(d => `<path class="leaf" d="${d}"/>`).join("")}</g>`;
const win = (x, y, w = 7, h = 13) => `<path class="win" d="M${x} ${y + h}V${y + w / 2}a${w / 2} ${w / 2} 0 0 1 ${w} 0V${y + h}Z"/>`;
// a flat-roofed house with a stepped parapet
const house = (x, y, w, h, wins) => `<path class="wall" d="M${x} ${y + h}V${y}h6v5h${w - 12}v-5h6V${y + h}Z"/><path class="shade" d="M${x + w * .72} ${y + h}V${y + 5}h${w * .28 - 6}v-5h6V${y + h}Z"/>${wins.map(([a, b]) => win(x + a, y + b)).join("")}`;
const minaret = (x, top, w) => `<path class="wall" d="M${x} 172V${top + 26}h-3v-5h${w + 6}v5h-3V172Z"/><path class="shade" d="M${x + w * .62} 172V${top + 21}h${w * .38 + 3}v5h-3V172Z"/><path class="wall" d="M${x + 2} ${top + 21}V${top + 8}h${w - 4}v13Z"/><path class="dome" d="M${x + 1} ${top + 9}Q${x + 1} ${top} ${x + w / 2} ${top - 8}Q${x + w - 1} ${top} ${x + w - 1} ${top + 9}Z"/>${win(x + w / 2 - 2, top + 40, 4, 9)}${win(x + w / 2 - 2, top + 66, 4, 9)}`;
const dome = (cx, base, r) => `<path class="dome" d="M${cx - r} ${base}C${cx - r * 1.22} ${base - r * .85} ${cx - r * .5} ${base - r * 1.1} ${cx} ${base - r * 1.6}C${cx + r * .5} ${base - r * 1.1} ${cx + r * 1.22} ${base - r * .85} ${cx + r} ${base}Z"/><path class="gleam" d="M${cx - r * .62} ${base - 3}C${cx - r * .86} ${base - r * .7} ${cx - r * .4} ${base - r * .95} ${cx - r * .12} ${base - r * 1.3}C${cx - r * .36} ${base - r * .8} ${cx - r * .5} ${base - r * .5} ${cx - r * .38} ${base - 3}Z"/>`;

export const townSVG = `<svg class="town" viewBox="0 0 800 240" aria-hidden="true" focusable="false">
<path class="far" d="M-900 172V120L-800 92 -720 116 -620 80 -520 112 -410 88 -300 118 -190 82 -90 110 0 118V172ZM800 172V112L900 86 990 116 1090 84 1200 114 1310 90 1420 118 1530 88 1700 120V172Z"/>
<path class="mid" d="M-900 180V148Q-700 128 -480 144T0 146V180ZM800 180V148Q1000 130 1240 146T1700 142V180Z"/>
<path class="near" d="M-900 240V172Q-500 160 0 170V240ZM800 240V171Q1200 160 1700 172V240Z"/><path class="near2" d="M-900 240V200Q-400 188 0 200V240ZM800 240V202Q1200 188 1700 200V240Z"/>
<path class="far" d="M0 172V118L46 92 78 110 122 74 158 100 196 82 238 116 286 98 330 128 392 112 446 130 498 100 540 116 584 78 618 98 664 66 706 98 748 84 800 112V172Z"/>
<path class="mid" d="M0 180V146Q70 122 150 140T320 144T500 142T660 136T800 148V180Z"/>
${palm(150, 172, .8)}${palm(664, 172, .82, -1)}
${house(172, 136, 46, 38, [[9, 12], [28, 12]])}${house(210, 122, 52, 52, [[10, 12], [30, 12], [20, 32]])}
${house(560, 128, 48, 46, [[9, 12], [29, 12]])}${house(602, 140, 44, 34, [[9, 12], [26, 12]])}
<path class="wall" d="M700 172L706 108h-4v-9h6v4h6v-4h6v4h6v-4h6v9h-4L728 172Z"/><path class="shade" d="M718 172V108h8L728 172Z"/>${win(712, 122, 5, 10)}
${minaret(300, 72, 13)}${minaret(487, 76, 13)}
<path class="wall" d="M326 172V128h148v44Z"/><path class="shade" d="M440 172V128h34v44Z"/><path class="wall" d="M364 130V114h72v16Z"/>
${dome(346, 128, 15)}${dome(454, 128, 15)}${dome(400, 114, 32)}
<path class="gold" d="M399 63V48h2V63Z"/><path class="gold" d="M400 34a7.500 7.500 0 1 0 6.500 11a6 6 0 1 1 -6.500 -11Z"/>
<path class="door" d="M389 172V148a11 11 0 0 1 22 0V172Z"/>${win(340, 142, 9, 18)}${win(362, 142, 9, 18)}${win(429, 142, 9, 18)}${win(451, 142, 9, 18)}
${palm(276, 176, .92)}${palm(530, 176, .95, -1)}
<path class="near" d="M0 240V170Q90 158 200 168T420 172T620 167T800 171V240Z"/><path class="near2" d="M0 240V200Q160 184 330 198T640 194T800 202V240Z"/>
</svg>`;
