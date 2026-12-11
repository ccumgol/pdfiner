import { describe, expect, it } from "vitest";
import { addBookmark, outlineOf, outlineTree, removeBookmark, updateBookmark } from "./outline";
import { duplicatePages, type PageRef } from "./pages";
import { allTagged, pagesTagged, toggleTag } from "./page-tags";

const page = (key: string): PageRef => ({ key, docId: 1, srcIndex: 0, rotation: 0, width: 100, height: 100 });
const pages = [page("a"), page("b"), page("c")];

describe("table of contents", () => {
  it("lists bookmarks in page order with where they point", () => {
    const withMarks = addBookmark(addBookmark(pages, "c", "끝"), "a", "  처음  ");
    expect(outlineOf(withMarks).map((e) => [e.title, e.pageIndex])).toEqual([["처음", 0], ["끝", 2]]);
  });

  it("does not add empty titles, renames, indents and removes", () => {
    expect(addBookmark(pages, "a", "   ").some((p) => p.bookmarks)).toBe(false);
    const one = addBookmark(pages, "b", "B");
    const id = outlineOf(one)[0].id;
    expect(outlineOf(updateBookmark(one, id, { title: "B2" }))[0].title).toBe("B2");
    expect(outlineOf(updateBookmark(one, id, { title: "" }))[0].title).toBe("B");
    expect(outlineOf(removeBookmark(one, id))).toEqual([]);
    expect(removeBookmark(one, id)[1].bookmarks).toBeUndefined();
  });

  it("keeps nesting sensible: the first is at the top, none jumps two levels", () => {
    const deep = addBookmark(addBookmark(pages, "a", "A", 2), "b", "B", 4);
    expect(outlineOf(deep).map((e) => e.level)).toEqual([0, 1]);
  });

  it("builds the tree written to the file", () => {
    const tree = outlineTree([
      { title: "1", level: 0, pageIndex: 0 },
      { title: "1.1", level: 1, pageIndex: 1 },
      { title: "1.1.1", level: 2, pageIndex: 1 },
      { title: "2", level: 0, pageIndex: 2 },
    ]);
    expect(tree.map((n) => n.title)).toEqual(["1", "2"]);
    expect(tree[0].children[0].children[0].title).toBe("1.1.1");
  });

  it("leaves bookmarks with the original when a page is duplicated", () => {
    const one = addBookmark(pages, "a", "A");
    expect(outlineOf(duplicatePages(one, new Set(["a"])))).toHaveLength(1);
  });
});

describe("page tags", () => {
  it("puts a tag on all chosen pages, and takes it off when all have it", () => {
    const keys = new Set(["a", "c"]);
    const on = toggleTag(pages, keys, "red");
    expect(pagesTagged(on, "red").map((x) => x.index)).toEqual([0, 2]);
    expect(allTagged(on, keys, "red")).toBe(true);
    expect(pagesTagged(toggleTag(on, keys, "red"), "red")).toEqual([]);
  });

  it("tags the rest when only some have it, and keeps tags in a fixed order", () => {
    const some = toggleTag(pages, new Set(["a"]), "red");
    const all = toggleTag(some, new Set(["a", "b"]), "red");
    expect(pagesTagged(all, "red")).toHaveLength(2);
    expect(toggleTag(toggleTag(pages, new Set(["a"]), "blue"), new Set(["a"]), "red")[0].tags).toEqual(["red", "blue"]);
  });
});
