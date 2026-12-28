// 觀念裡可以動手玩的小圖。畫面上有 <div data-toy="名稱"> 就會掛上去
const TOYS = {
  // PCA：轉一條線，看點壓上去之後還分不分得開
  pca(el, done) {
    const P = [[-1.05, -.82], [-.9, -.5], [-.72, -.74], [-.6, -.3], [-.42, -.46], [-.3, -.06], [-.16, -.28], [0, .1], [.1, -.12], [.26, .3], [.4, .12], [.52, .46], [.7, .3], [.82, .72], [1.0, .6], [1.1, .86]];
    const mx = P.reduce((a, p) => a + p[0], 0) / P.length, my = P.reduce((a, p) => a + p[1], 0) / P.length, Q = P.map(p => [p[0] - mx, p[1] - my]);
    const sp = a => Q.reduce((s, p) => s + (p[0] * Math.cos(a) + p[1] * Math.sin(a)) ** 2, 0), tot = Q.reduce((s, p) => s + p[0] ** 2 + p[1] ** 2, 0);
    let best = 0; for (let i = 0; i < 180; i++) if (sp(i * Math.PI / 180) > sp(best * Math.PI / 180)) best = i;
    el.innerHTML = `<svg viewBox="-160 -120 320 240" role="img" aria-label="客人的身高體重散布圖，中間有一條可以轉動的線"><text x="150" y="112" text-anchor="end">身高 →</text><text x="-154" y="-104">體重 ↑</text><g></g></svg><label for="pca-r">轉動這條線</label><input id="pca-r" type="range" min="0" max="179" value="120"><p class="out" aria-live="polite"></p>`;
    const g = el.querySelector('g'), r = el.querySelector('input'), out = el.querySelector('.out'), K = 100;
    const draw = () => {
      const a = r.value * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), keep = Math.round(sp(a) / tot * 100), hit = Math.abs(((r.value - best + 270) % 180) - 90) <= 4;
      g.innerHTML = `<line class="ax ${hit ? 'hit' : ''}" x1="${-190 * c}" y1="${190 * s}" x2="${190 * c}" y2="${-190 * s}"/>` + Q.map(p => { const t = p[0] * c + p[1] * s; return `<line class="dr" x1="${p[0] * K}" y1="${-p[1] * K}" x2="${t * c * K}" y2="${-t * s * K}"/><circle class="pt" cx="${p[0] * K}" cy="${-p[1] * K}" r="4"/><circle class="sh" cx="${t * c * K}" cy="${-t * s * K}" r="3.5"/>`; }).join('');
      out.innerHTML = `<b>保留 ${keep}% 的差異</b>${hit ? '就是這個方向。兩欄變一欄，大家還是分得開，這就是 PCA 在找的線。' : keep < 40 ? '影子全擠在一起了，分不出誰是誰。繼續轉。' : '有比較開了，再找找看影子散得最開的角度。'}`;
      if (hit) done?.();
    };
    r.addEventListener('input', draw); draw();
  },
};
export function mountToys(root) { root.querySelectorAll('[data-toy]').forEach(el => { if (!el.firstChild) TOYS[el.dataset.toy]?.(el); }); }
