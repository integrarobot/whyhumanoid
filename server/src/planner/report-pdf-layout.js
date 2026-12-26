import { LineCapStyle, PDFDocument, PDFName, PDFString, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { reportLabel } from './report-labels-es.js';
import fontData from '#agente-report-fonts';
import { AGENTE_ICONS, AGENTE_LINK, AGENTE_STEPS, AGENTE_URL } from './agente-method.js';

const WIDTH = 595.28;
const HEIGHT = 841.89;
const MARGIN = 48;
const BODY = WIDTH - 2 * MARGIN;
const BOTTOM = 61;
const hex = (n) => rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
const palette = {
  ground: hex(0x0b0c0e), panel: hex(0x141618), line: hex(0x343638), text: hex(0xeae6dd),
  muted: hex(0xa8a9a3), amber: hex(0xf0a23b), green: hex(0xb5d69a),
};
const iconColors = { yellow: hex(0xffba5e), green: hex(0xb9fa69), white: palette.text };
const substitutions = { 'π': 'pi', '≥': '>=', '≤': '<=', '−': '-', '→': ' to ', '\u202f': ' ', '\u00a0': ' ', '\t': ' ' };

function drawMethodIcon(page, step, x, y, radius) {
  const scale = radius * 0.063;
  const borderColor = iconColors[step.colour];
  const stroke = { borderColor, borderWidth: 1.5 * scale };
  page.drawCircle({ x, y, size: radius, color: palette.ground, borderColor, borderWidth: 0.75 });
  const left = x - 12 * scale;
  const top = y + 12 * scale;
  for (const [type, shape] of AGENTE_ICONS[step.symbol]) {
    if (type === 'path') {
      page.drawSvgPath(shape.d, { x: left, y: top, scale, ...stroke, borderLineCap: LineCapStyle.Round });
    } else {
      page.drawEllipse({
        x: left + shape.cx * scale, y: top - shape.cy * scale,
        xScale: (shape.rx ?? shape.r) * scale, yScale: (shape.ry ?? shape.r) * scale, ...stroke,
      });
    }
  }
}

function annotate(page, x, y, width, height, destination) {
  const context = page.doc.context;
  page.node.addAnnot(context.register(context.obj({
    Type: 'Annot', Subtype: 'Link',
    Rect: [x, y, x + width, y + height], Border: [0, 0, 0],
    ...(typeof destination === 'string'
      ? { A: { S: 'URI', URI: PDFString.of(destination) } }
      : { Dest: [destination.page.ref, PDFName.of('XYZ'), null, destination.y, null] }),
  })));
}

function safeUrl(link) {
  try {
    const url = new URL(link);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch { /* Older releases may contain an unparseable reference. */ }
  return null;
}

export async function makeReportLayout({ date, releaseId, language }) {
  const document = await PDFDocument.create({ updateMetadata: false });
  document.registerFontkit(fontkit);
  document.setTitle('Why Humanoid? | AGENTE deployment diagnostic');
  document.setAuthor('Why Humanoid?');
  document.setCreationDate(new Date(`${date}T00:00:00Z`));
  const fonts = Object.fromEntries(await Promise.all(Object.entries(fontData).map(async ([name, data]) => [
    name, await document.embedFont(data, { subset: true }),
  ])));
  const glyphs = Object.fromEntries(Object.entries(fonts).map(([name, font]) => [name, new Set(font.getCharacterSet())]));
  const targets = [];
  let page, y, continuation;

  function clean(value, face) {
    return [...String(value ?? '').normalize('NFC')].map(c => glyphs[face].has(c.codePointAt(0)) ? c : substitutions[c] ?? '?').join('');
  }

  function wrap(value, face, size, width) {
    const rows = [];
    const measure = (str) => fonts[face].widthOfTextAtSize(str, size);
    for (const paragraph of String(value ?? '').trim().replace(/(\r?\n[ \t]*){3,}/g, '\n\n').split(/\r?\n/)) {
      let row = '';
      for (const word of clean(paragraph, face).trim().split(/\s+/)) {
        const next = row ? row + ' ' + word : word;
        if (measure(next) <= width) { row = next; continue; }
        if (row) rows.push(row);
        row = '';
        if (measure(word) <= width) { row = word; continue; }
        for (const char of word) {
          if (measure(row + char) > width && row) { rows.push(row); row = ''; }
          row += char;
        }
      }
      rows.push(row);
    }
    return rows;
  }

  function text(sheet, value, x, baseline, options = {}) {
    if(!options.raw)value=reportLabel(value,language);
    const { face = 'body', size = 11, color = palette.text } = options;
    if (value) sheet.drawText(clean(value, face), { x, y: baseline, size, font: fonts[face], color });
  }

  function rule(sheet, baseline, x = MARGIN, width = BODY) {
    sheet.drawLine({ start: { x, y: baseline }, end: { x: x + width, y: baseline }, color: palette.line, thickness: 0.6 });
  }

  function sheet({ cover = false, at, header = 'CUSTOM REPORT  /  AGENTE' } = {}) {
    const p = at == null ? document.addPage([WIDTH, HEIGHT]) : document.insertPage(at, [WIDTH, HEIGHT]);
    p.drawRectangle({ x: 0, y: 0, width: WIDTH, height: HEIGHT, color: palette.ground });
    p.drawRectangle({ x: 0, y: 0, width: cover ? 7 : 3, height: HEIGHT, color: palette.amber });
    text(p, 'WHY HUMANOID?', MARGIN, 798, { face: 'mono', size: 12, color: palette.amber });
    text(p, header, 343, 798, { face: 'mono', size: 9, color: palette.muted });
    rule(p, 781);
    return p;
  }

  function nextPage(continued = false) {
    page = sheet();
    y = 754;
    if (continued && continuation) {
      text(page, `AGENTE  /  ${continuation.toUpperCase()}  /  CONTINUED`, MARGIN, y, { face: 'mono', size: 9, color: palette.amber });
      y -= 25;
    }
  }

  function ensure(height) {
    if (y - height < BOTTOM) nextPage(true);
  }

  function flow(rows, options = {}) {
    const { x = MARGIN, leading = 15, link, ...style } = options;
    for (const row of rows) {
      ensure(leading);
      text(page, row, x, y, style);
      if (link && row) annotate(page, x, y - 2, fonts[style.face ?? 'body'].widthOfTextAtSize(row, style.size ?? 11), leading, link);
      y -= leading;
    }
  }

  function listEntry(label, value, options = {}) {
    const headings = label ? wrap(label, 'strong', 10.5, BODY - 10) : [];
    const body = wrap(value, 'body', 11, BODY - 10);
    ensure(headings.length * 14 + Math.min(body.length, 2) * 15 + 8);
    if (headings.length) flow(headings, { leading: 14, face: 'strong', size: 10.5, color: palette.amber,raw:options.raw });
    flow(body,options);
    y -= 9;
  }

  function drawCallout({ label, text: value, raw = false }) {
    const body = wrap(value, 'body', 11, BODY - 32);
    let offset = 0;
    while (offset < body.length) {
      ensure(61);
      const take = Math.min(body.length - offset, Math.floor((y - BOTTOM - 34) / 15));
      const height = take * 15 + 34;
      page.drawRectangle({ x: MARGIN, y: y - height + 12, width: BODY, height, color: palette.panel });
      page.drawRectangle({ x: MARGIN, y: y - height + 12, width: 3, height, color: palette.green });
      text(page, offset ? label + ' (continued)' : label, MARGIN + 16, y - 6, { face: 'strong', size: 10.5, color: palette.green, raw });
      for (let i = 0; i < take; i++) text(page, body[offset + i], MARGIN + 16, y - 25 - i * 15,{raw});
      offset += take;
      y -= height + 7;
    }
  }

  function drawBars(bars) {
    if (bars.length < 2) return;
    const max = Math.max(...bars.map(bar => bar.value));
    if (max <= 0) return;
    for (const bar of bars) {
      const rows = wrap(bar.label, 'strong', 9.5, BODY - 125);
      ensure(rows.length * 13 + 19);
      const amountWidth = fonts.mono.widthOfTextAtSize(bar.display, 10);
      text(page, bar.display, WIDTH - MARGIN - amountWidth, y, { face: 'mono', size: 10, color: palette.amber });
      flow(rows, { face: 'strong', size: 9.5, leading: 13 });
      page.drawRectangle({ x: MARGIN, y: y - 3, width: BODY, height: 6, color: palette.line });
      if (bar.value > 0) {
        page.drawRectangle({ x: MARGIN, y: y - 3, width: BODY * bar.value / max, height: 6, color: bar.reference ? palette.green : palette.amber });
      }
      y -= 18;
    }
    y -= 8;
  }

  function drawTable({ headers, rows, widths }) {
    const columns = widths.map(fraction => fraction * BODY);
    const header = headers.map((cell, i) => wrap(cell, 'strong', 9.5, columns[i] - 18));
    const headerHeight = Math.max(...header.map(row => row.length)) * 13 + 13;
    const minRow = 28;
    ensure(headerHeight + minRow);
    function cells(row, n, shaded, face, size, color) {
      const rowHeight = n * 13 + 13;
      if (shaded) page.drawRectangle({ x: MARGIN, y: y - rowHeight + 10, width: BODY, height: rowHeight, color: palette.panel });
      let x = MARGIN + 9;
      for (const [i, values] of row.entries()) {
        for (const [j, value] of values.entries()) text(page, value, x, y - 4 - 13 * j, { face, size, color });
        x += columns[i];
      }
      y -= rowHeight;
      rule(page, y + 10);
    }
    const headings = () => cells(header, (headerHeight - 13) / 13, true, 'strong', 9.5, palette.amber);
    headings();
    for (const [i, row] of rows.entries()) {
      const wrapped = row.map((cell, column) => wrap(cell, 'body', 10, columns[column] - 18));
      const count = Math.max(...wrapped.map(cell => cell.length));
      for (let offset = 0; offset < count;) {
        if (y - minRow < BOTTOM) { nextPage(true); headings(); }
        const take = Math.min(count - offset, Math.floor((y - BOTTOM - 13) / 13));
        cells(wrapped.map(cell => cell.slice(offset, offset + take)), take, i % 2 === 0, 'body', 10, palette.text);
        offset += take;
      }
    }
    y -= 18;
  }

  function cover({ title, audience, decision, company, approvedRevision, caseRevision, caseId }) {
    const p = sheet({ cover: true });
    const display = (value, x, baseline, face, size, leading, width, color) => {
      for (const row of wrap(value, face, size, width)) {
        text(p, row, x, baseline, { face, size, color });
        baseline -= leading;
      }
      return baseline;
    };
    text(p, 'DEPLOYMENT PLANNER   /   PRIVATE REPORT', MARGIN, 737, { face: 'mono', size: 10, color: palette.amber });
    let cursor = display(title, MARGIN, 674, 'serif', 58, 60, BODY - 12, palette.text) - 6;
    if (company) cursor = display(company.replace(/\s+/g, ' '), MARGIN, cursor, 'strong', 15, 20, BODY, palette.text) - 4;
    cursor = display(audience, MARGIN, cursor, 'body', 13, 19, BODY, palette.muted) - 17;
    p.drawRectangle({ x: MARGIN, y: cursor - 58, width: BODY, height: 67, color: palette.panel });
    p.drawRectangle({ x: MARGIN, y: cursor - 58, width: 3, height: 67, color: palette.green });
    text(p, 'RECOMMENDATION', MARGIN + 16, cursor - 11, { face: 'mono', size: 9, color: palette.green });
    text(p, decision, MARGIN + 16, cursor - 38, { face: 'serif', size: 25 });
    const meta = [
      ['REPORT DATE', date], ['RELEASE', releaseId], ['APPROVED REQUEST REVISION', approvedRevision],
      ['APPROVED CASE REVISION', caseRevision],
    ].filter(([, value]) => value != null);
    cursor -= 92;
    for (const [label, value] of meta) {
      text(p, label, MARGIN, cursor, { face: 'mono', size: 9, color: palette.muted });
      text(p, String(value), MARGIN + 169, cursor, { face: 'mono', size: 9 });
      cursor -= 20;
    }
    text(p, 'AGENTE  /  THE DEPLOYMENT METHOD', MARGIN, 205, { face: 'mono', size: 9.5, color: palette.amber });
    for (const [i, step] of AGENTE_STEPS.entries()) {
      const x = MARGIN + (i % 3) * BODY / 3;
      const center = 173 - Math.floor(i / 3) * 35;
      drawMethodIcon(p, step, x + 11, center, 11);
      text(p, step.title, x + 30, center - 4, { face: 'strong', size: 10 });
    }
    for (const [label, url, x] of [
      [AGENTE_LINK, AGENTE_URL, MARGIN],
      ...(caseId ? [['Open the private Planner case', `https://whyhumanoid.com/app/#planner/${encodeURIComponent(caseId)}/diagnostic`, MARGIN + BODY / 2]] : []),
    ]) {
      text(p, label, x, 94, { face: 'strong', size: 11, color: palette.amber });
      annotate(p, x, 91, fonts.strong.widthOfTextAtSize(label, 11), 16, url);
    }
  }

  function chapter({ step, title, items, fresh }) {
    const heading = wrap(title, 'serif', 34, BODY);
    const space = 46 + heading.length * 39 + 70;
    if (!page || fresh || y - space < BOTTOM) nextPage();
    else y -= 16;
    const method = AGENTE_STEPS[step];
    continuation = method.title;
    targets.push({ title, page, method, y: Math.min(y + 22, HEIGHT) });
    drawMethodIcon(page, method, MARGIN + 9, y + 2, 9);
    text(page, `${String(targets.length).padStart(2, '0')}  /  ${method.title.toUpperCase()}`, MARGIN + 27, y, { face: 'mono', size: 9, color: palette.amber });
    y -= 41;
    flow(heading, { face: 'serif', size: 34, leading: 39 });
    rule(page, y + 12);
    y -= 12;
    for (const item of items) {
      if (Array.isArray(item)) listEntry(...item);
      else if (item.rows) drawTable(item);
      else if (item.text) drawCallout(item);
      else if (item.bars) drawBars(item.bars);
      else if (item.privateLink) {
        const url = safeUrl(item.privateLink.url);
        if (!url) continue;
        ensure(40);
        flow(wrap(item.privateLink.label, 'strong', 11, BODY), { face: 'strong', size: 11, color: palette.amber, link: url });
        flow(wrap(url, 'body', 9.5, BODY), { size: 9.5, color: palette.green, link: url });
        y -= 10;
      }
      else if (item.links?.length) {
        const urls = item.links.map(safeUrl).filter(Boolean);
        if (!urls.length) continue;
        ensure(36);
        flow(['Sources'], { face: 'strong', size: 10.5, color: palette.amber });
        for (const url of urls) flow(wrap(url, 'body', 10, BODY), { size: 10, color: palette.green, link: url });
        y -= 10;
      }
    }
  }

  function addContents() {
    // Balance the columns and pages so a single additional chapter never creates a mostly empty index page.
    const indexPages = Math.ceil(targets.length / 22);
    const perPage = Math.ceil(targets.length / indexPages);
    const perColumn = Math.ceil(perPage / 2);
    const pageNumbers = new Map(document.getPages().map((p, index) => [p, index + 1 + indexPages]));
    for (let index = 0; index < indexPages; index++) {
      const p = sheet({ at: index + 1, header: 'AGENTE  /  REPORT CONTENTS' });
      text(p, index ? 'Contents continued' : 'Contents', MARGIN, 716, { face: 'serif', size: 51 });
      const columnWidth = (BODY - 28) / 2;
      for (const [i, target] of targets.slice(index * perPage, (index + 1) * perPage).entries()) {
        const x = MARGIN + Math.floor(i / perColumn) * (columnWidth + 28);
        const row = 660 - i % perColumn * 53;
        const id = String(index * perPage + i + 1).padStart(2, '0');
        const pageNumber = String(pageNumbers.get(target.page)).padStart(2, '0');
        text(p, `${id}  /  ${target.method.title.toUpperCase()}`, x, row, { face: 'mono', size: 8, color: palette.amber });
        text(p, pageNumber, x + columnWidth - 19, row, { face: 'mono', size: 8, color: palette.muted });
        const title = wrap(target.title, 'strong', 10.5, columnWidth - 7);
        const last = title.length > 2 ? title[1].slice(0, -3) + '...' : title[1];
        text(p, title[0], x, row - 17, { face: 'strong', size: 10.5 });
        text(p, last, x, row - 30, { face: 'strong', size: 10.5 });
        rule(p, row - 39, x, columnWidth);
        annotate(p, x, row - 38, columnWidth, 47, target);
      }
    }
  }

  async function save() {
    addContents();
    for (const [i, p] of document.getPages().entries()) {
      rule(p, 49);
      text(p, 'WHY HUMANOID?  /  PRIVATE DEPLOYMENT DIAGNOSTIC', MARGIN, 31, { face: 'mono', size: 8, color: palette.muted });
      text(p, `${String(i + 1).padStart(2, '0')} / ${String(document.getPageCount()).padStart(2, '0')}`, WIDTH - MARGIN - 45, 31, { face: 'mono', size: 8, color: palette.muted });
    }
    return document.save();
  }

  return { cover, chapter, save };
}
