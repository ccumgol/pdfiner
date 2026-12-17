// File name for pages dragged out of a window (M10-3):
// "주보" + pages 3,4,5,7 -> "주보_p3-5,7.pdf".

/** Longest page list kept in a name before it becomes a page count. */
const MAX_LIST_LENGTH = 24;

/** "3", "3-5" for the runs of consecutive numbers in sorted `numbers`. */
function runs(numbers: readonly number[]): string[] {
  const out: string[] = [];
  let start = numbers[0];
  let prev = start;
  for (const n of [...numbers.slice(1), Number.NaN]) {
    if (n === prev + 1) {
      prev = n;
      continue;
    }
    out.push(start === prev ? `${start}` : `${start}-${prev}`);
    start = n;
    prev = n;
  }
  return out;
}

/** The file name for 1-based page `numbers` of the document named `stem`. */
export function pagesFileName(stem: string, numbers: readonly number[]): string {
  const sorted = [...new Set(numbers)].sort((a, b) => a - b);
  if (sorted.length === 0) return `${stem}.pdf`;
  const list = runs(sorted).join(",");
  const suffix = list.length <= MAX_LIST_LENGTH ? `p${list}` : `${sorted.length}p`;
  return `${stem}_${suffix}.pdf`;
}

/** `name` as a PDF's file name: "scan.jpg" -> "scan.pdf"; a PDF keeps its name. */
export function pdfFileName(name: string): string {
  if (/\.pdf$/i.test(name)) return name;
  return `${name.replace(/\.[^./\\]+$/, "")}.pdf`;
}
