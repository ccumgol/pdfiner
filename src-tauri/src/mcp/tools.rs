//! The tools PDFiner offers, in the shape `tools/list` returns. The web side
//! (src/mcp) does the work; a TypeScript test keeps both lists equal.

use serde_json::{json, Value};

pub const INSTRUCTIONS: &str = "PDFiner edits PDFs in the PDFiner app that is open on this computer. \
Page numbers are 1-based positions in the app's current page list (get_status shows it). \
Places on a page are in points (72 per inch) from the top-left corner of the unturned, uncropped page, the same space as get_status widths and heights and render_page pictures. \
Edits appear in the app at once and can be undone there. Saving asks the user in the app first. \
Only PDF files inside the user's home folder can be opened or saved, and a save never overwrites an existing file. \
Reading page text, pictures, form values and marks works only when the user allowed it in the app (get_status shows readingAllowed). \
To place marks by what a page says, use find_text or get_page_text for positions, or look at render_page.";

fn pages(what: &str) -> Value {
    json!({ "type": "array", "items": { "type": "integer", "minimum": 1 }, "description": what })
}

fn page() -> Value {
    json!({ "type": "integer", "minimum": 1, "description": "Page number" })
}

fn rect() -> Value {
    json!({ "type": "object", "description": "Rectangle in points from the top-left of the unturned page",
        "properties": { "x": { "type": "number" }, "y": { "type": "number" }, "width": { "type": "number", "exclusiveMinimum": 0 }, "height": { "type": "number", "exclusiveMinimum": 0 } },
        "required": ["x", "y", "width", "height"] })
}

fn point() -> Value {
    json!({ "type": "object", "properties": { "x": { "type": "number" }, "y": { "type": "number" } }, "required": ["x", "y"] })
}

fn tool(name: &str, description: &str, properties: Value, required: &[&str]) -> Value {
    json!({ "name": name, "description": description, "inputSchema": { "type": "object", "properties": properties, "required": required } })
}

fn page_tools() -> Vec<Value> {
    vec![
        tool("get_status", "Lists the open files and every page (number, size in points, rotation, crop, deskew angle, number of marks, recognized lines), the number of form fields, and whether reading page content is allowed.", json!({}), &[]),
        tool("open_pdf", "Opens PDF files and adds their pages to the end of the page list (merging). Paths must be absolute, inside the user's home folder.",
            json!({ "paths": { "type": "array", "items": { "type": "string" }, "minItems": 1 } }), &["paths"]),
        tool("rotate_pages", "Turns pages by 90, 180 or 270 degrees clockwise (the paper turns with them).",
            json!({ "pages": pages("Pages to turn"), "degrees": { "type": "integer", "enum": [90, 180, 270] } }), &["pages", "degrees"]),
        tool("delete_pages", "Removes pages from the page list.", json!({ "pages": pages("Pages to remove") }), &["pages"]),
        tool("duplicate_pages", "Puts a copy of each page right after it.", json!({ "pages": pages("Pages to copy") }), &["pages"]),
        tool("move_pages", "Moves pages (keeping their order) before page `before`, or to the end when `before` is omitted.",
            json!({ "pages": pages("Pages to move"), "before": page() }), &["pages"]),
        tool("deskew_pages", "Straightens slightly tilted scanned pages by measuring each page's tilt. Pages that cannot be measured are left alone and reported.",
            json!({ "pages": pages("Pages to straighten; all pages when omitted") }), &[]),
        tool("crop_to_content", "Crops pages to their printed content plus a margin, removing scanner borders and empty edges.",
            json!({ "pages": pages("Pages to crop; all pages when omitted"), "margin": { "type": "number", "minimum": 0, "maximum": 144, "description": "Margin around the content in points; default 18" } }), &[]),
        tool("crop_pages", "Crops pages to a rectangle. Use remove: true to take the crop away.",
            json!({ "pages": pages("Pages to crop"), "rect": rect(), "remove": { "type": "boolean" } }), &["pages"]),
        tool("undo", "Undoes the last change in the app.", json!({}), &[]),
        tool("save_pdf", "Saves pages as a new PDF file after the user approves it in the app. To split a document, save different pages to different files. The path must be absolute, inside the user's home folder, and must not exist yet. A password locks the file.",
            json!({ "path": { "type": "string" }, "pages": pages("Pages to save; all pages when omitted"), "password": { "type": "string", "minLength": 1, "maxLength": 128 } }), &["path"]),
    ]
}

fn content_tools() -> Vec<Value> {
    vec![
        tool("get_page_text", "Returns the text of pages line by line with each line's rectangle: the page's own text, or text recognized by run_ocr. Needs reading allowed.",
            json!({ "pages": pages("Pages to read (at most 50); all pages when omitted") }), &[]),
        tool("find_text", "Finds lines containing some text (case-insensitive) and returns their page and rectangle. Needs reading allowed.",
            json!({ "query": { "type": "string", "minLength": 1 }, "pages": pages("Pages to search; all pages when omitted") }), &["query"]),
        tool("render_page", "Returns a PNG picture of a page with its marks. By default the page is unturned and uncropped, so pixels map to page points by pointsPerPixel; as_saved: true shows it turned and cropped as it would be saved. Needs reading allowed.",
            json!({ "page": page(), "width": { "type": "integer", "minimum": 200, "maximum": 2000, "description": "Picture width in pixels; default 1000" }, "as_saved": { "type": "boolean" } }), &["page"]),
        tool("run_ocr", "Recognizes text on scanned pages (pages that already have text are skipped) and keeps it as invisible, searchable text when saved.",
            json!({ "pages": pages("Pages to recognize; all pages when omitted") }), &[]),
        tool("get_form_fields", "Lists the form fields of the open files: name, kind, current value, options and the pages showing them. Needs reading allowed.", json!({}), &[]),
        tool("fill_form", "Sets form field values by field name: text for text fields, one of the options for choices, true or false for checkboxes and radio buttons.",
            json!({ "values": { "type": "object", "additionalProperties": true }, "file": { "type": "string", "description": "File name, when several open files have the same field name" } }), &["values"]),
    ]
}

fn mark_tools() -> Vec<Value> {
    let color = json!({ "description": "\"#rrggbb\" or [r, g, b] with parts 0 to 1" });
    let mark = json!({ "type": "object", "properties": {
        "type": { "type": "string", "enum": ["text", "callout", "highlight", "note", "rect", "ellipse", "line", "arrow", "bold_arrow", "bent_arrow",
            "number", "whiteout", "content_eraser", "mosaic", "spotlight", "magnifier", "sign_here"] },
        "rect": rect(), "at": point(), "from": point(), "to": point(),
        "text": { "type": "string", "description": "For text boxes, callouts and notes" },
        "size": { "type": "number", "minimum": 4, "maximum": 96, "description": "Font size for text boxes and callouts, and the size of number badges; default 12" },
        "filled": { "type": "boolean", "description": "Text boxes only: true for text that belongs to the document, such as a name or date on a contract; it stays when annotations are hidden or left out" },
        "color": color, "fill": color,
        "width": { "type": "number", "minimum": 0.5, "maximum": 20, "description": "Line width in points; default 2" },
        "radius": { "type": "number", "minimum": 0, "maximum": 200, "description": "Corner radius of a rect in points" },
        "number": { "type": "integer", "minimum": 0, "maximum": 999, "description": "The number in a number badge; default 1" },
        "effect": { "type": "string", "enum": ["pixelate", "blur"], "description": "Mosaic effect; default pixelate" },
        "strength": { "type": "number", "minimum": 2, "maximum": 50, "description": "Mosaic block size or blur in points; default 8" },
        "round": { "type": "boolean", "description": "Round spotlight instead of square" },
        "zoom": { "type": "number", "minimum": 1, "maximum": 8, "description": "Magnifier enlargement; default 2" },
        "bend": { "type": "number", "minimum": -400, "maximum": 400, "description": "Bold arrow only: how far its middle bows off the straight line, in points (negative = the other side); default 0" } },
        "required": ["type"],
        "description": "text/highlight/rect/ellipse/whiteout/content_eraser/mosaic/spotlight/magnifier need rect; callout needs rect (its text box), at (the point it points to) and text; note needs at and text; line/arrow/bold_arrow/bent_arrow need from and to; number needs at (its centre); sign_here needs at (or rect). content_eraser and mosaic are baked into the page on save and remove what is under them; content_eraser fills with color (default white, use the paper colour of scans)." });
    vec![
        tool("add_marks", "Adds marks on top of one page as one undoable step: text boxes, callouts, highlights, sticky notes, rectangles (optionally rounded), ellipses, lines, arrows, bold and bent arrows, number badges, whiteout, content eraser, mosaic, spotlight, magnifier and yellow Sign Here flags.",
            json!({ "page": page(), "marks": { "type": "array", "items": mark, "minItems": 1, "maxItems": 100 } }), &["page", "marks"]),
        tool("list_marks", "Lists the marks added to pages, with their ids, kinds, rectangles and text. Needs reading allowed.",
            json!({ "pages": pages("Pages to list; all pages when omitted") }), &[]),
        tool("remove_marks", "Removes marks from a page by id, or all of the page's marks when ids is omitted.",
            json!({ "page": page(), "ids": { "type": "array", "items": { "type": "string" } } }), &["page"]),
        tool("replace_text", "Rewrites the page's own text: every line on the page that contains `find` gets it replaced by `replace` (which may be empty). The old line is removed and the new line is written in PDFiner's built-in Korean/Latin font, as the app's Edit text tool does; on scans the old line is covered with paper_color (default white). Needs reading allowed. Lines inside pictures need run_ocr first.",
            json!({ "page": page(), "find": { "type": "string", "minLength": 1, "maxLength": 200 }, "replace": { "type": "string", "maxLength": 500 }, "paper_color": { "type": "string", "description": "Paper colour of a scan as #rrggbb" } }), &["page", "find", "replace"]),
        tool("list_stamps", "Lists the stamps the user saved in PDFiner (logos, seals, scanned signatures), by name.", json!({}), &[]),
        tool("place_stamp", "Puts a saved stamp on a page with its top-left corner at `at`, `width` points wide (default 150); the height follows the stamp's shape.",
            json!({ "page": page(), "stamp": { "type": "string" }, "at": point(), "width": { "type": "number", "minimum": 10 } }), &["page", "stamp", "at"]),
    ]
}

/// Every tool, in the shape `tools/list` returns.
pub fn tools() -> Value {
    Value::Array([page_tools(), content_tools(), mark_tools()].concat())
}
