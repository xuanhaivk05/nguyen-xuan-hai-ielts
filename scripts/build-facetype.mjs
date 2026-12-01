import fs from 'node:fs/promises';
import path from 'node:path';
import opentype from 'opentype.js';

const FONT_URLS = [
  'https://raw.githubusercontent.com/tokotype/PlusJakartaSans/master/fonts/ttf/PlusJakartaSans-Bold.ttf',
  'https://cdn.jsdelivr.net/gh/tokotype/PlusJakartaSans@master/fonts/ttf/PlusJakartaSans-Bold.ttf',
];

const CHAR_SET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,!?-\'":;()/&%+#@';

function round(val) {
  return Math.round(val * 100) / 100;
}

function convertFontToFacetype(font) {
  const scale = (1000 * 100) / ((font.unitsPerEm || 2048) * 72);
  const glyphs = {};

  for (const ch of CHAR_SET) {
    const glyph = font.charToGlyph(ch);
    if (!glyph) continue;

    const token = {
      ha: Math.round((glyph.advanceWidth || 0) * scale),
      x_min: Math.round((glyph.xMin || 0) * scale),
      x_max: Math.round((glyph.xMax || 0) * scale),
      o: '',
    };

    const commands = glyph.path.commands || [];
    const parts = [];
    for (const cmd of commands) {
      const type = cmd.type === 'C' ? 'b' : cmd.type.toLowerCase();
      parts.push(type);
      if (cmd.x !== undefined && cmd.y !== undefined) {
        parts.push(String(round(cmd.x * scale)), String(round(cmd.y * scale)));
      }
      if (cmd.x1 !== undefined && cmd.y1 !== undefined) {
        parts.push(String(round(cmd.x1 * scale)), String(round(cmd.y1 * scale)));
      }
      if (cmd.x2 !== undefined && cmd.y2 !== undefined) {
        parts.push(String(round(cmd.x2 * scale)), String(round(cmd.y2 * scale)));
      }
    }
    token.o = parts.length > 0 ? `${parts.join(' ')} ` : '';
    glyphs[ch] = token;
  }

  return {
    glyphs,
    familyName: 'Plus Jakarta Sans',
    ascender: Math.round(font.ascender * scale),
    descender: Math.round(font.descender * scale),
    underlinePosition: Math.round((font.tables.post?.underlinePosition ?? -100) * scale),
    underlineThickness: Math.round((font.tables.post?.underlineThickness ?? 50) * scale),
    boundingBox: {
      yMin: Math.round((font.tables.head?.yMin ?? -300) * scale),
      xMin: Math.round((font.tables.head?.xMin ?? 0) * scale),
      yMax: Math.round((font.tables.head?.yMax ?? 1000) * scale),
      xMax: Math.round((font.tables.head?.xMax ?? 1000) * scale),
    },
    resolution: 1000,
    original_font_information: {
      full_font_name: 'Plus Jakarta Sans Bold',
      font_family_name: 'Plus Jakarta Sans',
      subfamily_name: 'Bold',
    },
    cssFontWeight: 'bold',
    cssFontStyle: 'normal',
  };
}

async function fetchBuffer(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const arr = await res.arrayBuffer();
  return arr;
}

async function main() {
  const outDir = path.resolve(process.cwd(), 'public/fonts');
  await fs.mkdir(outDir, { recursive: true });
  const ttfCache = path.join(outDir, 'PlusJakartaSans-Bold.ttf');
  let arrayBuffer;

  try {
    const existing = await fs.readFile(ttfCache);
    arrayBuffer = existing.buffer.slice(
      existing.byteOffset,
      existing.byteOffset + existing.byteLength,
    );
  } catch {
    for (const url of FONT_URLS) {
      try {
        arrayBuffer = await fetchBuffer(url);
        await fs.writeFile(ttfCache, Buffer.from(arrayBuffer));
        break;
      } catch (err) {
        console.warn(`Font download fallback (${url}):`, err.message);
      }
    }
  }

  if (!arrayBuffer) {
    throw new Error('Could not obtain PlusJakartaSans-Bold.ttf from remote sources.');
  }

  const font = opentype.parse(arrayBuffer);
  const facetypeJson = convertFontToFacetype(font);
  const outPath = path.join(outDir, 'PlusJakartaSans-Bold.typeface.json');
  await fs.writeFile(outPath, JSON.stringify(facetypeJson));
  console.log(`Generated ${outPath} with ${Object.keys(facetypeJson.glyphs).length} glyphs.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
