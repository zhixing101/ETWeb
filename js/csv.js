/**
 * js/csv.js — CSV 解析 / 生成(RFC 4180:逗号分隔,双引号转义,字段内可含换行)
 */
(function () {
  function parse(text) {
    text = String(text || '').replace(/^﻿/, '');
    var rows = [], row = [], f = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
        else f += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(f); rows.push(row); row = []; f = '';
      } else f += c;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    return rows;
  }

  /** CSV 文本 → 对象数组;cols 为表结构,缺失的列补空字符串 */
  function toObjects(text, cols) {
    var rows = parse(text);
    if (!rows.length) return [];
    var head = rows[0].map(function (h) { return h.trim(); });
    return rows.slice(1).filter(function (r) { return r.length > 1 || r[0] !== ''; }).map(function (r) {
      var o = {};
      head.forEach(function (h, i) { o[h] = r[i] === undefined ? '' : r[i]; });
      (cols || []).forEach(function (c) { if (o[c] === undefined) o[c] = ''; });
      return o;
    });
  }

  function cell(v) {
    v = v === undefined || v === null ? '' : String(v);
    return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }

  /** 对象数组 → CSV 文本(首行为表头) */
  function stringify(objs, cols) {
    var lines = [cols.join(',')];
    objs.forEach(function (o) { lines.push(cols.map(function (c) { return cell(o[c]); }).join(',')); });
    return lines.join('\r\n') + '\r\n';
  }

  window.CSV = { parse: parse, toObjects: toObjects, stringify: stringify };
})();
