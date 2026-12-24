/** Glyph names of the font formats in a PDF, and what they stand for. */

const list = (text: string): readonly string[] => text.split(" ");

/** The strings that every CFF font knows by number. */
export const CFF_STRINGS = list(
  ".notdef space exclam quotedbl numbersign dollar percent ampersand quoteright parenleft parenright asterisk plus comma hyphen period " +
  "slash zero one two three four five six seven eight nine colon semicolon less equal greater question at A B C D E F G H I J K L M N " +
  "O P Q R S T U V W X Y Z bracketleft backslash bracketright asciicircum underscore quoteleft a b c d e f g h i j k l m n o p q r s t " +
  "u v w x y z braceleft bar braceright asciitilde exclamdown cent sterling fraction yen florin section currency quotesingle " +
  "quotedblleft guillemotleft guilsinglleft guilsinglright fi fl endash dagger daggerdbl periodcentered paragraph bullet " +
  "quotesinglbase quotedblbase quotedblright guillemotright ellipsis perthousand questiondown grave acute circumflex tilde macron " +
  "breve dotaccent dieresis ring cedilla hungarumlaut ogonek caron emdash AE ordfeminine Lslash Oslash OE ordmasculine ae dotlessi " +
  "lslash oslash oe germandbls onesuperior logicalnot mu trademark Eth onehalf plusminus Thorn onequarter divide brokenbar degree " +
  "thorn threequarters twosuperior registered minus eth multiply threesuperior copyright Aacute Acircumflex Adieresis Agrave Aring " +
  "Atilde Ccedilla Eacute Ecircumflex Edieresis Egrave Iacute Icircumflex Idieresis Igrave Ntilde Oacute Ocircumflex Odieresis Ograve " +
  "Otilde Scaron Uacute Ucircumflex Udieresis Ugrave Yacute Ydieresis Zcaron aacute acircumflex adieresis agrave aring atilde ccedilla " +
  "eacute ecircumflex edieresis egrave iacute icircumflex idieresis igrave ntilde oacute ocircumflex odieresis ograve otilde scaron " +
  "uacute ucircumflex udieresis ugrave yacute ydieresis zcaron exclamsmall Hungarumlautsmall dollaroldstyle dollarsuperior " +
  "ampersandsmall Acutesmall parenleftsuperior parenrightsuperior twodotenleader onedotenleader zerooldstyle oneoldstyle twooldstyle " +
  "threeoldstyle fouroldstyle fiveoldstyle sixoldstyle sevenoldstyle eightoldstyle nineoldstyle commasuperior threequartersemdash " +
  "periodsuperior questionsmall asuperior bsuperior centsuperior dsuperior esuperior isuperior lsuperior msuperior nsuperior osuperior " +
  "rsuperior ssuperior tsuperior ff ffi ffl parenleftinferior parenrightinferior Circumflexsmall hyphensuperior Gravesmall Asmall " +
  "Bsmall Csmall Dsmall Esmall Fsmall Gsmall Hsmall Ismall Jsmall Ksmall Lsmall Msmall Nsmall Osmall Psmall Qsmall Rsmall Ssmall " +
  "Tsmall Usmall Vsmall Wsmall Xsmall Ysmall Zsmall colonmonetary onefitted rupiah Tildesmall exclamdownsmall centoldstyle Lslashsmall " +
  "Scaronsmall Zcaronsmall Dieresissmall Brevesmall Caronsmall Dotaccentsmall Macronsmall figuredash hypheninferior Ogoneksmall " +
  "Ringsmall Cedillasmall questiondownsmall oneeighth threeeighths fiveeighths seveneighths onethird twothirds zerosuperior " +
  "foursuperior fivesuperior sixsuperior sevensuperior eightsuperior ninesuperior zeroinferior oneinferior twoinferior threeinferior " +
  "fourinferior fiveinferior sixinferior seveninferior eightinferior nineinferior centinferior dollarinferior periodinferior " +
  "commainferior Agravesmall Aacutesmall Acircumflexsmall Atildesmall Adieresissmall Aringsmall AEsmall Ccedillasmall Egravesmall " +
  "Eacutesmall Ecircumflexsmall Edieresissmall Igravesmall Iacutesmall Icircumflexsmall Idieresissmall Ethsmall Ntildesmall " +
  "Ogravesmall Oacutesmall Ocircumflexsmall Otildesmall Odieresissmall OEsmall Oslashsmall Ugravesmall Uacutesmall Ucircumflexsmall " +
  "Udieresissmall Yacutesmall Thornsmall Ydieresissmall 001.000 001.001 001.002 001.003 Black Bold Book Light Medium Regular Roman " +
  "Semibold",
);

const NOTDEF = ".notdef";
/** Names from code 32 on. */
const table = (text: string): readonly string[] => [...Array.from({ length: 32 }, () => NOTDEF), ...list(text)];

export const STANDARD_ENCODING = table(
  "space exclam quotedbl numbersign dollar percent ampersand quoteright parenleft parenright asterisk plus comma hyphen period slash " +
  "zero one two three four five six seven eight nine colon semicolon less equal greater question at A B C D E F G H I J K L M N O P Q " +
  "R S T U V W X Y Z bracketleft backslash bracketright asciicircum underscore quoteleft a b c d e f g h i j k l m n o p q r s t u v w " +
  "x y z braceleft bar braceright asciitilde .notdef .notdef .notdef .notdef .notdef .notdef .notdef .notdef .notdef .notdef .notdef " +
  ".notdef .notdef .notdef .notdef .notdef .notdef .notdef .notdef .notdef .notdef .notdef .notdef .notdef .notdef .notdef .notdef " +
  ".notdef .notdef .notdef .notdef .notdef .notdef .notdef exclamdown cent sterling fraction yen florin section currency quotesingle " +
  "quotedblleft guillemotleft guilsinglleft guilsinglright fi fl .notdef endash dagger daggerdbl periodcentered .notdef paragraph " +
  "bullet quotesinglbase quotedblbase quotedblright guillemotright ellipsis perthousand .notdef questiondown .notdef grave acute " +
  "circumflex tilde macron breve dotaccent dieresis .notdef ring cedilla .notdef hungarumlaut ogonek caron emdash .notdef .notdef " +
  ".notdef .notdef .notdef .notdef .notdef .notdef .notdef .notdef .notdef .notdef .notdef .notdef .notdef .notdef AE .notdef " +
  "ordfeminine .notdef .notdef .notdef .notdef Lslash Oslash OE ordmasculine .notdef .notdef .notdef .notdef .notdef ae .notdef " +
  ".notdef .notdef dotlessi .notdef .notdef lslash oslash oe germandbls .notdef .notdef .notdef .notdef",
);
const WIN_ANSI = table(
  "space exclam quotedbl numbersign dollar percent ampersand quotesingle parenleft parenright asterisk plus comma hyphen period slash " +
  "zero one two three four five six seven eight nine colon semicolon less equal greater question at A B C D E F G H I J K L M N O P Q " +
  "R S T U V W X Y Z bracketleft backslash bracketright asciicircum underscore grave a b c d e f g h i j k l m n o p q r s t u v w x y " +
  "z braceleft bar braceright asciitilde bullet Euro bullet quotesinglbase florin quotedblbase ellipsis dagger daggerdbl circumflex " +
  "perthousand Scaron guilsinglleft OE bullet Zcaron bullet bullet quoteleft quoteright quotedblleft quotedblright bullet endash " +
  "emdash tilde trademark scaron guilsinglright oe bullet zcaron Ydieresis space exclamdown cent sterling currency yen brokenbar " +
  "section dieresis copyright ordfeminine guillemotleft logicalnot hyphen registered macron degree plusminus twosuperior threesuperior acute mu paragraph " +
  "periodcentered cedilla onesuperior ordmasculine guillemotright onequarter onehalf threequarters questiondown Agrave Aacute Acircumflex Atilde " +
  "Adieresis Aring AE Ccedilla Egrave Eacute Ecircumflex Edieresis Igrave Iacute Icircumflex Idieresis Eth Ntilde Ograve Oacute " +
  "Ocircumflex Otilde Odieresis multiply Oslash Ugrave Uacute Ucircumflex Udieresis Yacute Thorn germandbls agrave aacute acircumflex " +
  "atilde adieresis aring ae ccedilla egrave eacute ecircumflex edieresis igrave iacute icircumflex idieresis eth ntilde ograve oacute " +
  "ocircumflex otilde odieresis divide oslash ugrave uacute ucircumflex udieresis yacute thorn ydieresis",
);
const MAC_ROMAN = table(
  "space exclam quotedbl numbersign dollar percent ampersand quotesingle parenleft parenright asterisk plus comma hyphen period slash " +
  "zero one two three four five six seven eight nine colon semicolon less equal greater question at A B C D E F G H I J K L M N O P Q " +
  "R S T U V W X Y Z bracketleft backslash bracketright asciicircum underscore grave a b c d e f g h i j k l m n o p q r s t u v w x y " +
  "z braceleft bar braceright asciitilde bullet Adieresis Aring Ccedilla Eacute Ntilde Odieresis Udieresis aacute agrave acircumflex " +
  "adieresis atilde aring ccedilla eacute egrave ecircumflex edieresis iacute igrave icircumflex idieresis ntilde oacute ograve " +
  "ocircumflex odieresis otilde uacute ugrave ucircumflex udieresis dagger degree cent sterling section bullet paragraph germandbls " +
  "registered copyright trademark acute dieresis notequal AE Oslash infinity plusminus lessequal greaterequal yen mu partialdiff " +
  "summation product pi integral ordfeminine ordmasculine Omega ae oslash questiondown exclamdown logicalnot radical florin " +
  "approxequal Delta guillemotleft guillemotright ellipsis space Agrave Atilde Otilde OE oe endash emdash quotedblleft quotedblright " +
  "quoteleft quoteright divide lozenge ydieresis Ydieresis fraction currency guilsinglleft guilsinglright fi fl daggerdbl " +
  "periodcentered quotesinglbase quotedblbase perthousand Acircumflex Ecircumflex Aacute Edieresis Egrave Iacute Icircumflex Idieresis " +
  "Igrave Oacute Ocircumflex apple Ograve Uacute Ucircumflex Ugrave dotlessi circumflex tilde macron breve dotaccent ring cedilla " +
  "hungarumlaut ogonek caron",
);

/** Undefined for an encoding that is not known here. */
export function baseEncoding(name: string): readonly string[] | undefined {
  return { StandardEncoding: STANDARD_ENCODING, WinAnsiEncoding: WIN_ANSI, MacRomanEncoding: MAC_ROMAN }[name];
}

const ACCENTS: Readonly<Record<string, string>> = {
  grave: "\u0300", acute: "\u0301", circumflex: "\u0302", tilde: "\u0303", macron: "\u0304", breve: "\u0306", dotaccent: "\u0307",
  dieresis: "\u0308", hookabove: "\u0309", ring: "\u030a", hungarumlaut: "\u030b", caron: "\u030c", horn: "\u031b", dotbelow: "\u0323",
  commaaccent: "\u0326", cedilla: "\u0327", ogonek: "\u0328",
};
const MORE: Readonly<Record<string, string>> = {
  fi: "\ufb01", fl: "\ufb02", ff: "\ufb00", ffi: "\ufb03", ffl: "\ufb04", dcroat: "đ", Dcroat: "Đ", dong: "₫", minus: "\u2212", dotlessi: "ı",
  Lslash: "Ł", lslash: "ł", fraction: "\u2044", quoteright: "\u2019", quoteleft: "\u2018", nbspace: " ", ...ACCENTS,
};

let known: Map<string, string> | undefined;
function knownNames(): Map<string, string> {
  if (known) return known;
  known = new Map(Object.entries(MORE));
  for (const [encoding, table] of [["macintosh", MAC_ROMAN], ["windows-1252", WIN_ANSI]] as const) {
    const text = new TextDecoder(encoding).decode(Uint8Array.from({ length: 256 }, (_, code) => code));
    table.forEach((name, code) => name !== NOTDEF && known?.set(name, text[code]));
  }
  for (const [name, text] of [["space", " "], ["hyphen", "-"], ["bullet", "\u2022"], ["macron", "\u00af"]]) known.set(name, text);
  return known;
}

/** The text a glyph name stands for, such as "ecircumflexacute" or "uni1EA5". */
export function nameToText(name: string): string | undefined {
  const plain = name.replace(/\..*$/, "");
  if (!plain) return undefined;
  const direct = knownNames().get(plain);
  if (direct !== undefined) return direct;
  const units = /^uni((?:[0-9A-F]{4})+)$/.exec(plain)?.[1].match(/.{4}/g) ?? /^u([0-9A-F]{4,6})$/.exec(plain)?.slice(1);
  if (units) return units.every((unit) => parseInt(unit, 16) <= 0x10ffff) ? String.fromCodePoint(...units.map((unit) => parseInt(unit, 16))) : undefined;
  let marks = plain.slice(1);
  let text = plain[0];
  if (!/^[A-Za-z]$/.test(text)) return undefined;
  while (marks) {
    const accent = Object.keys(ACCENTS).find((key) => marks.startsWith(key));
    if (!accent) return undefined;
    text += ACCENTS[accent];
    marks = marks.slice(accent.length);
  }
  return text.normalize("NFC");
}

/**
 * True for a name that describes the glyph. Others, such as "g12", were made up
 * by a program, often by counting, and then tell in which order glyphs were used.
 */
export const isMeaningfulName = (name: string): boolean => /^[A-Za-z]{4,}(\.[A-Za-z]+)?$/.test(name) || nameToText(name) !== undefined;
