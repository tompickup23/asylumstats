/**
 * Stream the rows of an OpenDocument spreadsheet without loading it whole.
 *
 * The Cabinet Office grants registers are 26 to 33 MB compressed and several hundred MB of
 * content.xml once inflated, which is more than a whole-file reader (xlsx) can hold. This
 * reads the ZIP central directory, inflates content.xml as a stream with node:zlib, and
 * tokenises the XML as it arrives. No dependency beyond Node.
 *
 *   for await (const { sheet, cells } of odsRows(file)) { ... }
 *
 * Cell values: numbers (float, currency, percentage) are the stored office:value, so
 * "£474,750" displayed is "474750" here; dates are office:date-value; anything else is the
 * cell's text, paragraphs joined by a space. Comments on cells are ignored.
 */

import { openSync, readSync, fstatSync, closeSync, createReadStream } from "node:fs";
import { createInflateRaw } from "node:zlib";

const MAX_COLUMNS = 512;

function findEntry(file, wanted) {
  const fd = openSync(file, "r");
  try {
    const size = fstatSync(fd).size;
    const tailLength = Math.min(size, 65_557);
    const tail = Buffer.alloc(tailLength);
    readSync(fd, tail, 0, tailLength, size - tailLength);
    let eocd = -1;
    for (let i = tailLength - 22; i >= 0; i -= 1) {
      if (tail.readUInt32LE(i) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) throw new Error(`${file}: no ZIP end of central directory record`);
    const count = tail.readUInt16LE(eocd + 10);
    const cdSize = tail.readUInt32LE(eocd + 12);
    const cdOffset = tail.readUInt32LE(eocd + 16);
    const cd = Buffer.alloc(cdSize);
    readSync(fd, cd, 0, cdSize, cdOffset);
    let p = 0;
    for (let i = 0; i < count; i += 1) {
      if (cd.readUInt32LE(p) !== 0x02014b50) throw new Error(`${file}: bad central directory entry`);
      const method = cd.readUInt16LE(p + 10);
      const compressedSize = cd.readUInt32LE(p + 20);
      const nameLength = cd.readUInt16LE(p + 28);
      const extraLength = cd.readUInt16LE(p + 30);
      const commentLength = cd.readUInt16LE(p + 32);
      const localOffset = cd.readUInt32LE(p + 42);
      const name = cd.toString("utf8", p + 46, p + 46 + nameLength);
      p += 46 + nameLength + extraLength + commentLength;
      if (name !== wanted) continue;
      const local = Buffer.alloc(30);
      readSync(fd, local, 0, 30, localOffset);
      if (local.readUInt32LE(0) !== 0x04034b50) throw new Error(`${file}: bad local header for ${wanted}`);
      const dataStart = localOffset + 30 + local.readUInt16LE(26) + local.readUInt16LE(28);
      return { method, compressedSize, dataStart };
    }
    throw new Error(`${file}: no ${wanted} in the archive`);
  } finally {
    closeSync(fd);
  }
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

export function decodeEntities(text) {
  if (!text.includes("&")) return text;
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body) => {
    if (body[0] === "#") {
      const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return String.fromCodePoint(code);
    }
    return ENTITIES[body] ?? whole;
  });
}

function attr(tag, name) {
  const at = tag.indexOf(` ${name}="`);
  if (at < 0) return null;
  const start = at + name.length + 3;
  return decodeEntities(tag.slice(start, tag.indexOf('"', start)));
}

/** Async generator of { sheet, cells } for every non-empty row of every sheet. */
export async function* odsRows(file) {
  const entry = findEntry(file, "content.xml");
  let stream = createReadStream(file, { start: entry.dataStart, end: entry.dataStart + entry.compressedSize - 1 });
  if (entry.method === 8) stream = stream.pipe(createInflateRaw());
  else if (entry.method !== 0) throw new Error(`${file}: content.xml uses ZIP method ${entry.method}`);
  stream.setEncoding("utf8");

  let buffer = "";
  let sheet = null;
  let row = null;
  let rowRepeat = 1;
  let cell = null; // { value, repeat, text: [], paragraph: null }
  let annotationDepth = 0;

  const closeCell = () => {
    let value = cell.value;
    if (value === null) value = cell.paragraphs.join(" ");
    const repeat = Math.min(cell.repeat, MAX_COLUMNS - row.length);
    for (let i = 0; i < repeat; i += 1) row.push(value);
    cell = null;
  };

  for await (const chunk of stream) {
    buffer += chunk;
    let pos = 0;
    while (true) {
      const lt = buffer.indexOf("<", pos);
      if (lt < 0) {
        // Text with no tag after it yet: keep it for the next chunk.
        break;
      }
      if (lt > pos && cell && cell.paragraph !== null && annotationDepth === 0) {
        cell.paragraph += decodeEntities(buffer.slice(pos, lt));
      }
      const gt = buffer.indexOf(">", lt);
      if (gt < 0) {
        pos = lt;
        break;
      }
      const tag = buffer.slice(lt + 1, gt);
      pos = gt + 1;
      const closing = tag[0] === "/";
      const selfClosing = tag[tag.length - 1] === "/";
      const nameEnd = tag.search(/[\s/>]|$/);
      const name = closing ? tag.slice(1).trim() : tag.slice(0, nameEnd === 0 ? tag.length : nameEnd);

      if (name === "office:annotation") {
        if (closing) annotationDepth -= 1;
        else if (!selfClosing) annotationDepth += 1;
        continue;
      }
      if (annotationDepth > 0) continue;

      if (name === "table:table") {
        if (closing) sheet = null;
        else sheet = attr(tag, "table:name");
      } else if (name === "table:table-row") {
        if (closing) {
          while (row.length && row[row.length - 1] === "") row.pop();
          if (row.length) {
            for (let i = 0; i < rowRepeat; i += 1) yield { sheet, cells: row };
          }
          row = null;
        } else {
          row = [];
          rowRepeat = Number(attr(tag, "table:number-rows-repeated") ?? 1);
          if (selfClosing) row = null;
        }
      } else if (name === "table:table-cell" || name === "table:covered-table-cell") {
        if (closing) {
          if (cell) closeCell();
        } else if (row) {
          const type = attr(tag, "office:value-type");
          let value = null;
          if (type === "float" || type === "currency" || type === "percentage") value = attr(tag, "office:value");
          else if (type === "date") value = attr(tag, "office:date-value");
          cell = { value, repeat: Number(attr(tag, "table:number-columns-repeated") ?? 1), paragraphs: [], paragraph: null };
          if (selfClosing) closeCell();
        }
      } else if (cell) {
        if (name === "text:p" || name === "text:h") {
          if (closing) {
            cell.paragraphs.push(cell.paragraph ?? "");
            cell.paragraph = null;
          } else if (selfClosing) {
            cell.paragraphs.push("");
          } else {
            cell.paragraph = "";
          }
        } else if (cell.paragraph !== null && !closing) {
          if (name === "text:s") cell.paragraph += " ".repeat(Number(attr(tag, "text:c") ?? 1));
          else if (name === "text:tab") cell.paragraph += "\t";
          else if (name === "text:line-break") cell.paragraph += "\n";
        }
      }
    }
    buffer = buffer.slice(pos);
  }
}
