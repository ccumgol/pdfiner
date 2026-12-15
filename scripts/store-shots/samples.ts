// Sample documents for the Store screenshots: made-up content only, printed
// to PDF by Chrome. The "scan" is a page photo turned a little and greyed, as
// a phone or flatbed scan of paper looks.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Browser } from "@playwright/test";
import * as mupdf from "mupdf";

export type Lang = "ko" | "en";

type Doc = { title: string; meta: string; heading: string[]; rows: string[][]; note: string };

const DOCS: Record<Lang, Doc[]> = {
  ko: [
    {
      title: "주간 회의록",
      meta: "2026년 12월 7일 (월) · 3층 회의실 · 참석 6명",
      heading: ["안건", "담당", "기한"],
      rows: [["새 안내 책자 디자인 확정", "김하늘", "12/11"], ["겨울 행사 장소 예약", "이준호", "12/14"], ["후원자 감사 편지 발송", "박서연", "12/18"], ["홈페이지 일정표 갱신", "최민수", "12/20"]],
      note: "다음 회의는 12월 14일 오전 10시에 같은 곳에서 엽니다. 안건이 있으면 금요일까지 알려 주세요.",
    },
    {
      title: "견적서",
      meta: "견적 번호 Q-2026-118 · 유효 기간 30일",
      heading: ["품목", "수량", "금액"],
      rows: [["안내 책자 인쇄 (A5, 24쪽)", "500부", "1,250,000원"], ["포스터 (A2)", "40장", "320,000원"], ["배송", "1회", "30,000원"], ["합계", "", "1,600,000원"]],
      note: "부가세 별도. 주문 확정 후 7일 안에 납품합니다.",
    },
  ],
  en: [
    {
      title: "Weekly Meeting Notes",
      meta: "Monday, December 7, 2026 · Room 301 · 6 attending",
      heading: ["Topic", "Owner", "Due"],
      rows: [["Finalize the new brochure design", "Hannah Kim", "12/11"], ["Book the winter event venue", "James Lee", "12/14"], ["Send thank-you letters to donors", "Sarah Park", "12/18"], ["Update the website calendar", "Michael Choi", "12/20"]],
      note: "The next meeting is on December 14 at 10 a.m. in the same room. Send agenda items by Friday.",
    },
    {
      title: "Quote",
      meta: "Quote Q-2026-118 · Valid for 30 days",
      heading: ["Item", "Qty", "Amount"],
      rows: [["Brochure printing (A5, 24 pages)", "500", "$1,250.00"], ["Posters (A2)", "40", "$320.00"], ["Delivery", "1", "$30.00"], ["Total", "", "$1,600.00"]],
      note: "Tax not included. Delivered within 7 days of the order.",
    },
  ],
};

function html(doc: Doc, page: number): string {
  const rows = doc.rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    @page { size: Letter; margin: 0 }
    body { margin: 0; font-family: "Apple SD Gothic Neo", "Helvetica Neue", sans-serif; color: #1d1d1f }
    .sheet { padding: 72px 80px; height: 1056px; box-sizing: border-box; position: relative }
    .bar { height: 6px; width: 72px; background: #2f6fde; margin-bottom: 28px }
    h1 { font-size: 34px; margin: 0 0 10px } .meta { color: #6e6e73; font-size: 15px; margin-bottom: 36px }
    table { width: 100%; border-collapse: collapse; font-size: 16px }
    th { text-align: left; border-bottom: 2px solid #1d1d1f; padding: 10px 6px }
    td { border-bottom: 1px solid #d2d2d7; padding: 12px 6px }
    p { font-size: 16px; line-height: 1.7; margin-top: 36px }
    .lines div { height: 12px; background: #e8e8ed; border-radius: 6px; margin: 18px 0 }
    .foot { position: absolute; bottom: 56px; left: 80px; right: 80px; color: #86868b; font-size: 13px; display: flex; justify-content: space-between }
  </style></head><body><div class="sheet"><div class="bar"></div><h1>${doc.title}</h1><div class="meta">${doc.meta}</div>
    <table><tr>${doc.heading.map((h) => `<th>${h}</th>`).join("")}</tr>${rows}</table><p>${doc.note}</p>
    <div class="lines"><div style="width:92%"></div><div style="width:85%"></div><div style="width:70%"></div></div>
    <div class="foot"><span>${doc.title}</span><span>${page}</span></div></div></body></html>`;
}

async function printPdf(browser: Browser, docs: Doc[], path: string): Promise<void> {
  const page = await browser.newPage();
  try {
    const parts = docs.map((d, i) => html(d, i + 1).replace(/<\/?(html|body)>|<!doctype html>|<head>.*?<\/head>/gs, ""));
    const style = html(docs[0], 1).match(/<style>[\s\S]*?<\/style>/)?.[0] ?? "";
    await page.setContent(`<!doctype html><html><head><meta charset="utf-8">${style}</head><body>${parts.join("")}</body></html>`);
    await page.pdf({ path, format: "Letter", printBackground: true });
  } finally {
    await page.close();
  }
}

/** Renders page 1 of `pdf` and makes it look scanned: turned, greyish, on a grey scanner lid. */
function fakeScan(pdf: string, out: string): void {
  const doc = mupdf.Document.openDocument(new Uint8Array(readFileSync(pdf)), "application/pdf");
  try {
    const pixmap = doc.loadPage(0).toPixmap(mupdf.Matrix.scale(1.5, 1.5), mupdf.ColorSpace.DeviceRGB, false);
    const png = `${out}.png`;
    writeFileSync(png, pixmap.asPNG());
    execFileSync("magick", [png, "-modulate", "96,80", "-fill", "#f3efe6", "-colorize", "6%", "-attenuate", "0.4", "+noise", "Gaussian",
      "-background", "#c9c9c6", "-rotate", "3.2", "-bordercolor", "#c9c9c6", "-border", "40", "-quality", "88", out]);
  } finally {
    doc.destroy();
  }
}

export type Samples = { report: string; quote: string; scan: string };

export async function makeSamples(browser: Browser, lang: Lang, dir: string): Promise<Samples> {
  mkdirSync(dir, { recursive: true });
  const [meeting, quote] = DOCS[lang];
  const names = lang === "ko" ? { report: "회의록.pdf", quote: "견적서.pdf", scan: "스캔_회의록.jpg" } : { report: "meeting-notes.pdf", quote: "quote.pdf", scan: "scan-meeting-notes.jpg" };
  const report = join(dir, names.report);
  const quotePath = join(dir, names.quote);
  await printPdf(browser, [meeting, { ...meeting, title: `${meeting.title} (2)` }, { ...meeting, title: `${meeting.title} (3)` }], report);
  await printPdf(browser, [quote, { ...quote, title: `${quote.title} (2)` }], quotePath);
  const scan = join(dir, names.scan);
  fakeScan(report, scan);
  return { report, quote: quotePath, scan };
}
