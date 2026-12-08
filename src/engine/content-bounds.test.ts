import { describe, expect, it } from "vitest";
import { findContentBounds, mainSpan, type GrayImage } from "./content-bounds";

const WHITE = 255;
const BLACK = 0;

function blank(width: number, height: number): GrayImage {
  return { pixels: new Uint8Array(width * height).fill(WHITE), width, height };
}

function fill(img: GrayImage, x0: number, y0: number, x1: number, y1: number, value = BLACK): void {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) img.pixels[y * img.width + x] = value;
}

/** Text-like content: short dark lines with gaps. */
function text(img: GrayImage, x0: number, y0: number, x1: number, y1: number): void {
  for (let y = y0; y < y1; y += 6) fill(img, x0, y, x1, y + 3);
}

describe("findContentBounds", () => {
  it("returns null for a blank page", () => {
    expect(findContentBounds(blank(100, 120))).toBeNull();
  });

  it("finds a block of text", () => {
    const img = blank(200, 260);
    text(img, 30, 40, 170, 220);
    expect(findContentBounds(img)).toEqual({ x: 30, y: 40, width: 140, height: 177 });
  });

  it("ignores dark scanner borders and edge shadows", () => {
    const img = blank(200, 260);
    fill(img, 0, 0, 200, 6); // lid border along the top
    fill(img, 192, 0, 200, 260); // shadow down the right edge
    text(img, 30, 40, 170, 220);
    expect(findContentBounds(img)).toEqual({ x: 30, y: 40, width: 140, height: 177 });
  });

  it("drops a speck of dust far from the content", () => {
    const img = blank(200, 260);
    text(img, 30, 40, 170, 220);
    fill(img, 3, 250, 5, 252); // 2x2 speck in the corner
    expect(findContentBounds(img)).toEqual({ x: 30, y: 40, width: 140, height: 177 });
  });

  it("honours a row stride larger than the width", () => {
    const width = 50;
    const stride = 64;
    const height = 60;
    const pixels = new Uint8Array(stride * height).fill(WHITE);
    for (let y = 10; y < 30; y++) for (let x = 5; x < 45; x++) pixels[y * stride + x] = BLACK;
    expect(findContentBounds({ pixels, width, height, stride })).toEqual({ x: 5, y: 10, width: 40, height: 20 });
  });
});

describe("mainSpan", () => {
  it("joins islands separated by small gaps", () => {
    const profile = [0, 5, 5, 0, 0, 5, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    expect(mainSpan(profile, 100)).toEqual([1, 7]);
  });
});
