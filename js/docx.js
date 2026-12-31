/**
 * js/docx.js — 在浏览器里生成 Word 文档(.docx),依赖 zip.js,离线可用
 *  Docx.build([块…]) → Blob;块的写法:
 *   { h: 1 | 2, text }            标题
 *   { p: '文字', mut: true }       段落(mut = 灰色小字)
 *   { head: [...], rows: [[...]], w: [列宽比例], num: [右对齐的列号], total: true }   表格(total = 最后一行加粗)
 *  .docx 就是一个 zip 包,打包在 zip.js。
 */
(function () {
  var W = 14570;   // A4 横向,左右边距 2 厘米,可用宽度(twip)
  function x(s) {
    return String(s === undefined || s === null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
      .replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }
  function run(text, pr) {
    return x(text).split('\n').map(function (l, i) { return '<w:r>' + (pr ? '<w:rPr>' + pr + '</w:rPr>' : '') + (i ? '<w:br/>' : '') + '<w:t xml:space="preserve">' + l + '</w:t></w:r>'; }).join('');
  }
  function para(text, ppr, rpr) { return '<w:p>' + (ppr ? '<w:pPr>' + ppr + '</w:pPr>' : '') + run(text, rpr) + '</w:p>'; }

  function table(b) {
    var sum = b.w.reduce(function (s, n) { return s + n; }, 0), ws = b.w.map(function (n) { return Math.round(W * n / sum); }), num = b.num || [];
    var line = function (n) { return '<w:' + n + ' w:val="single" w:sz="4" w:space="0" w:color="C9D2DD"/>'; };
    function row(cells, head, bold) {
      return '<w:tr><w:trPr><w:cantSplit/>' + (head ? '<w:tblHeader/>' : '') + '</w:trPr>' + ws.map(function (w, i) {
        return '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' + (head ? '<w:shd w:val="clear" w:color="auto" w:fill="E8EEF6"/>' : bold ? '<w:shd w:val="clear" w:color="auto" w:fill="F7F8FB"/>' : '') + '</w:tcPr>' +
          para(cells[i], '<w:spacing w:before="40" w:after="40"/>' + (num.indexOf(i) >= 0 ? '<w:jc w:val="right"/>' : ''), (head || bold ? '<w:b/>' : '') + '<w:sz w:val="18"/>') + '</w:tc>';
      }).join('') + '</w:tr>';
    }
    return '<w:tbl><w:tblPr><w:tblW w:w="' + W + '" w:type="dxa"/><w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(line).join('') + '</w:tblBorders><w:tblLayout w:type="fixed"/>' +
      '<w:tblCellMar><w:left w:w="90" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' + ws.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join('') + '</w:tblGrid>' +
      row(b.head, true) + b.rows.map(function (r, i) { return row(r, false, b.total && i === b.rows.length - 1); }).join('') + '</w:tbl>' + para('', '<w:spacing w:after="60"/>');
  }
  function block(b) {
    if (b.h) return para(b.text, '<w:pStyle w:val="Heading' + b.h + '"/>');
    if (b.rows) return table(b);
    return para(b.p, '', b.mut ? '<w:color w:val="6B7787"/><w:sz w:val="18"/>' : '');
  }

  var NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"', XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  function style(id, name, size, before) {
    return '<w:style w:type="paragraph" w:styleId="' + id + '"><w:name w:val="' + name + '"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="' + before + '" w:after="120"/><w:outlineLvl w:val="' + (id.slice(-1) - 1) +
      '"/></w:pPr><w:rPr><w:b/><w:color w:val="13253B"/><w:sz w:val="' + size + '"/></w:rPr></w:style>';
  }
  var FILES = {
    '[Content_Types].xml': XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>',
    '_rels/.rels': XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/_rels/document.xml.rels': XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
    'word/styles.xml': XML + '<w:styles ' + NS + '><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Microsoft YaHei" w:cs="Arial"/><w:sz w:val="21"/><w:lang w:val="en-US" w:eastAsia="zh-CN"/></w:rPr></w:rPrDefault>' +
      '<w:pPrDefault><w:pPr><w:spacing w:after="80"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
      style('Heading1', 'heading 1', 36, 0) + style('Heading2', 'heading 2', 26, 280) + '</w:styles>'
  };

  window.Docx = {
    build: function (blocks) {
      var files = {}; Object.keys(FILES).forEach(function (f) { files[f] = FILES[f]; });
      files['word/document.xml'] = XML + '<w:document ' + NS + '><w:body>' + blocks.map(block).join('') +
        '<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="1000" w:right="1134" w:bottom="1000" w:left="1134" w:header="500" w:footer="500" w:gutter="0"/></w:sectPr></w:body></w:document>';
      return Zip.build(files, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    }
  };
})();
