# PDFiner User Guide

> For version 1.2.0 · [한국어](ko.md)
>
> **(v.1.1.0)** and **(v.1.2.0)** mark what came with that version. 1.2.0 reaches Mac, Windows (Microsoft Store) and Android as each review finishes. Is a marked feature missing? Update the app (on Windows, Store app → **Library → Get updates**). See your version in **PDFiner → About PDFiner** on a Mac, or at the bottom of the **Window** menu on Windows.
>
> **Android app (coming soon)**: phones and tablets set some limits, so a few features are left out; they are marked **(not on Android)**. There is no printing, text recognition (OCR), scanner, AI assistant link, Google Fonts, Open Recent, default-app setting, extra windows or drag and drop, menu bar or shortcuts. Menu commands are in the top toolbar and the page actions button, and **Share** sends a saved PDF to another app. Split view works on tablets only.

PDFiner is a **free, open-source PDF editor** for macOS and Windows. It is best at straightening scanned
pages and cropping them to real paper sizes such as B5 or A5, and it also merges, splits, annotates, signs,
fills forms, edits text and recognizes text (OCR). Everything happens on your computer; your documents are never uploaded.

A short version of this guide is in the app under **Help → PDFiner Help**. This page explains the same things in more detail, with step-by-step walkthroughs.

## Contents

1. [Install and update](#1-install-and-update)
2. [A tour of the window](#2-a-tour-of-the-window)
3. [Opening and merging](#3-opening-and-merging)
4. [Arranging and splitting pages](#4-arranging-and-splitting-pages)
5. [Split view](#5-split-view)
6. [Straighten & crop](#6-straighten--crop)
7. [Scan clean-up wizard](#7-scan-clean-up-wizard)
8. [Add & annotate](#8-add--annotate)
9. [Edit text](#9-edit-text)
10. [Forms, signatures and passwords](#10-forms-signatures-and-passwords)
11. [Recognize text (OCR)](#11-recognize-text-ocr)
12. [Saving, printing and exporting pictures](#12-saving-printing-and-exporting-pictures)
13. [Settings](#13-settings)
14. [AI assistant (MCP)](#14-ai-assistant-mcp)
15. [Common tasks, step by step](#15-common-tasks-step-by-step)
16. [Keyboard shortcuts](#16-keyboard-shortcuts)
17. [Troubleshooting and FAQ](#17-troubleshooting-and-faq)
18. [Privacy and getting help](#18-privacy-and-getting-help)

---

## 1. Install and update

### Mac (macOS 11 or later)

1. Download `PDFiner_x.y.z_universal.dmg` from the [Releases page](https://github.com/ccumgol/pdfiner/releases/latest). It runs on both Apple silicon and Intel Macs.
2. Opening the dmg shows the licence (AGPL). Click **Agree**.
3. Drag **PDFiner** into the **Applications** folder.
4. Open PDFiner from Applications or Launchpad. It is notarized by Apple, so it opens without the "unidentified developer" warning, and there is no need to click **Open Anyway** in System Settings → Privacy & Security.

> **Notarization** means Apple has checked the app for malicious code. It is separate from the administrator password: a personal Mac (an administrator account) usually asks for none, but a standard account at work or school may ask for one when you copy the app into Applications.

**Updates**: once a day the Mac app checks for a new version and, when there is one, shows **"PDFiner x.y.z is available"**.
**Update and Restart** downloads and installs it, then reopens the app. Turn this off with **Check for new versions** in [Settings](#13-settings).

**Uninstall**: move PDFiner from Applications to the Trash.

### Android (coming soon)

In closed testing before it comes to Google Play. Tester sign-up and news are at [ccumgol.net/pdfiner](https://ccumgol.net/en/pdfiner/). Installed from Play, it is kept up to date by Play.

### Windows (Windows 10 and 11)

1. Click **Get / Install** on [PDFiner in the Microsoft Store](https://apps.microsoft.com/detail/9NF4Q7HPPR1W).
2. Open PDFiner from the Start menu.

The Microsoft Store keeps it **up to date**. To **uninstall**, right-click PDFiner in the Start menu → **Uninstall**.

---

### Make PDFiner your default PDF app (v.1.1.0)

PDF files can open in PDFiner when you double-click them. (not on Android)

- **Mac**: [Settings](#13-settings) → **Make PDFiner the Default**. Or in Finder, right-click a PDF → **Get Info** → **Open with**, pick PDFiner and click **Change All…**.
- **Windows**: Settings → **Open Windows Settings**, then type `.pdf` in the page that opens and pick PDFiner. Windows does not let an app make itself the default, so the choice is yours to make.

The first time a new version starts, a window lists what it added. See it again with **Help → What's New**. (v.1.1.0)

---

## 2. A tour of the window

![The PDFiner window: thumbnails on the left, the page in the middle, the properties panel on the right](../../design/store/en/4-split.png)

| Area | What it does |
|---|---|
| **Top toolbar** | Left: sidebar, open, save, print. Middle: the work tabs (**Pages**, **Add & annotate**, **Straighten & crop**, **Scan clean-up**). Right: zoom, undo/redo, split view, settings, help |
| **Sidebar (left)** | Four tabs: **Pages** (thumbnails), **Contents** (bookmarks), **Marks** (what you added), **Tags** (colour tags). Open and close it with ⌥⌘S |
| **Middle** | The pages themselves; scroll to move through them |
| **Properties panel (right)** | What you can do with the selected pages, and the options of the command in use. Open and close it with the rightmost top button (⌥⌘P) (v.1.2.0) |
| **View bar (bottom)** | All thumbnails (⌥⌘G), hide / show annotations (⇧⌘H) (v.1.1.0), page navigation, zoom, Fit Page / Fit Width, Continuous / Two Pages |

- Hover an icon to see its name and shortcut. If icons alone are confusing, turn on **View → Show Button Names**.
- Zoom with ⌘= / ⌘-, or **hold ⌘ (Ctrl on Windows) and turn the mouse wheel** (v.1.1.0); click the percentage to go back to the fitted size.

- Drag the sidebar's right edge to change its width, also while annotating or cropping. (v.1.1.0)
- Change the thumbnail size with the magnifier buttons beside the Pages title. Small ones, or a wider sidebar, stand in several columns (left to right, then the next row). (v.1.2.0)

### The sidebar's four tabs

- **Pages**: thumbnails. Click one to go to that page.
- **Contents**: PDF bookmarks. Go to a page, press **Add Bookmark** and type a name. Double-click to rename; the buttons below indent, outdent and remove. Bookmarks move with their pages and are saved in the PDF.
- **Marks**: the text, shapes and signatures you added, page by page. Click one to go to its page.
- **Tags**: select pages and click a colour to tag them (click again to untag). Tagged pages are listed by colour, one click away, and the tags are saved in the PDF. Handy for "to check" or "to send" pages.

---

## 3. Opening and merging

![Merging two PDFs: a blue line shows where the pages go](../../design/store/en/2-merge-pages.png)

### Opening

- Choose **File → Open PDF…** (⌘O), or drop PDF files on the window (dropping is not on Android).
- When the window already has a document, the file opens in a **new window**. Each window has its own pages and its own undo (New Window: ⌘N). (not on Android)
- **File → Open Recent** lists up to ten recent files. **Clear Menu** empties the list, which is kept only on this computer. (v.1.1.0) (not on Android)
- On Windows, a PDF you double-click while PDFiner is running opens in a new window of that PDFiner instead of starting a second copy. (v.1.1.0)
- Password-protected PDFs ask for the password when opened.

### Merging (inserting)

- **File → Insert PDF…** (⇧⌘I): the chosen PDF's pages go **right after the selected pages**, or at the end when nothing is selected.
- Drag and drop: drag a file between the thumbnails; a **blue line** shows where it goes. (not on Android)
- You can drop several files at once.

### Pictures as pages

Open, insert or drop PNG, JPEG, GIF, BMP, TIFF, WebP or HEIC (iPhone photo) files like PDFs: **each picture becomes one page**.

- The page size follows the picture's resolution; a large photo is fitted so its long side is 11 inches (Letter length).
- JPEGs go in as they are, without recompression, so they keep their quality.
- Each page of a multi-page TIFF becomes a page; an animated GIF gives its first frame.
- HEIC opens on a Mac. On Windows, save it as JPEG first.

---

## 4. Arranging and splitting pages

### Selecting

- Click a thumbnail to select it, **⌘-click** (Ctrl-click on Windows) to add more, **Shift-click** to select a range.
- ⌘A selects all pages.
- **Drag** from the empty space beside the thumbnails, or from a page number, to select every page the box touches. With **Shift** or **⌘** (Ctrl on Windows) held you can start on a thumbnail too, and the pages are added to the selection. (v.1.2.0) (Android ✕)

### Right-click menu (v.1.2.0)

Right-click a thumbnail or a page in the middle for everything you can do with the selected pages. (Android ✕)

- **Rotate** left, right or by 180°
- **Cut, copy, paste** (⌘X, ⌘C, ⌘V): pages go after the selected page, also in the other document of split view. To bring pages to another window, drag the thumbnails there.
- **Duplicate**, **Move** (to the beginning, one page back, one page forward, to the end), **Delete**
- **Move to a Separate File…**: saves the pages as a new PDF and takes them out of this document. ⌘Z brings them back.
- **Open a Copy in a New Window**: a copy of just those pages.
- **Export**: as one PDF, each page as its own PDF, or as pictures
- **Print Selected Pages…**

### Reordering, turning, duplicating, deleting

- Drag thumbnails to reorder them; the blue line shows where they go.
- From the properties panel or the **Page** menu:
  - **Turn left** (⌘[) / **Turn right** (⌘])
  - **Duplicate** (⌘D)
  - **Delete**
- Everything can be undone with ⌘Z.

### Taking out a few pages

- Select the pages and choose **Export selected…** (⌘E) to save just those pages as a new PDF.
- Or drag the thumbnails out of the window (Finder, Explorer, the desktop, another PDFiner window) to make a PDF of just those pages. (not on Android)

### Splitting into several files

1. Click **Split…** in the properties panel (the right side of the picture above).
2. Choose how:
   - **By page ranges**: type something like `1-3, 5, 8-`. Each comma-separated group becomes one file; `8-` means page 8 to the end.
   - **Every N pages**: for example 2 cuts the document into two-page files.
3. Check the "N files will be made" line, then click **Choose folder and split**.

---

## 5. Split view

Turn on **Split view** (⌥⌘D, the split button at the top right) to show two documents side by side in one window. (On Android, tablets only.)

- Each document has its own save and its own undo.
- Drag thumbnails to the other side to **copy** those pages, which is a quick way to collect pages from two documents.
- The toolbar and view options of the side you clicked last sit at the top of the window.

---

## 6. Straighten & crop

![Straighten & crop](../../design/store/en/1-straighten-crop.png)

Click the **Straighten & crop** tab at the top (⌘K).

### Straightening

1. **Detect** finds the tilt from the lines of text and straightens the page.
2. To adjust by hand, drag the **handles** around the page or move the **slider**, in 0.1° steps.
3. Turn sideways pages 90° first, then straighten them.

### Cropping

1. Pick a **paper size** (Letter, A4, A5, B5…) or draw an area on the page.
2. Drag the frame into place; the **arrow keys** nudge it.
3. **Detect content** finds scanner borders and empty edges and cuts them away.

### Which pages

- Apply to the **current, selected, all, odd or even** pages.
- In a double-sided book scan the margins of odd and even pages are mirrored. **Mirror the odd pages' placement on even pages** applies the frame you set on odd pages to even pages as a mirror image.

> Crops are applied when you save. Until then ⌘Z undoes anything.

---

## 7. Scan clean-up wizard

Cleans a long document such as a double-sided scan **step by step**. Open it with the **Scan clean-up** tab or **File → Scan clean-up…**.

| Step | What it does |
|---|---|
| **1. Import** | **Scan from a scanner…**, **Open a PDF…**, or continue with the open document |
| **2. Straighten** | **Detect all pages** measures each page's tilt. Click only the pages marked ⚠ (not measured, unusual angle) and fix them |
| **3. Paper & placement** | Choose the paper size to crop to and where the content sits on it. Odd and even pages can be placed separately |
| **4. Check pages** | Shows the pages that were hard to handle automatically, one by one |
| **5. Save** | Saves the result as a new PDF |

- Each step shows a preview; **Approve** applies it, and **Undo this step** takes back just that step.
- **Back** returns to the previous step; **Close** keeps the steps already approved.

### Scanning right in the wizard

In the Import step, **Scan from a scanner…** looks for scanners connected to the computer or on the same network. (not on Android)

- **Paper from**: Glass (flatbed) or Document feeder, and **Both sides**
- **Resolution** (dpi) and **Colour** (Colour, Grey, Black and white)
- No scanner found? Check that it is on and connected, then click **Search again**.

---

## 8. Add & annotate

![Add & annotate: a text box, arrows and a signature](../../design/store/en/3-annotate.png)

Click the **Add & annotate** tab at the top (⇧⌘A) to show its toolbar.

| Group | Tools |
|---|---|
| **Text** | Select, Edit text, Text box, Callout, Note (Fill form when the PDF has a form) |
| **Pictures** | Image, Signature, Stamp, Sign Here |
| **Removing** | Whiteout, Content eraser (fills with the paper colour), Scan eraser, Mosaic |
| **Shapes** | Highlight area, Highlighter (v.1.2.0), Pen, Rectangle, Rounded rectangle, Ellipse, Line, Arrow, Bold arrow, Bent arrow |
| **Emphasis** | Number badge, Spotlight, Magnifier |
| **Forms** | Make form field (v.1.1.0) ([Making form fields](#making-form-fields-v110)) |

### Basics

1. Pick a tool, then click or drag on the page.
2. A mark you just made shows handles, so you can resize it at once. Its tool stays chosen for the next one (pens and erasers draw on without handles). (v.1.1.0)
3. For earlier marks, use **Select**: drag a mark to move it and its corner handles to resize it.
4. **Double-click** text boxes and notes to edit them.
5. Press Delete (or Backspace) to remove the selected mark.

### My tools (v.1.1.0)

Press the **star** at the start of the bar, then click the tools you use often: they gather at the front of the bar. Click one again to take it out, and press the star once more when you are done.

### Options

- **Two highlighters** (v.1.2.0): **Highlight area** colours the box you drag. **Highlighter** draws freely like a real one. Pick one of five colours or any other in the colour field, and a thickness from 3 to 36 pt. Hold Shift for a straight line.
- **Text box**: the top bar sets a background (tick it, then pick a colour), a margin in points, and horizontal and vertical alignment.
- **Part of the page** (v.1.1.0): turn this on for a name or date you write into a contract or form (it starts off). The text then stays when annotations are hidden and is always in prints and in a copy to send. A text box without it is an ordinary annotation, like a note.
- **Font size**: type any size (in half points) and press Enter, or pick a common size from the ▾.
- **Bold arrow**: when selected it shows a yellow dot in the middle; drag it to bend the arrow.
- **Stacking order**: select a mark and use Bring to Front, Bring Forward, Send Backward, Send to Back.

### Finding text (v.1.1.0)

Choose **Edit → Find…** (⌘F) or the magnifier button in the view bar and type. Matches are marked on the pages; Enter or ⌘G goes to the next one, ⇧⌘G to the previous. Capital and small letters count as the same. Scanned pages can be searched only after **Recognize Text**.

### Hiding annotations (v.1.1.0)

The **eye button** in the view bar, or the View menu, shows and hides ordinary annotations (notes, shapes, text boxes, pictures, Sign Here flags) and signatures with stamps separately. ⇧⌘H switches only the ordinary annotations. Nothing is deleted; turn them on again to bring them back. Text boxes marked **Part of the page**, whiteouts, erased areas, mosaics, rewritten text and form entries always stay.

### The removing tools

| Tool | What it does |
|---|---|
| **Whiteout** | Covers with a white box. As an annotation it **only covers**: the text under it can still be copied. When saving asks whether to bake the marks, choose to bake to really erase what is under it |
| **Content eraser** | Fills with the surrounding paper colour; on save what was under it is removed for good (good for yellowed scans) |
| **Scan eraser** | Rub over spots, smudges or marks to paint them white; on save the white becomes part of the page |
| **Mosaic** | Makes personal information unreadable; on save it is baked into the page and the text under it is removed |

> What Content eraser, Mosaic (and a baked Whiteout) remove **cannot be recovered** from the saved file. Keep the original (the default Save As leaves it untouched).

### How marks are saved

- Marks are saved as **standard PDF annotations**, so other PDF apps can show and edit them.
- To stop others from changing them, turn on **Bake marks into the pages** when saving; they become part of the page.

---

## 9. Edit text

Rewrite text that is already in the PDF.

1. In Add & annotate, choose **Edit text**. Dashed frames show the lines you can rewrite.
2. Click a line, type, and press **Enter**.

### Several lines at once

- Press on the first line and drag to the last; the lines between open in one box, one row per line.
- Enter starts a new row; click outside or press **⌘Enter** to finish; **Esc** closes without changes.
- Extra rows become new lines below at the same spacing. They do not erase text under them, so if they overlap, sweep the lines below too. Lines left without a row are emptied.

### Fonts

- The right panel sets **size, colour, serif and Keep the original font**, and shows the original text.
- When the line's own font (embedded in the file) has every new character, that font is used and the line looks the same; for example changing "2024" to "2042".
- If a character is missing from the original font, a note under the line names it, and the whole line is written in NanumGothic or NanumMyeongjo instead. Embedded fonts usually hold only the characters the document uses.
- **Google Fonts…** (not on Android): search about 1,900 free fonts by name (Korean ones only by default). Each font is downloaded once and kept on this computer. Pick a **Weight** when the family has several; **Built-in font** goes back.

### Good to know

- Only horizontal lines can be edited.
- On scanned pages, run [Recognize text](#11-recognize-text-ocr) first; the old line is covered with the paper colour and the new text written over it. (not on Android)

---

## 10. Forms, signatures and passwords

### Filling forms

When a PDF has form fields (AcroForm), Add & annotate shows the **Fill form** tool. Click the fields, type or tick, and save.
XFA forms cannot be filled; PDFiner says so when opening them.

### Making form fields (v.1.1.0)

Make a form for others to fill in.

1. In Add & annotate, click **Make form field** (at the end of the bar) and choose a kind above: **Text**, **Text, several lines**, **Check box**, **Radio button** or **Drop-down list**.
2. Click where the field goes, or drag its size. Resize it with the handle.
3. Above, set its **Name** and whether it is **Required**. For a drop-down list, type one option on each line under **Options…**.
4. Save. In the saved file the fields can be filled in with PDFiner or another PDF app.

- Of the **radio buttons** with the same **Question**, only one can be chosen. Change the question's name to start a new one.
- Once a saved file is opened again, its fields can only be filled in. Finish moving and resizing them before you close the document.
- The blue tint and the names show only while you work; the file gets a thin frame.

### Signatures and stamps

1. In Add & annotate, click **Signature**.
2. Pick one of your **Saved signatures**, **Draw a new signature** with the mouse or trackpad, or **Use a picture…** of your signature. The picture shows in the window; take the paper away with **Remove the background**, then press **Save and use**.
3. The signature is placed in the middle of the page. Drag it onto the signature line and resize it with the handle.

- **Quick placing** (v.1.1.0): rest the pointer on the Signature or Stamp button to see the saved ones. Click one and then its place on the page, or drag it there.
- Signatures are kept only on this computer, ready to reuse.
- **Stamp**: register a picture such as a logo or seal and place it. A transparent PNG is best; **Remove the background** clears a white one. (v.1.1.0)
- **Sign Here**: click where the signer should sign to put a yellow "Sign Here" flag (it always reads in English). Drag to choose its size; the next flag takes the same size.

### Passwords

**File → Password…** sets a new password for the saved file, or keeps the one the file was opened with. A forgotten password cannot be recovered, so write it down somewhere safe.

---

## 11. Recognize text (OCR)

In a scanned PDF the text is only a picture, so you cannot search or copy it. **Recognize text** (not on Android):

- reads Korean and English with the system's own OCR (Vision on macOS, Windows OCR), without the internet;
- saves it as an **invisible text layer**, so the page looks the same but can be searched and copied;
- skips pages that already have text;
- on Windows, explains how to add the Korean language pack when it is missing.

---

## 12. Saving, printing and exporting pictures

### Save As (the default)

**File → Save As…** (⌘S) is the default. **The original stays as it was.**
After saving, choose **Continue with New File** or **Continue with Old File**. With the new file, the window title and Overwrite Original point at it.

### Overwrite Original

Asks once more, then changes the original file.

- Not available when there is no original file, such as a fresh scan.
- A document opened from a picture is never overwritten with a PDF; Save As opens instead.

### Save a Copy to Send (v.1.1.0)

For sending signed papers. **File → Save a Copy to Send…**, or the same button in the properties panel.

- Signatures and stamps become part of the page and cannot be moved or taken off. Form entries are fixed too.
- Ordinary annotations are not in the file at all. A text box with a name or date goes in only when it is marked **Part of the page**. If any text box will be left out, the dialog lists its text, so check it.
- **Include annotations** puts everything in, notes and Sign Here flags too.
- The file can be read, printed and copied from, but not changed. Only PDF apps that respect the lock enforce this; some editors (PDFiner too) can still open and change it. If you need legally binding tamper protection, use a certificate-based digital signature.
- The open document and the original stay as they are. The suggested name is `name_final.pdf`.

### Closing without saving (v.1.1.0)

When you close a window with unsaved changes, or quit the app, PDFiner asks first: **Save As New File…**, **Don't Save** (the changes are lost) or **Cancel** (keep working). Exporting, printing and a copy to send do not count as saving this document.

### Printing

**File → Print…** (⌘P) or the printer button in the toolbar. (not on Android) Every edit (marks, rewritten text, crops) is printed. When the document has annotations or signatures, PDFiner first asks which to print: **Annotations**, **Signatures and stamps**, or both. For example, print the signature but not the notes and Sign Here flags. Text marked **Part of the page** is always printed. Choose the printer, copies and page range in the system print dialog. Pages are sent as pictures, so a long document takes a moment to prepare.

### Export as pictures

**File → Export as Pictures…** or **Document** in the right panel:

- Pages: all, selected, or this page
- Format: PNG or JPEG
- Resolution: 72 dpi (screen), 150 dpi or 300 dpi (print)
- Files are named in page order, like `name_p01.png`; an existing file is never overwritten.

---

## 13. Settings

The gear button at the top, or ⌘, (the **PDFiner** menu on a Mac, the **Tools** menu on Windows).

| Setting | What it does |
|---|---|
| Show tooltips | Shows names and shortcuts when you hover an icon |
| Show Button Names | Writes a name next to every icon (also in the View menu) |
| Language | Same as the computer, 한국어, English |
| Default PDF app (v.1.1.0) (not on Android) | [Opens PDF files in PDFiner](#make-pdfiner-your-default-pdf-app-v110) |
| Check for new versions (Mac) | Once a day asks GitHub whether a newer version is out; your documents are never sent |
| AI connection (not on Android) | Opens the [AI assistant](#14-ai-assistant-mcp) settings |

Changes apply to every open window at once.

---

## 14. AI assistant (MCP)

Let an AI assistant on this computer, such as Claude Desktop, Claude Code, Cursor, Gemini CLI or Codex CLI, use PDFiner. (not on Android)
For example: "Delete the blank pages in this PDF and straighten the rest."

1. Open the **AI assistant…** window (top bar or Settings).
2. Turn on **Allow an AI assistant to use PDFiner**. It is off by default.
3. Paste the settings shown in the same window into your AI app; the window says where for each app.

Safeguards:

- The connection stays inside this computer (127.0.0.1).
- **Every save needs your approval in PDFiner**, and existing files are never overwritten.
- Page text, pictures and form values are sent only when the second switch, **Let the assistant read page text and pictures**, is on. What the assistant receives may go to its cloud model.

For the full setup and the list of tools, see [the AI assistant section of the README](../../README.md#ai-assistant-mcp).

---

## 15. Common tasks, step by step

### Clean up a double-sided book scan

1. Open the **Scan clean-up** tab and import the scanned PDF.
2. In **Straighten**, click **Detect all pages**, fix only the ⚠ pages and **Approve**.
3. In **Paper & placement**, pick the book's size (for example B5), place the odd pages and mirror them on the even pages.
4. Go through **Check pages** and fix what needs fixing.
5. **Save**. If you like, run [Recognize text](#11-recognize-text-ocr) on the result so it can be searched.

### Sign a contract and send it

1. Open the contract.
2. In **Add & annotate → Signature**, pick or make a signature and drag it onto the signature line.
3. Write the date with a **Text box** and turn on **Part of the page** in the top bar.
4. Choose **File → Save a Copy to Send…**. The signature and the date go in; notes and Sign Here flags are left out. The recipient cannot move the signature or take it off. (v.1.1.0)

### Combine two PDFs

1. Open the first PDF.
2. Drag the second PDF to the right spot (the blue line) among the thumbnails, or use **Insert PDF…** (⇧⌘I).
3. Tidy the order by dragging thumbnails, then **Save As**.

### Send just a few pages of a long PDF

1. ⌘-click the thumbnails of the pages to send.
2. Choose **Export selected…** (⌘E), or drag the thumbnails to the desktop.

### Turn phone photos into one PDF

1. Drop all the photos on the PDFiner window at once (one photo per page).
2. Straighten and crop them to A4 with **Straighten & crop**.
3. **Save As**.

### Hide personal numbers in a document

1. Drag over them with **Add & annotate → Mosaic** (or Content eraser). If you use Whiteout, choose to bake the marks when saving.
2. Save As. In the saved file the covered text is really gone; it cannot be copied or found by search.

---

## 16. Keyboard shortcuts

On Windows press **Ctrl** for ⌘, **Alt** for ⌥ and **Shift** for ⇧. The Android app has no shortcuts.

| Mac | Windows | Action |
|---|---|---|
| ⌘N | Ctrl+N | New window |
| ⌘O | Ctrl+O | Open PDF |
| ⇧⌘I | Ctrl+Shift+I | Insert PDF (merge) |
| ⌘S | Ctrl+S | Save As |
| ⌘E | Ctrl+E | Export selected pages |
| ⌘P | Ctrl+P | Print |
| ⌘F | Ctrl+F | Find in the document (v.1.1.0) |
| ⌘G / ⇧⌘G | Ctrl+G / Ctrl+Shift+G | Next / previous match (v.1.1.0) |
| ⌘Z / ⇧⌘Z | Ctrl+Z / Ctrl+Shift+Z | Undo / redo |
| ⌘A | Ctrl+A | Select all pages |
| ⌘[ / ⌘] | Ctrl+[ / Ctrl+] | Turn left / right |
| ⌘D | Ctrl+D | Duplicate |
| ⌘X / ⌘C / ⌘V | Ctrl+X / Ctrl+C / Ctrl+V | Cut / copy / paste the selected pages (v.1.2.0) |
| ⌘K | Ctrl+K | Straighten & crop |
| ⇧⌘A | Ctrl+Shift+A | Add & annotate |
| ⌥⌘S | Ctrl+Alt+S | Open / close the sidebar |
| ⌥⌘P | Ctrl+Alt+P | Open / close the properties panel (v.1.2.0) |
| ⌥⌘G | Ctrl+Alt+G | All thumbnails |
| ⇧⌘H | Ctrl+Shift+H | Hide / show ordinary annotations (v.1.1.0) |
| ⌘0 / ⌘9 | Ctrl+0 / Ctrl+9 | Fit page / fit width |
| ⌘= / ⌘- | Ctrl+= / Ctrl+- | Zoom in / zoom out |
| ⌘+mouse wheel | Ctrl+mouse wheel | Zoom in / zoom out (v.1.1.0) |
| ⌥⌘D | Ctrl+Alt+D | Split view |
| ⌘, | Ctrl+, | Settings |

---

## 17. Troubleshooting and FAQ

**My Mac says the app is from an unidentified developer.**
The dmg from [Releases](https://github.com/ccumgol/pdfiner/releases/latest) is notarized by Apple, so this warning does not appear and nothing needs to be allowed in the security settings. If you see one, the file may have come from somewhere else; download it again from Releases.

**The About window shows an odd version (such as 0.1.0).**
You may have opened a development build. Open PDFiner from the Applications folder, and check the version with **PDFiner → About PDFiner**.

**Is there a Windows installer (.exe)?**
The Windows version is distributed only through the Microsoft Store, which signs it and keeps it up to date.

**The font changed after I edited text.**
Characters missing from the original font switch the whole line to a Nanum font. Use only characters the document already shows, or pick a similar font with **Google Fonts…**.

**I can't edit the text on a scanned page.**
Run [Recognize text](#11-recognize-text-ocr) first; the dashed Edit text frames then appear.

**A form won't fill.**
It may be an XFA form, which PDFiner cannot fill (it says so when opening). You can still type over the fields with a **Text box**.

**Korean OCR doesn't work on Windows.**
In Windows Settings → Time & language → Language, install the **Korean** language pack, including optical character recognition. PDFiner also shows how.

**The wizard can't find my scanner.**
Check that the scanner is on and connected to the computer (USB or the same network), then click **Search again**.

**The saved PDF is very large.**
Scan at about 300 dpi and in grey instead of colour; the file becomes much smaller.

**I saved by mistake. Can I go back?**
With Save As, the original is untouched. Before closing the window you can also undo with ⌘Z and save again.

---

## 18. Privacy and getting help

- PDFiner sends no analytics or tracking, and never sends your documents anywhere.
- It uses the internet only to (1) check for new versions on the Mac (can be turned off) and (2) download Google Fonts when you search for or pick one. See the [privacy policy](../../PRIVACY.md).
- Report problems or suggest features in [GitHub Issues](https://github.com/ccumgol/pdfiner/issues).
- Home page: [ccumgol.net/en/pdfiner](https://ccumgol.net/en/pdfiner/)
- PDFiner is free software under [AGPL-3.0-or-later](../../LICENSE). If it helps you, you can support it at [Buy Me a Coffee](https://buymeacoffee.com/ccumgol).
