import type { ToolItem } from "../tools";

/** Lower case, no diacritics, đ as d, punctuation as single spaces. */
export function foldText(text: string) {
  return text
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Format names. A query that is only one of these lists the tool that makes a PDF first. */
const FORMATS = new Set(
  "doc docx word xls xlsx excel ppt pptx powerpoint jpg jpeg png webp bmp svg txt md markdown html htm".split(" "),
);
const TO_PDF = "to-pdf";

enum Rank {
  FormatToPdf,
  NamePrefix,
  AliasPrefix,
  NameWords,
  AliasWords,
  MixedWords,
  Description,
  None,
}

interface FoldedTool {
  name: string;
  aliases: string[];
  description: string;
}

const foldedTools = new WeakMap<ToolItem, FoldedTool>();

function folded(tool: ToolItem) {
  let entry = foldedTools.get(tool);
  if (!entry) {
    entry = {
      name: foldText(tool.title),
      aliases: tool.aliases.map(foldText),
      description: foldText(tool.description),
    };
    foldedTools.set(tool, entry);
  }
  return entry;
}

/** Every query word starts a word of the text, in any order. */
function hasWords(text: string, words: string[]) {
  const padded = ` ${text}`;
  return words.every((word) => padded.includes(` ${word}`));
}

function rank(tool: ToolItem, query: string): Rank {
  const { name, aliases, description } = folded(tool);
  const words = query.split(" ");
  let result = Rank.None;
  if (name.startsWith(query)) result = Rank.NamePrefix;
  else if (aliases.some((alias) => alias.startsWith(query))) result = Rank.AliasPrefix;
  else if (hasWords(name, words)) result = Rank.NameWords;
  else if (aliases.some((alias) => hasWords(alias, words))) result = Rank.AliasWords;
  else if (hasWords([name, ...aliases].join(" "), words)) result = Rank.MixedWords;
  else if (hasWords(description, words)) result = Rank.Description;

  const isFormatMatch = FORMATS.has(query) && result < Rank.Description;
  return isFormatMatch && tool.category === TO_PDF ? Rank.FormatToPdf : result;
}

/** Best match first. Equal matches keep the order of the list. */
export function searchTools(tools: readonly ToolItem[], text: string): ToolItem[] {
  const query = foldText(text);
  if (!query) return [];
  return tools
    .map((tool) => ({ tool, rank: rank(tool, query) }))
    .filter((match) => match.rank !== Rank.None)
    .sort((a, b) => a.rank - b.rank)
    .map((match) => match.tool);
}
