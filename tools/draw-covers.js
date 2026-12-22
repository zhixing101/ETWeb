/**
 * tools/draw-covers.js — 画课程的手绘封面,输出 img/courses/*.svg
 * 用法:node tools/draw-covers.js
 * 手绘感来自:每条线画两遍并带一点随机抖动,涂色故意和线稿错开几个像素。
 * 想加新封面:在 SCENES 里加一个函数,文件名就是函数名;后台「课程管理」的封面填这个名字。
 */
const fs = require('fs'), path = require('path');
const W = 640, H = 320, INK = '#2b3a4a';
const C = { red: '#ef7f6d', yellow: '#fbd062', green: '#8cc98a', blue: '#86bfe6', orange: '#f6a95b', purple: '#b7a0dc', grey: '#d5dbe1', white: '#ffffff', brown: '#c99a6b' };

function Pen(seed) {
  let s = seed, out = [];
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const j = n => (rnd() - .5) * 2 * n;
  const f = n => n.toFixed(1);
  // 过所有点的平滑曲线(Catmull-Rom 转贝塞尔)
  function smooth(p, closed) {
    const n = p.length, at = i => closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))];
    let d = `M${f(p[0][0])} ${f(p[0][1])}`;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const a = at(i - 1), b = at(i), c = at(i + 1), e = at(i + 2);
      d += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`;
    }
    return d + (closed ? 'Z' : '');
  }
  const shake = (p, n) => p.map(([x, y]) => [x + j(n), y + j(n)]);
  const ink = (d, o = {}) => out.push(`<path d="${d}" fill="none" stroke="${o.c || INK}" stroke-width="${o.w || 2.6}" stroke-linecap="round" stroke-linejoin="round"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}/>`);
  const paint = (d, col) => out.push(`<path d="${d}" fill="${col}" opacity=".88" transform="translate(4 3)"/>`);
  const P = {
    out, rnd,
    line(x1, y1, x2, y2, o = {}) {
      for (let k = 0; k < (o.once || o.dash ? 1 : 2); k++) {
        const m = [(x1 + x2) / 2 + j(2.2), (y1 + y2) / 2 + j(2.2)];
        ink(smooth(shake([[x1, y1], m, [x2, y2]], 1.4)), o);
      }
      return P;
    },
    curve(p, o = {}) { if (o.fill) paint(smooth(shake(p, 1), o.closed), o.fill); for (let k = 0; k < (o.once || o.dash ? 1 : 2); k++) ink(smooth(shake(p, 1.3), o.closed), o); return P; },
    poly(p, o = {}) {
      if (o.fill) paint('M' + shake(p, 1.5).map(q => q.map(f).join(' ')).join('L') + 'Z', o.fill);
      p.forEach((a, i) => { const b = p[(i + 1) % p.length]; P.line(a[0], a[1], b[0], b[1], o); });
      return P;
    },
    rect(x, y, w, h, o) { return P.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], o); },
    oval(x, y, rx, ry, o = {}) {
      const n = 10, t = rnd() * 6; return P.curve(Array.from({ length: n }, (_, i) => [x + Math.cos(t + i / n * 6.283) * rx, y + Math.sin(t + i / n * 6.283) * ry]), { ...o, closed: true });
    },
    dot(x, y, r = 3, c = INK) { out.push(`<circle cx="${f(x + j(.5))}" cy="${f(y + j(.5))}" r="${r}" fill="${c}"/>`); return P; },
    face(x, y, s = 1) { P.dot(x - 9 * s, y, 2.8 * s).dot(x + 9 * s, y, 2.8 * s); return P.curve([[x - 7 * s, y + 8 * s], [x, y + 13 * s], [x + 7 * s, y + 8 * s]], { once: 1, w: 2.2 }); },
    star(x, y, r = 8, c = C.yellow) { return P.line(x - r, y, x + r, y, { c, once: 1, w: 3 }).line(x, y - r, x, y + r, { c, once: 1, w: 3 }); },
    paper(tint) {
      out.push(`<rect width="${W}" height="${H}" fill="${tint}"/>`);
      for (let y = 26; y < H; y += 26) out.push(`<path d="M0 ${y}H${W}" stroke="#2b3a4a" stroke-width="1" opacity=".06"/>`);
      return P;
    }
  };
  return P;
}

const SCENES = {
  /** 网络:电脑、手机、平板、服务器通过一朵云互相寄"信封"(数据包) */
  network(p) {
    p.paper('#fdf5df');
    // 连线先画,压在设备下面
    const wires = [[[262, 118], [205, 140], [150, 186]], [[290, 134], [262, 180], [250, 214]], [[372, 134], [392, 176], [402, 214]], [[404, 112], [470, 122], [520, 146]]];
    wires.forEach(w => p.curve(w, { dash: '9 8', c: '#4b8fd6', w: 3.2 }));
    // 云
    p.curve([[244, 118], [232, 92], [256, 74], [280, 78], [296, 46], [336, 38], [364, 60], [396, 58], [416, 84], [404, 114], [370, 126], [320, 128], [274, 130]], { closed: 1, fill: C.white, w: 3 });
    p.face(326, 84, 1.25);
    // 笔记本电脑
    p.poly([[74, 186], [184, 186], [184, 256], [74, 256]], { fill: C.blue }).poly([[58, 272], [74, 256], [184, 256], [202, 272]], { fill: C.grey });
    p.face(129, 214, 1.15);
    // 手机
    p.poly([[226, 214], [274, 214], [274, 298], [226, 298]], { fill: C.yellow }).oval(250, 289, 3, 3, { once: 1, w: 2 }).face(250, 248, .9);
    // 平板
    p.poly([[356, 214], [450, 214], [450, 282], [356, 282]], { fill: C.green }).face(403, 242, 1.05);
    // 服务器
    p.poly([[520, 118], [590, 118], [590, 272], [520, 272]], { fill: C.purple });
    [156, 194, 232].forEach((y, i) => p.line(520, y, 590, y).line(532, y - 18, 562, y - 18, { once: 1, w: 2.2 }).dot(577, y - 18, 4, [C.green, C.red, C.yellow][i]));
    p.face(554, 248, .8);
    // 信封 = 数据包
    [[206, 148, -14], [262, 172, 10], [390, 172, 8], [464, 118, 12]].forEach(([x, y, a], i) => {
      p.out.push(`<g transform="rotate(${a} ${x} ${y})">`);
      p.rect(x - 14, y - 9, 28, 19, { fill: [C.red, C.orange, C.red, C.orange][i], once: 1, w: 2.2 }).line(x - 14, y - 9, x, y + 2, { once: 1, w: 2 }).line(x + 14, y - 9, x, y + 2, { once: 1, w: 2 });
      p.out.push('</g>');
    });
    // Wi-Fi
    [10, 20, 30].forEach(r => p.curve([[104 - r, 160 - r * .62], [104, 160 - r * 1.1], [104 + r, 160 - r * .62]], { c: '#ef7f6d', w: 3.4, once: 1 }));
    p.dot(104, 164, 4, '#ef7f6d');
    p.star(40, 60).star(490, 48, 7, C.red).star(612, 70, 8, C.blue).star(318, 250, 7, C.orange).line(30, 300, 212, 303, { w: 2 }).line(300, 302, 612, 299, { w: 2 });
  },
  /** 编程:终端窗口与代码积木 */
  coding(p) {
    p.paper('#e9f3fb');
    p.rect(70, 46, 300, 200, { fill: C.white, w: 3 }).line(70, 80, 370, 80);
    [C.red, C.yellow, C.green].forEach((c, i) => p.oval(92 + i * 22, 63, 6, 6, { fill: c, once: 1, w: 2 }));
    p.line(92, 104, 108, 116).line(108, 116, 92, 128).line(120, 130, 146, 130);
    [[120, 154, 110, C.blue], [146, 178, 140, C.orange], [146, 202, 90, C.green], [120, 226, 60, C.purple]].forEach(([x, y, w, c]) => p.line(x, y, x + w, y, { c, w: 7, once: 1 }));
    [[430, 196, C.red], [510, 196, C.yellow], [470, 132, C.green]].forEach(([x, y, c]) => p.poly([[x, y], [x + 76, y], [x + 76, y + 60], [x, y + 60]], { fill: c }).oval(x + 38, y - 6, 12, 7, { fill: c, once: 1 }));
    p.face(508, 156, 1.1).star(410, 70).star(590, 90, 9, C.red).line(50, 262, 610, 260, { w: 2 });
  },
  /** 建筑:石拱桥 */
  building(p) {
    p.paper('#f1f7ec');
    p.oval(540, 66, 28, 28, { fill: C.yellow });
    p.curve([[40, 198], [180, 152], [320, 138], [460, 152], [600, 198]], { w: 3.2 }).curve([[40, 172], [180, 126], [320, 112], [460, 126], [600, 172]]);
    for (let x = 60; x <= 580; x += 40) { const t = (x - 320) / 280; p.line(x, 138 + t * t * 60, x, 112 + t * t * 60, { once: 1, w: 2.2 }); }
    p.curve([[130, 258], [210, 186], [320, 164], [430, 186], [510, 258]], { w: 3.2 }).curve([[112, 258], [200, 174], [320, 150], [440, 174], [528, 258]]);
    for (let i = 1; i < 12; i++) { const a = Math.PI * i / 12; p.line(320 - Math.cos(a) * 190, 258 - Math.sin(a) * 94, 320 - Math.cos(a) * 208, 258 - Math.sin(a) * 108, { once: 1, w: 2 }); }
    [[104, 206], [152, 184], [536, 206], [488, 184]].forEach(([x, y]) => p.oval(x, y + 8, 15, 18, { fill: C.blue }));
    [270, 288].forEach((y, k) => { for (let x = 40 + k * 30; x < 590; x += 90) p.curve([[x, y], [x + 16, y - 7], [x + 32, y], [x + 48, y - 7]], { c: '#4b8fd6', once: 1, w: 3 }); });
  },
  /** 图书:摊开的书、台灯和一张小网 */
  book(p) {
    p.paper('#fbeee6');
    p.curve([[150, 236], [150, 116], [230, 100], [318, 122], [318, 250], [230, 226]], { w: 1, c: '#fbeee6' });
    p.poly([[140, 112], [320, 126], [320, 258], [140, 240]], { fill: C.white, w: 3 }).poly([[500, 112], [320, 126], [320, 258], [500, 240]], { fill: C.white, w: 3 });
    [142, 164, 186, 208].forEach((y, i) => p.line(166, y, 296 - i * 12, y + 8, { once: 1, w: 2.4, c: '#8a97a5' }).line(344, y + 8, 474 - i * 14, y, { once: 1, w: 2.4, c: '#8a97a5' }));
    // 屋角的蛛网
    [[560, 0], [612, 92], [640, 120], [520, 52]].forEach(q => p.line(640, 0, q[0], q[1], { once: 1, w: 2 }));
    [34, 64, 96].forEach(r => p.curve([[640 - r, 0], [640 - r * .84, r * .4], [640 - r * .34, r * .86], [640, r]], { once: 1, w: 2 }));
    // 台灯
    p.poly([[48, 90], [112, 90], [128, 134], [32, 134]], { fill: C.yellow }).line(80, 134, 80, 252).line(50, 254, 112, 254, { w: 4 });
    p.poly([[430, 112], [450, 111], [450, 160], [440, 150], [430, 160]], { fill: C.red }).star(210, 60).star(380, 66, 8, C.orange).star(560, 196, 8, C.green).line(28, 262, 612, 264, { w: 2 });
  },
  /** 电影:放映机与光束 */
  movie(p) {
    p.paper('#efeaf8');
    p.poly([[236, 176], [560, 64], [560, 254], [236, 196]], { fill: '#fdeeb5', w: 1.6, c: '#d9b64c' });
    p.rect(560, 52, 34, 214, { fill: C.white }).rect(110, 150, 126, 74, { fill: C.blue, w: 3 });
    [[138, 108, 40], [214, 116, 30]].forEach(([x, y, r]) => { p.oval(x, y, r, r, { fill: C.orange, w: 3 }).dot(x, y, 4); for (let k = 0; k < 4; k++) p.oval(x + Math.cos(k * 1.571 + .6) * r * .55, y + Math.sin(k * 1.571 + .6) * r * .55, r * .18, r * .18, { fill: C.white, once: 1, w: 2 }); });
    p.line(140, 224, 104, 282).line(206, 224, 242, 282).line(172, 224, 172, 284).face(172, 182, 1.2).star(330, 60).star(420, 292, 7, C.red).star(50, 70, 8, C.purple);
  },
  /** 音乐:五线谱与小提琴 */
  music(p) {
    p.paper('#eaf6f1');
    [90, 116, 142, 168, 194].forEach((y, i) => p.curve([[36, y + 10], [180, y - 8], [340, y + 6], [470, y - 4]], { once: 1, w: 2.2 }));
    [[110, 150, C.red], [180, 118, C.blue], [250, 160, C.orange], [330, 128, C.green], [400, 172, C.purple]].forEach(([x, y, c]) => p.oval(x, y, 13, 9, { fill: c }).line(x + 12, y, x + 12, y - 52).curve([[x + 12, y - 52], [x + 26, y - 42], [x + 28, y - 28]], { once: 1 }));
    p.curve([[540, 112], [506, 128], [508, 160], [522, 176], [498, 204], [506, 246], [540, 258], [574, 246], [582, 204], [558, 176], [572, 160], [574, 128]], { closed: 1, fill: C.brown, w: 3 });
    p.rect(534, 38, 12, 148, { fill: '#7a5238' }).oval(540, 32, 9, 9, { once: 1 }).line(524, 218, 556, 218, { w: 4 }).line(610, 70, 480, 268, { c: '#7a5238', w: 3 });
    p.star(60, 60).star(440, 60, 8, C.red).line(36, 280, 612, 282, { w: 2 });
  },
  /** 人物:远山、小路和背着行囊的旅人 */
  person(p) {
    p.paper('#fdf1e3');
    p.oval(500, 70, 26, 26, { fill: C.red });
    p.curve([[20, 206], [110, 96], [170, 150], [260, 66], [350, 164], [430, 112], [540, 196], [620, 170]], { w: 3 }).curve([[232, 98], [250, 108], [264, 96], [284, 106]], { once: 1 });
    p.curve([[330, 300], [400, 262], [330, 232], [380, 206], [360, 180]], { w: 2.6, c: '#c99a6b' });
    p.oval(186, 188, 17, 17, { fill: '#fbe0c4' }).poly([[152, 180], [222, 180], [187, 154]], { fill: C.yellow }).poly([[170, 206], [204, 206], [216, 264], [158, 264]], { fill: C.blue }).rect(138, 208, 26, 38, { fill: C.green });
    p.dot(181, 189, 2.4).dot(193, 189, 2.4).line(204, 216, 236, 232).line(238, 176, 236, 290, { c: '#8a5a34', w: 4 }).line(176, 264, 172, 290).line(198, 264, 204, 290).line(24, 294, 616, 292, { w: 2 });
    [[70, 280], [470, 282], [560, 270]].forEach(([x, y]) => p.line(x, y, x - 6, y - 16, { c: '#5fae6e', once: 1 }).line(x, y, x, y - 20, { c: '#5fae6e', once: 1 }).line(x, y, x + 7, y - 15, { c: '#5fae6e', once: 1 }));
  }
};

const dir = path.join(__dirname, '..', 'img', 'courses');
fs.mkdirSync(dir, { recursive: true });
Object.keys(SCENES).forEach((k, i) => {
  const p = Pen(1201 + i * 977); SCENES[k](p);
  fs.writeFileSync(path.join(dir, k + '.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">\n${p.out.join('\n')}\n</svg>\n`);
});
console.log('img/courses/ <- ' + Object.keys(SCENES).join(', '));
