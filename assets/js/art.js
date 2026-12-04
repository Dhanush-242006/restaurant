// Illustrated dish art used when a menu item has no photo yet.
(function () {
  const KINDS = [
    [/lollipop/i, { shape: "drum", cols: ["#9c1f10", "#b8321a", "#7d180c"], garnish: "#3f8f3a" }],
    [/prawn/i,    { shape: "prawn", cols: ["#e8662a", "#f08a3c", "#c94b1b"], garnish: "#3f8f3a" }],
    [/fish/i,     { shape: "strip", cols: ["#d9481f", "#c23a17", "#e8662a"], garnish: "#3f8f3a" }],
    [/corn/i,     { shape: "kernel", cols: ["#f2b632", "#e39b1c", "#f7cc55"], garnish: "#4f9f3a" }],
    [/paneer/i,   { shape: "cube", cols: ["#d8501f", "#e8662a", "#c2401a"], garnish: "#3f8f3a" }],
    [/pakod/i,    { shape: "chunk", cols: ["#a8551c", "#c06a26", "#8a4214"], garnish: "#3f8f3a" }],
    [/spl|special/i, { shape: "chunk", cols: ["#8e1c0e", "#a82a14", "#6e150a"], garnish: "#f2d24a" }],
    [/chilli|chili/i, { shape: "chunk", cols: ["#7a1d0c", "#9a2a12", "#5e1608"], garnish: "#3f8f3a" }],
    [/biryani|rice/i, { shape: "rice", cols: ["#f2c46a", "#e8a440", "#fbe2a6"], garnish: "#3f8f3a" }],
  ];
  function rng(seed) { let s = 0; for (const c of seed) s = (s * 31 + c.charCodeAt(0)) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

  function piece(shape, x, y, r, col, rot) {
    const t = `transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(0)})"`;
    switch (shape) {
      case "drum": return `<g ${t}><ellipse rx="${r * 1.25}" ry="${r * .8}" fill="${col}"/><rect x="${r * 1.1}" y="-3" width="${r * .9}" height="6" rx="3" fill="#f4ead2"/><circle cx="${r * 2}" cy="0" r="4.5" fill="#fff6e4"/><ellipse rx="${r * .7}" ry="${r * .35}" cx="-${r * .3}" cy="-${r * .25}" fill="#fff" opacity=".18"/></g>`;
      case "prawn": return `<g ${t}><path d="M ${-r} 0 A ${r} ${r} 0 1 1 ${r * .6} ${r * .8}" stroke="${col}" stroke-width="${r * .75}" fill="none" stroke-linecap="round"/><path d="M ${-r} 0 A ${r} ${r} 0 0 1 0 ${-r}" stroke="#fff" stroke-opacity=".2" stroke-width="3" fill="none"/></g>`;
      case "strip": return `<g ${t}><rect x="${-r * 1.4}" y="${-r * .45}" width="${r * 2.8}" height="${r * .9}" rx="${r * .4}" fill="${col}"/><rect x="${-r}" y="${-r * .35}" width="${r * 1.6}" height="3" rx="1.5" fill="#fff" opacity=".2"/></g>`;
      case "kernel": return `<g ${t}><ellipse rx="${r * .45}" ry="${r * .36}" fill="${col}"/><ellipse rx="${r * .18}" ry="${r * .12}" cx="-2" cy="-2" fill="#fff" opacity=".35"/></g>`;
      case "cube": return `<g ${t}><rect x="${-r * .7}" y="${-r * .7}" width="${r * 1.4}" height="${r * 1.4}" rx="${r * .3}" fill="${col}"/><rect x="${-r * .5}" y="${-r * .5}" width="${r * .5}" height="${r * .3}" rx="2" fill="#fff" opacity=".22"/></g>`;
      case "rice": return `<g ${t}><ellipse rx="${r * .5}" ry="${r * .12}" fill="${col}"/></g>`;
      default: return `<g ${t}><path d="M ${-r} ${-r * .2} Q ${-r * .6} ${-r} 0 ${-r * .8} Q ${r} ${-r * .7} ${r * .9} 0 Q ${r} ${r * .8} 0 ${r * .7} Q ${-r * .9} ${r * .8} ${-r} ${-r * .2}Z" fill="${col}"/><ellipse rx="${r * .45}" ry="${r * .2}" cx="-${r * .2}" cy="-${r * .35}" fill="#fff" opacity=".18"/></g>`;
    }
  }

  window.dishArt = function (name, opts = {}) {
    const k = (KINDS.find(([re]) => re.test(name)) || [0, { shape: "chunk", cols: ["#a8551c", "#c06a26", "#8a4214"], garnish: "#3f8f3a" }])[1];
    const R = rng(name);
    let food = "";
    const n = k.shape === "kernel" ? 120 : k.shape === "rice" ? 200 : k.shape === "drum" ? 7 : 30;
    const base = k.shape === "kernel" ? 16 : k.shape === "rice" ? 18 : k.shape === "drum" ? 26 : k.shape === "prawn" ? 18 : 20;
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2, d = Math.sqrt(R());
      const x = 200 + Math.cos(a) * d * 120, y = 150 + Math.sin(a) * d * 52 - (1 - d) * 46;
      food += piece(k.shape, x, y, base * (0.8 + R() * 0.5), k.cols[(R() * k.cols.length) | 0], R() * 360);
    }
    let garnish = "";
    for (let i = 0; i < 9; i++) {
      const x = 110 + R() * 180, y = 100 + R() * 70;
      garnish += i % 3 === 0
        ? `<circle cx="${x}" cy="${y}" r="5" fill="none" stroke="${k.garnish}" stroke-width="2.6"/>`
        : `<path d="M ${x} ${y} q 6 -10 14 -4 q -6 8 -14 4z" fill="${k.garnish}"/>`;
    }
    const steam = opts.steam === false ? "" :
      `<g fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="5" stroke-linecap="round">
        <path d="M170 70 q -14 -22 0 -44 q 14 -22 0 -44"><animate attributeName="stroke-opacity" values=".0;.35;.0" dur="3s" repeatCount="indefinite"/></path>
        <path d="M205 60 q -14 -22 0 -44 q 14 -22 0 -44"><animate attributeName="stroke-opacity" values=".35;.0;.35" dur="3.4s" repeatCount="indefinite"/></path>
        <path d="M240 72 q -14 -22 0 -44 q 14 -22 0 -44"><animate attributeName="stroke-opacity" values=".1;.3;.1" dur="2.6s" repeatCount="indefinite"/></path></g>`;
    const id = "g" + Math.floor(R() * 1e9);
    return `<svg viewBox="0 0 400 290" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${name.replace(/"/g, "")}">
      <defs>
        <radialGradient id="${id}b" cx=".5" cy=".3" r=".8"><stop offset="0" stop-color="#3a3a3a"/><stop offset=".6" stop-color="#151515"/><stop offset="1" stop-color="#050505"/></radialGradient>
        <linearGradient id="${id}r" x1="0" x2="1"><stop offset="0" stop-color="#8a6420"/><stop offset=".5" stop-color="#f6d77e"/><stop offset="1" stop-color="#8a6420"/></linearGradient>
        <clipPath id="${id}c"><ellipse cx="200" cy="150" rx="150" ry="66"/><rect x="40" y="0" width="320" height="150"/></clipPath>
      </defs>
      ${steam}
      <path d="M50 150 Q 60 270 200 272 Q 340 270 350 150Z" fill="url(#${id}b)"/>
      <ellipse cx="200" cy="150" rx="150" ry="66" fill="#1c1c1c"/>
      <g clip-path="url(#${id}c)"><ellipse cx="200" cy="150" rx="148" ry="64" fill="${k.cols[2]}"/><path d="M62 152 Q 200 30 338 152Z" fill="${k.cols[2]}"/><path d="M62 152 Q 200 30 338 152Z" fill="#000" opacity=".25"/>${food}${garnish}</g>
      <ellipse cx="200" cy="150" rx="150" ry="66" fill="none" stroke="url(#${id}r)" stroke-width="5"/>
      <path d="M80 200 Q 120 250 200 256" stroke="#fff" stroke-opacity=".12" stroke-width="6" fill="none" stroke-linecap="round"/>
    </svg>`;
  };
})();
