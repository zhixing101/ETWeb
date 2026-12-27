/**
 * tools/build-seed.js — 把 data/*.csv 打包成 js/seed.js(首次打开网站时的初始数据)
 * 用法(在 edu-travel 目录下):node tools/build-seed.js
 * 为什么需要它:双击 index.html(file://)时浏览器不允许 JS 读取同目录的 CSV 文件,
 * 所以把 CSV 文本内嵌进 seed.js;修改 data/*.csv 后重新运行一次即可。
 */
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'data');
const out = {};
const PRIVATE = ['trip_families.csv', 'trip_members.csv', 'trip_items.csv'];   // 家庭、联系人、成本:绝不打包进公开的网站
fs.readdirSync(dir).filter(f => f.endsWith('.csv') && !PRIVATE.includes(f)).sort().forEach(f => {
  out[f.replace(/\.csv$/, '')] = fs.readFileSync(path.join(dir, f), 'utf8').replace(/^﻿/, '');
});
const js = '/* 自动生成:node tools/build-seed.js(来源 data/*.csv)。请勿手动修改。 */\nwindow.SEED = ' + JSON.stringify(out, null, 1) + ';\n';
fs.writeFileSync(path.join(__dirname, '..', 'js', 'seed.js'), js);
console.log('js/seed.js <- ' + Object.keys(out).join(', '));
