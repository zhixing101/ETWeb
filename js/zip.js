/**
 * js/zip.js — 打包和读取 zip,不依赖任何库,离线可用
 *  Zip.build({ 文件名: 文字 }, 类型) → Blob(只存储不压缩;Word 的 .docx 也是这样打包的)
 *  Zip.read(file) → Promise<{ 文件名: 文字 }>(自己打的包,和电脑重新压缩过的包都能读)
 *  Zip.stamp() → "20261231-153012",用在备份文件名的结尾
 */
(function () {
  var CRC = [];
  for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; }
  function crc32(u) { var r = 0xFFFFFFFF; for (var i = 0; i < u.length; i++) r = CRC[(r ^ u[i]) & 255] ^ (r >>> 8); return (r ^ 0xFFFFFFFF) >>> 0; }
  function bytes(list) {   // [[数值, 字节数]…] → 小端字节
    var out = []; list.forEach(function (p) { for (var i = 0; i < p[1]; i++) out.push((p[0] >>> (8 * i)) & 255); }); return new Uint8Array(out);
  }
  async function inflate(u) {
    if (!window.DecompressionStream) throw new Error('这个浏览器不能解压,请先在电脑上解压,再选里面的 CSV');
    return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  }
  window.Zip = {
    build: function (files, type) {
      var enc = new TextEncoder(), parts = [], dir = [], pos = 0, size = 0, names = Object.keys(files), d = new Date();
      var time = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, date = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate();
      names.forEach(function (name) {
        var nm = enc.encode(name), b = enc.encode(files[name]);
        var meta = [[20, 2], [0x0800, 2], [0, 2], [time, 2], [date, 2], [crc32(b), 4], [b.length, 4], [b.length, 4], [nm.length, 2], [0, 2]];
        var local = bytes([[0x04034b50, 4]].concat(meta)), central = bytes([[0x02014b50, 4], [20, 2]].concat(meta, [[0, 2], [0, 2], [0, 2], [0, 4], [pos, 4]]));
        parts.push(local, nm, b); dir.push(central, nm);
        pos += local.length + nm.length + b.length; size += central.length + nm.length;
      });
      return new Blob(parts.concat(dir, [bytes([[0x06054b50, 4], [0, 2], [0, 2], [names.length, 2], [names.length, 2], [size, 4], [pos, 4], [0, 2]])]), { type: type || 'application/zip' });
    },
    read: async function (file) {
      var u = new Uint8Array(await file.arrayBuffer()), v = new DataView(u.buffer), dec = new TextDecoder(), out = {}, end = u.length - 22;
      while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
      if (end < 0) throw new Error('这个 zip 打不开,可能没有下载完整');
      for (var i = v.getUint16(end + 10, true), p = v.getUint32(end + 16, true); i > 0; i--) {
        if (v.getUint32(p, true) !== 0x02014b50) throw new Error('这个 zip 打不开,可能没有下载完整');
        var way = v.getUint16(p + 10, true), len = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), name = dec.decode(u.subarray(p + 46, p + 46 + nl));
        var from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = u.subarray(from, from + len);
        if (way !== 0 && way !== 8) throw new Error('不支持这个 zip 的压缩方式');
        if (!/\/$/.test(name)) { var body = way ? await inflate(raw) : raw; if (crc32(body) !== v.getUint32(p + 16, true)) throw new Error('这个 zip 里的 ' + name + ' 已损坏'); out[name] = dec.decode(body); }
        p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
      }
      return out;
    },
    stamp: function () { return Store.ts(new Date()).replace(/[-:]/g, '').replace(' ', '-'); }
  };
})();
