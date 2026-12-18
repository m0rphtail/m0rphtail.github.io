/**
 * Shared OG-card renderer: every page's social share image is generated at
 * build time from its title, in the site's dither style.
 *
 * Composition (1200×630) — "floating label":
 *   full bleed   — the homepage lighthouse painting, Floyd–Steinberg
 *                  dithered to two tones and tinted with the palette below
 *   bottom left  — a paper label card holding the site label, fitted title
 *                  and byline
 *
 * The dither plate is computed once per build from the hero image, so the
 * card follows the artwork if it is ever replaced.
 */
import path from "node:path";
import process from "node:process";
import satori from "satori";
import sharp from "sharp";
import { fontData, experimental_getFontFileURL } from "astro:assets";
import { getFontPathByWeight } from "@/utils/getFontPathByWeight";
import {
  LITERATA_700,
  LITERATA_800,
  LITERATA_EXTRAS,
} from "@/utils/ogFontMetrics";

const WIDTH = 1200;
const HEIGHT = 630;
const CROP_TOP = 130;

/** Label card geometry (bottom-left, over the artwork). */
const CARD = { x: 56, y: 388, width: 720, height: 196, pad: 28, border: 3 };
const TEXT_WIDTH = CARD.width - CARD.pad * 2 - CARD.border * 2;

const HERO_SOURCE = "src/assets/images/home/seascape-with-lighthouse.webp";

type Theme = {
  background: string;
  title: string;
  eyebrow: string;
  byline: string;
  /** Colour for the bright parts of the painting. */
  lightPixel: string;
  /** Colour for the dark parts of the painting. */
  darkPixel: string;
  titleWeight: 700 | 800;
};

const PAPER: Theme = {
  background: "#f9f5ee",
  title: "#2f2f2f",
  eyebrow: "#006cac",
  byline: "#5c6b7d",
  lightPixel: "#f9f5ee",
  darkPixel: "#2f2f2f",
  titleWeight: 800,
};

const THEME: Theme = PAPER;

const EYEBROW = "KCHITNIS.COM";

/* ------------------------------------------------------------------ */
/* Dither plate                                                        */
/* ------------------------------------------------------------------ */

function hexToRgb(hex: string): [number, number, number] {
  const value = parseInt(hex.replace("#", ""), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** Floyd–Steinberg 1-bit dither. Returns 1 for light pixels, 0 for dark. */
function floydSteinberg(pixels: Uint8Array, width: number, height: number) {
  const buffer = Float32Array.from(pixels);
  const bits = new Uint8Array(width * height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      const value = buffer[index];
      const quantized = value > 127.5 ? 255 : 0;
      bits[index] = quantized === 255 ? 1 : 0;

      const error = value - quantized;
      if (x + 1 < width) buffer[index + 1] += (error * 7) / 16;
      if (y + 1 < height) {
        if (x > 0) buffer[index + width - 1] += (error * 3) / 16;
        buffer[index + width] += (error * 5) / 16;
        if (x + 1 < width) buffer[index + width + 1] += (error * 1) / 16;
      }
    }
  }

  return bits;
}

/**
 * The hero painting, cropped to the card frame, dithered and colourised,
 * returned as a data URL covering the full card.
 */
async function buildPlate(theme: Theme): Promise<string> {
  const source = path.join(process.cwd(), HERO_SOURCE);
  const frame = await sharp(source)
    .resize(WIDTH, 816, { fit: "fill" })
    .greyscale()
    .toBuffer();

  const { data, info } = await sharp(frame)
    .extract({ left: 0, top: CROP_TOP, width: WIDTH, height: HEIGHT })
    .normalise({ lower: 1, upper: 99 })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });

  if (info.channels !== 1) {
    throw new Error(
      `OG card: dither source must be single-channel, got ${info.channels}`
    );
  }

  const bits = floydSteinberg(data, info.width, info.height);
  const light = hexToRgb(theme.lightPixel);
  const dark = hexToRgb(theme.darkPixel);

  const rgb = Buffer.alloc(WIDTH * HEIGHT * 3);
  for (let i = 0; i < WIDTH * HEIGHT; i++) {
    const rgbColor = bits[i] ? light : dark;
    const offset = i * 3;
    rgb[offset] = rgbColor[0];
    rgb[offset + 1] = rgbColor[1];
    rgb[offset + 2] = rgbColor[2];
  }

  const png = await sharp(rgb, {
    raw: { width: WIDTH, height: HEIGHT, channels: 3 },
  })
    .png()
    .toBuffer();

  return `data:image/png;base64,${png.toString("base64")}`;
}

let platePromise: Promise<string> | undefined;

function getPlate(theme: Theme): Promise<string> {
  if (!platePromise) platePromise = buildPlate(theme);
  return platePromise;
}

/* ------------------------------------------------------------------ */
/* Fonts                                                               */
/* ------------------------------------------------------------------ */

type OgFont = {
  name: string;
  data: ArrayBuffer;
  weight: 500 | 700 | 800;
  style: "normal";
};

let fontsPromise: Promise<OgFont[]> | undefined;

function getFonts(url: URL): Promise<OgFont[]> {
  if (!fontsPromise) {
    fontsPromise = (async () => {
      const fonts = fontData["--font-google-sans-code"];
      const weights = [500, 700, 800] as const;

      return Promise.all(
        weights.map(async weight => {
          const fontPath = getFontPathByWeight(fonts, weight);
          if (!fontPath) {
            throw new Error(`OG card: Literata ${weight} is missing`);
          }
          const response = await fetch(
            experimental_getFontFileURL(fontPath, url)
          );
          return {
            name: "Literata",
            data: await response.arrayBuffer(),
            weight,
            style: "normal" as const,
          };
        })
      );
    })();
  }

  return fontsPromise;
}

/* ------------------------------------------------------------------ */
/* Title layout                                                        */
/* ------------------------------------------------------------------ */

function glyphWidth(ch: string, weight: 700 | 800): number {
  const code = ch.charCodeAt(0);
  if (code >= 32 && code <= 126) {
    const table = weight === 800 ? LITERATA_800 : LITERATA_700;
    return table[code - 32] ?? 0.55;
  }
  return LITERATA_EXTRAS[ch] ?? 0.55;
}

function measureText(text: string, size: number, weight: 700 | 800): number {
  let total = 0;
  for (const ch of text) total += glyphWidth(ch, weight);
  return total * size;
}

function wrapTitle(title: string, size: number, weight: 700 | 800): string[] {
  const lines: string[] = [];
  let line = "";

  for (const word of title.trim().split(/\s+/)) {
    const candidate = line ? `${line} ${word}` : word;
    if (!line || measureText(candidate, size, weight) <= TEXT_WIDTH) {
      line = candidate;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);

  return lines;
}

const TITLE_SIZES = [72, 66, 60, 54, 48, 44, 40, 36, 32, 28, 24];
const LINE_HEIGHT_RATIO = 1.08;
const MAX_LINES = 2;
const MAX_BLOCK_HEIGHT = 104;

function fitTitle(title: string, weight: 700 | 800) {
  for (const size of TITLE_SIZES) {
    const lines = wrapTitle(title, size, weight);
    const lineHeight = Math.round(size * LINE_HEIGHT_RATIO);
    const fitsWidth = lines.every(
      line => measureText(line, size, weight) <= TEXT_WIDTH
    );
    if (
      fitsWidth &&
      lines.length <= MAX_LINES &&
      lines.length * lineHeight <= MAX_BLOCK_HEIGHT
    ) {
      return { size, lineHeight, lines };
    }
  }

  const size = TITLE_SIZES[TITLE_SIZES.length - 1];
  const lineHeight = Math.round(size * LINE_HEIGHT_RATIO);
  return {
    size,
    lineHeight,
    lines: wrapTitle(title, size, weight).slice(0, MAX_LINES),
  };
}

/* ------------------------------------------------------------------ */
/* Card                                                                */
/* ------------------------------------------------------------------ */

export type OgCardOptions = {
  title: string;
  byline?: string;
};

export async function renderOgCard(
  { title, byline = "Kshitij Chitnis" }: OgCardOptions,
  url: URL
): Promise<Response> {
  const theme = THEME;
  const [plate, fonts] = await Promise.all([getPlate(theme), getFonts(url)]);

  const { size, lineHeight, lines } = fitTitle(title, theme.titleWeight);
  const blockHeight = lines.length * lineHeight;
  const areaTop = 436;
  const areaBottom = 540;
  const titleTop = Math.round(
    areaTop + (areaBottom - areaTop - blockHeight) / 2
  );

  const eyebrowWidth =
    measureText(EYEBROW, 16, 700) + 3.4 * (EYEBROW.length - 1);

  const svg = await satori(
    {
      type: "div",
      props: {
        style: {
          position: "relative",
          display: "flex",
          width: WIDTH,
          height: HEIGHT,
          background: theme.background,
        },
        children: [
          {
            type: "img",
            props: {
              src: plate,
              width: WIDTH,
              height: HEIGHT,
              style: {
                position: "absolute",
                top: 0,
                left: 0,
                width: WIDTH,
                height: HEIGHT,
              },
            },
          },
          {
            type: "div",
            props: {
              style: {
                position: "absolute",
                left: CARD.x,
                top: CARD.y,
                width: CARD.width,
                height: CARD.height,
                boxSizing: "border-box",
                background: theme.background,
                border: `${CARD.border}px solid ${theme.title}`,
              },
            },
          },
          {
            type: "div",
            props: {
              style: {
                position: "absolute",
                top: CARD.y + 20,
                left: CARD.x + CARD.pad,
                width: Math.ceil(eyebrowWidth) + 2,
                fontSize: 16,
                fontWeight: 700,
                letterSpacing: 3.4,
                color: theme.eyebrow,
                whiteSpace: "nowrap",
              },
              children: EYEBROW,
            },
          },
          {
            type: "div",
            props: {
              style: {
                position: "absolute",
                left: CARD.x + CARD.pad,
                top: titleTop,
                display: "flex",
                flexDirection: "column",
                width: TEXT_WIDTH,
              },
              children: lines.map(line => ({
                type: "div",
                props: {
                  style: {
                    fontSize: size,
                    fontWeight: theme.titleWeight,
                    lineHeight: `${lineHeight}px`,
                    color: theme.title,
                    whiteSpace: "nowrap",
                  },
                  children: line,
                },
              })),
            },
          },
          {
            type: "div",
            props: {
              style: {
                position: "absolute",
                left: CARD.x + CARD.pad,
                top: 544,
                fontSize: 20,
                fontWeight: 500,
                color: theme.byline,
                whiteSpace: "nowrap",
              },
              children: byline,
            },
          },
        ],
      },
    },
    {
      width: WIDTH,
      height: HEIGHT,
      embedFont: true,
      fonts,
    }
  );

  const png = await sharp(Buffer.from(svg)).png().toBuffer();

  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png" },
  });
}
