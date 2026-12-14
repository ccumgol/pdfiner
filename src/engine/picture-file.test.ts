import * as mupdf from "mupdf";
import { describe, expect, it } from "vitest";
import { makePdf } from "../test/fixtures";
import { handlers, EngineState } from "./handlers";
import { openPdf } from "./pdf-ops";
import { exportScale, isPictureBytes, pagePicture, pictureDpi, pictureToPdf } from "./picture-file";

function picture(w: number, h: number, format: "png" | "jpeg"): Uint8Array {
  const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, w, h], false);
  pix.clear(200);
  const bytes = format === "png" ? pix.asPNG() : pix.asJPEG(90);
  pix.destroy();
  return bytes;
}

describe("isPictureBytes", () => {
  it("knows PNG and JPEG but not PDF or text", () => {
    expect(isPictureBytes(picture(4, 4, "png"))).toBe(true);
    expect(isPictureBytes(picture(4, 4, "jpeg"))).toBe(true);
    expect(isPictureBytes(makePdf(1))).toBe(false);
    expect(isPictureBytes(new TextEncoder().encode("hello"))).toBe(false);
  });
});

describe("pictureDpi", () => {
  it("keeps a picture's own resolution when the page fits a Letter length", () => {
    expect(pictureDpi(2550, 3300, 300)).toBe(300);
    expect(pictureDpi(800, 600, 96)).toBe(96);
  });

  it("shrinks a large photo to fit 11 inches", () => {
    expect(pictureDpi(4400, 3000, 72)).toBe(400);
  });

  it("uses 72 dpi when the picture says nothing usable", () => {
    expect(pictureDpi(100, 100, 0)).toBe(72);
  });
});

describe("pictureToPdf", () => {
  it("makes one page sized by the picture", () => {
    const doc = openPdf(pictureToPdf(picture(960, 480, "png")));
    expect(doc.countPages()).toBe(1);
    expect(doc.loadPage(0).getBounds()).toEqual([0, 0, 720, 360]);
    doc.destroy();
  });

  it("fails clearly on a broken picture", () => {
    const broken = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    expect(() => pictureToPdf(broken)).toThrow(/cannot be read/);
  });
});

describe("opening a picture", () => {
  it("opens a JPEG as a one-page document", () => {
    const state = new EngineState();
    const opened = handlers.open(state, { bytes: picture(300, 200, "jpeg") });
    expect(opened.pages).toHaveLength(1);
  });
});

describe("page pictures", () => {
  it("writes a page as PNG or JPEG at the asked resolution", () => {
    const doc = openPdf(makePdf(1));
    const [, , w, h] = doc.loadPage(0).getBounds();
    const png = new mupdf.Image(pagePicture(doc, 0, 144, "png"));
    expect([png.getWidth(), png.getHeight()]).toEqual([Math.round(w * 2), Math.round(h * 2)]);
    expect(isPictureBytes(pagePicture(doc, 0, 72, "jpeg"))).toBe(true);
    doc.destroy();
  });

  it("caps the size of very large pictures", () => {
    expect(exportScale(612, 792, 144)).toBe(2);
    const scale = exportScale(14400, 14400, 600);
    expect(14400 * scale * 14400 * scale).toBeCloseTo(100_000_000, -3);
  });
});

/** A 40×20 TIFF with three pages (red, blue, green), made with ImageMagick. */
const THREE_PAGE_TIFF =
  "SUkqADYAAAB42u3PAQEAMAzDoPs33ftgwQHbO2V9aX1tfW19bX1tfW19bX1tfW3Xvh9MDCfZFgD+AAQAAQAAAAIAAAAAAQMAAQAA" +
  "ACgAAAABAQMAAQAAABQAAAACAQMAAwAAAGQBAAADAQMAAQAAAAgAAAAGAQMAAQAAAAIAAAAKAQMAAQAAAAEAAAARAQQAAQAAAAgA" +
  "AAASAQMAAQAAAAEAAAAVAQMAAQAAAAMAAAAWAQMAAQAAABQAAAAXAQQAAQAAAC4AAAAaAQUAAQAAAEQBAAAbAQUAAQAAAEwBAAAc" +
  "AQMAAQAAAAEAAAAeAQUAAQAAAFQBAAAfAQUAAQAAAFwBAAAoAQMAAQAAAAEAAAApAQMAAgAAAAAAAwA9AQMAAQAAAAIAAAA+AQUA" +
  "AgAAAJoBAAA/AQUABgAAAGoBAADaAQAASAAAAAEAAABIAAAAAQAAAAAAAAABAAAAAAAAAAEAAAAQABAAEACF61EAAACAAMP1qAAA" +
  "AAACzcxMAAAAAAHNzEwAAACAAM3MTAAAAAACj8L1AAAAABA3GqAAAAAAAiuHCgAAACAAeNrtzwEBAAAIgzD6l9YenDUYwB1T+rr1" +
  "devr1tetr1tft75ufd36ui19H6ydJ9kAFgD+AAQAAQAAAAIAAAAAAQMAAQAAACgAAAABAQMAAQAAABQAAAACAQMAAwAAAAgDAAAD" +
  "AQMAAQAAAAgAAAAGAQMAAQAAAAIAAAAKAQMAAQAAAAEAAAARAQQAAQAAAKoBAAASAQMAAQAAAAEAAAAVAQMAAQAAAAMAAAAWAQMA" +
  "AQAAABQAAAAXAQQAAQAAAC8AAAAaAQUAAQAAAOgCAAAbAQUAAQAAAPACAAAcAQMAAQAAAAEAAAAeAQUAAQAAAPgCAAAfAQUAAQAA" +
  "AAADAAAoAQMAAQAAAAEAAAApAQMAAgAAAAEAAwA9AQMAAQAAAAIAAAA+AQUAAgAAAD4DAAA/AQUABgAAAA4DAAB8AwAASAAAAAEA" +
  "AABIAAAAAQAAAAAAAAABAAAAAAAAAAEAAAAQABAAEACF61EAAACAAMP1qAAAAAACzcxMAAAAAAHNzEwAAACAAM3MTAAAAAACj8L1" +
  "AAAAABA3GqAAAAAAAiuHCgAAACAAeNrtzwEBAAAIgKCmN70fJA+Y2Z1X+tr62vra+tr62vra+tr62vrafn0PzDwUARYA/gAEAAEA" +
  "AAACAAAAAAEDAAEAAAAoAAAAAQEDAAEAAAAUAAAAAgEDAAMAAACqBAAAAwEDAAEAAAAIAAAABgEDAAEAAAACAAAACgEDAAEAAAAB" +
  "AAAAEQEEAAEAAABOAwAAEgEDAAEAAAABAAAAFQEDAAEAAAADAAAAFgEDAAEAAAAUAAAAFwEEAAEAAAAuAAAAGgEFAAEAAACKBAAA" +
  "GwEFAAEAAACSBAAAHAEDAAEAAAABAAAAHgEFAAEAAACaBAAAHwEFAAEAAACiBAAAKAEDAAEAAAABAAAAKQEDAAIAAAACAAMAPQED" +
  "AAEAAAACAAAAPgEFAAIAAADgBAAAPwEFAAYAAACwBAAAAAAAAEgAAAABAAAASAAAAAEAAAAAAAAAAQAAAAAAAAABAAAAEAAQABAA" +
  "hetRAAAAgADD9agAAAAAAs3MTAAAAAABzcxMAAAAgADNzEwAAAAAAo/C9QAAAAAQNxqgAAAAAAIrhwoAAAAgAA==";

describe("multi-page TIFF", () => {
  it("gives one PDF page per TIFF page", () => {
    const tif = Uint8Array.from(atob(THREE_PAGE_TIFF), (c) => c.charCodeAt(0));
    const doc = openPdf(pictureToPdf(tif));
    expect(doc.countPages()).toBe(3);
    // Every page keeps the 2:1 shape and the size the first one has.
    const [, , w, h] = doc.loadPage(0).getBounds();
    expect(w / h).toBeCloseTo(2);
    expect(doc.loadPage(2).getBounds()).toEqual([0, 0, w, h]);
    doc.destroy();
  });
});
