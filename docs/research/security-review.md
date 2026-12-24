# Security review: redaction, sanitizing and Office conversion

What could give away removed or hidden content, how it is closed, and what is still open.
Every fix has a test that failed before it. The test builds its own document.

## 1. Fonts shared with a redacted page

**Effect.** High. An embedded font lists the letters that the whole document uses, often in the order of their first use. LibreOffice numbers them 1, 2, 3 and so on. A page that was kept and shared the font of a redacted page gave away the letters of the removed text and often their order.

**Fix.** `src/pdf/cleanFonts.ts` follows all content of the kept pages: forms, patterns, masks, Type 3 glyphs and drawings of annotations. Each font is written again with the characters shown there and nothing else: outlines, widths, names, character maps, `CIDToGIDMap` and `Differences`. `CIDSet` and `CharSet` are dropped. If a font cannot be cleaned with certainty, its pages become images and the user is told. Afterwards the text of every kept page is compared with the source, and so is the picture of pages that together show every changed font.

**What the old numbers told.** Removing entries is not enough: in `Zyx…t…a`, the number of a kept `t` still says how many different letters came before it. Codes and glyphs are therefore numbered again in the order in which the kept pages use them. Two kinds of numbers stay, because they name a public character and not a position: codes of fonts that are only named, not embedded, and characters of the public Chinese, Japanese and Korean collections.

Icons and other glyphs without a text are marked as unknown, because viewers would otherwise make up a letter from the number.

**Tests.** `redactFonts.test.ts`, `fontSubsets.test.ts`: simple TrueType, Type 1, Type 1C, Type 3, Type 0 with TrueType and CFF, and fonts that are only named.

## 2. Other copies of redacted content

**Effect.** High. Copies stayed in the file, or the user was not told about them.

| Copy | Now |
|---|---|
| Drawing of a hidden or visible note | The note is removed and reported |
| Form field that stays visible on another page | Reported as repeated |
| Comments, names and tag entries inside content; names of inks; data of fonts and other streams | The page becomes an image |
| Picture of a redacted page that is covered, see-through or tiny on another page | The page becomes an image |
| The same picture, plainly visible | Reported, because only the user can decide |
| Letter shapes shared by two JBIG2 scans | The page becomes an image |
| Older copy of an object that only some programs read | The page becomes an image if its text differs from what was displayed |
| Page labels, named destinations, layer names | Not written |
| Bookmark with a part of the text, such as a name, or with a text of two characters | Removed and reported |
| Bookmark that shares one name or number | Kept and reported |
| Text whose letters have no readable meaning | Cannot be searched for. Reported |

`checkRedaction` now also reads decoded streams and fonts, and returns no file if it finds removed text or unused characters.

**Tests.** `redactHidden.test.ts`, `quotedText.test.ts`.

## 3. Hidden layers in `sanitize`

**Effect.** High. Hidden content stayed, and became visible because the layers were removed around it. This happened in forms that take the layer from the page around them, with nested memberships, and with layers that only their usage settings turn off.

**Fix.** `backend/app/pdf_layers.py` decides visibility as ISO 32000-2 section 8.11 does when a document is opened for viewing at 100%: base state, automatic states, intent, memberships and expressions. It follows everything a page draws, with the resources that apply there. A form that means different things on two pages is written twice. Fonts and patterns that only hidden content selects are dropped. A membership that refers to itself counts as hidden.

**Tests.** `test_sanitize.py`, section "Layers".

## 4. Disguised actions in `sanitize`

**Effect.** High. An action that claimed to be a structure element was kept, for example one that launches a program. Unknown kinds were kept, too.

**Fix.** An action is judged by its place: whatever an annotation, form field or bookmark leads to must be one of the few allowed kinds, and loses all other entries. Structure elements are recognised by their place in the tag tree. Annotations that are hidden or not shown on screen are removed with their data, and so are form fields without a visible place.

**Tests.** `test_an_action_is_judged_by_where_it_is_used`, `test_removes_annotations_that_are_not_shown`, `test_removes_hidden_fields_with_their_values`.

## 5. Addresses built by formulas in `excel-to-pdf`

**Result.** Not a leak in the tested version. The test watches a folder while LibreOffice converts a workbook whose formulas build addresses of files in it with `INDIRECT`. No file is opened and no web request is made, with the settings of this project and also with a profile that trusts every place and always updates links. `Err:540` is LibreOffice refusing a link it understood; `#REF!` is an address it did not understand. Nothing had to be changed; the test guards against a later version that behaves differently.

**Found on the way.** Parts in UTF-32, or in UTF-16LE without a byte order mark, reached LibreOffice without being cleaned. LibreOffice loaded nothing from them in the test. They are now cleaned or refused.

**Tests.** `test_an_address_built_by_a_formula_opens_no_file`, `test_no_encoding_hides_a_reference`.

## 6. What stays open

- **Position and size of a black box** show how long the removed text was.
- **General values of a font** stay: name, box and heights in the descriptor, hinting programs. If a program computed them from the embedded letters only, they could hint at the shape of a missing one.
- **Fonts after `sanitize`.** Letters of a removed layer stay in a font that visible text also uses. `docs/API.md` says so.
- **Text drawn as shapes or pictures** cannot be compared with other pages. The user is told when a marked area has no readable text, but not when only a part of it is drawn that way.
- **Similar pictures.** Only identical picture data is recognised, not the same picture in another size or compression.
- **Bookmarks and notes** are compared by words. A paraphrase or a translation is not found.
- **Outdated objects.** The PDF library reads an older copy of an object if it comes later in the file. Redaction notices this through the comparison of the text. Other tools do not.
- **Fonts for predefined Chinese, Japanese and Korean encodings** are not cleaned when embedded; pages that use them become images.
- **Not tested:** Acrobat and other commercial viewers, fonts with several masters, and formula addresses in other LibreOffice versions than the one in the image.
