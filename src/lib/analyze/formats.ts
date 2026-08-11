import type { Format } from "../types";

/**
 * Format classification is deliberately a set of ordered rules rather than a
 * model: it needs to be explainable ("this was called a thread because it opens
 * with 1/"), cheap enough to run on every post on every page load, and easy to
 * tune when your niche uses different conventions.
 *
 * First match wins, so the list runs from most specific to least.
 */
const RULES: Array<{ format: Format; test: RegExp }> = [
  // A thread announces itself, either with the emoji or an explicit promise.
  // "1/" with no denominator is as common as "1/7", so the count is optional.
  {
    format: "thread",
    test: /🧵|\ba thread\b|\bthread:\s|(?:^|\n)\s*1\s*\/\s*\d*\s+\S|\b1\/\d+\b|\bmini-?thread\b/i,
  },

  // "7 things", "5 lessons", or an actual numbered/bulleted body.
  {
    format: "listicle",
    test: /\b\d+\s+(?:things|ways|lessons|rules|tips|mistakes|reasons|habits|tools|steps|prompts|questions|ideas|examples)\b|(?:^|\n)\s*(?:\d+[.)]|[-–—•▪️→])\s+\S.*(?:\n\s*(?:\d+[.)]|[-–—•▪️→])\s+\S){1,}/im,
  },

  // Instructional framing — the promise is a repeatable procedure.
  {
    format: "how-to",
    test: /\bhow (?:i|we|to|you can)\b|\bhere'?s how\b|\bstep[- ]by[- ]step\b|\bthe playbook\b|\bmy process for\b|\bhow do you\b/i,
  },

  // Positions itself against the consensus.
  {
    format: "contrarian",
    test: /\bunpopular opinion\b|\bhot take\b|\bcontroversial\b|\bnobody (?:talks about|tells you|wants to (?:hear|admit))\b|\beveryone (?:is wrong|gets .{0,20}wrong)\b|\bstop (?:doing|using|writing|building)\b|\byou'?re doing .{0,20}wrong\b|\b(?:actually|honestly),? (?:no|it'?s not)\b|\bis (?:overrated|a lie|a myth)\b/i,
  },

  // Leads with a number that carries the argument.
  {
    format: "data-point",
    test: /\b\d{1,3}(?:\.\d+)?%|\$\d[\d,.]*(?:\s*(?:k|m|b|mm))?\b|\b\d[\d,]{3,}\b\s*(?:users|customers|signups|downloads|stars|requests|rows|tokens)|\b\d+x\b/i,
  },

  // First-person narrative with a time anchor.
  {
    format: "story",
    test: /\b(?:last (?:week|month|year|night)|two years ago|back in \d{4}|when i (?:was|started|first)|in \d{4},? i)\b|\bi (?:spent|shipped|quit|failed|lost|learned|tried) \b/i,
  },

  // Genuinely asking, not rhetorically.
  {
    format: "question",
    test: /\?\s*$|^(?:what|why|how|which|who|when|would|does|do|is|are|has|have|can|should)\b[^.!]*\?/i,
  },

  // A list of links or an explicit "save this".
  {
    format: "resource",
    test: /\bbookmark this\b|\bsave this\b|\bfree (?:tools?|resources?|templates?|course)\b|\bhere'?s the (?:link|repo|template|doc)\b|\bopen[- ]source\b|(?:https?:\/\/\S+.*){2,}/i,
  },

  // Shipping news.
  {
    format: "announcement",
    test: /\b(?:launching|launched|introducing|announcing|shipping|shipped|now (?:available|live|open)|we'?re (?:live|out of beta)|v\d+\.\d+ is (?:out|here))\b|\bjust (?:shipped|launched|released)\b/i,
  },
];

/** Anything that matches nothing above is a plain observation. */
const DEFAULT_FORMAT: Format = "observation";

export function classifyFormat(text: string): Format {
  for (const rule of RULES) {
    if (rule.test.test(text)) return rule.format;
  }
  return DEFAULT_FORMAT;
}

/**
 * The hook is the part that has to stop the scroll — in practice the first
 * line, or the first sentence when the post is a single paragraph.
 */
export function extractHook(text: string, maxLength = 140): string {
  const firstLine = text.split(/\r?\n/).map((l) => l.trim()).find(Boolean) ?? "";

  // A long opening paragraph carries several sentences; only the first is hook.
  let hook = firstLine;
  if (firstLine.length > maxLength) {
    const sentence = firstLine.match(/^.*?[.!?](?=\s|$)/)?.[0];
    hook = sentence && sentence.length <= maxLength ? sentence : firstLine;
  }

  hook = hook.replace(/\s+/g, " ").trim();
  return hook.length > maxLength ? `${hook.slice(0, maxLength - 1).trimEnd()}…` : hook;
}

/**
 * Strip the specifics out of a hook so it can be reused as a template.
 * "I spent 6 months building X" → "I spent [number] months building [thing]".
 * Imperfect by design — it's a writing prompt, not a mail merge.
 */
export function hookTemplate(hook: string): string {
  return hook
    .replace(/https?:\/\/\S+/g, "[link]")
    .replace(/@\w+/g, "[person]")
    .replace(/\$\d[\d,.]*(?:\s*(?:k|m|b|mm))?\b/gi, "[amount]")
    .replace(/\b\d{1,3}(?:\.\d+)?%/g, "[percent]")
    .replace(/\b\d[\d,]*\b/g, "[number]")
    .replace(/#\w+/g, "[topic]")
    .replace(/\s+/g, " ")
    .trim();
}
