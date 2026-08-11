import type { ScoredPost, Topic } from "../types";
import { median } from "./engagement";

const STOPWORDS = new Set(
  `a about above after again against all am an and any are aren't as at be because been before
   being below between both but by can cannot could couldn't did didn't do does doesn't doing
   don't down during each few for from further had hadn't has hasn't have haven't having he he'd
   he'll he's her here here's hers herself him himself his how how's i i'd i'll i'm i've if in into
   is isn't it it's its itself let's me more most mustn't my myself no nor not of off on once only
   or other ought our ours ourselves out over own same shan't she she'd she'll she's should
   shouldn't so some such than that that's the their theirs them themselves then there there's
   these they they'd they'll they're they've this those through to too under until up very was
   wasn't we we'd we'll we're we've were weren't what what's when when's where where's which while
   who who's whom why why's with won't would wouldn't you you'd you'll you're you've your yours
   yourself yourselves
   just really actually literally basically still even also get got go going make makes made take
   takes new use used using thing things way ways lot lots one two three every never always
   something anything nothing everyone someone people someone's another back much many able
   rt amp http https com www re ve ll don doesn isn wasn didn couldn shouldn wouldn

   time times year years month months week weeks day days hour hours minute minutes today
   yesterday tomorrow ago now soon later next last first second third

   read write wrote writing writes took taken taking put puts keep keeps kept come comes came
   look looks looking want wants wanted need needs needed know knows knew think thinks thought
   say says said tell tells told ask asks asked find finds found give gives gave show shows
   showed seem seems felt feel turn turns run runs ran try tries tried spent spend spending
   pay pays paid paying works working worked done gets getting went let lets sees seen looked

   part parts point points case cases kind sort bit bits place places side sides guy guys
   whether box boxes stuff someone anybody nobody everybody number numbers`
    .split(/\s+/)
    .filter(Boolean),
);

/**
 * Words that are too generic to *be* a topic, but perfectly fine *inside* one.
 * "good" alone tells you nothing; "good first issue" is a real thing. So these
 * are barred from standing alone as a term while still allowed to open or close
 * a phrase — which a single flat stopword list can't express.
 */
const WEAK_TERMS = new Set(
  `good bad great best better worse worst nice cool fine okay high low big small large
   long short hard easy simple complex right wrong sure real true false full empty half
   top bottom whole main key per set sets will shall might must next previous
   left open close above below along around across within upon among`
    .split(/\s+/)
    .filter(Boolean),
);

const MIN_TERM_LENGTH = 3;
const MAX_NGRAM = 3;

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/@\w+/g, " ")
    .replace(/[^\p{L}\p{N}#+.\-\s]/gu, " ")
    // Keep "node.js" and "c++" intact but drop trailing sentence punctuation.
    .replace(/(?<=\p{L})[.\-]+(?=\s|$)/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function isCandidate(token: string): boolean {
  if (token.length < MIN_TERM_LENGTH) return false;
  if (STOPWORDS.has(token)) return false;
  if (/^\d+$/.test(token)) return false;
  return true;
}

/** All 1..3-grams in a post, each counted at most once per post. */
function ngrams(tokens: string[]): Set<string> {
  const out = new Set<string>();

  for (let i = 0; i < tokens.length; i++) {
    if (isCandidate(tokens[i]) && !WEAK_TERMS.has(tokens[i])) out.add(tokens[i]);

    for (let n = 2; n <= MAX_NGRAM && i + n <= tokens.length; n++) {
      const window = tokens.slice(i, i + n);
      // A phrase may contain stopwords in the middle ("cost of inference") but
      // must not start or end on one, or we get grammatical noise.
      if (!isCandidate(window[0]) || !isCandidate(window[n - 1])) continue;
      if (window.some((t) => t.length < 2)) continue;
      out.add(window.join(" "));
    }
  }

  return out;
}

export interface TopicOptions {
  /** Ignore terms appearing in fewer posts than this. */
  minPosts?: number;
  limit?: number;
}

/**
 * Rank what the corpus is actually talking about.
 *
 * Frequency alone surfaces filler, so each term is scored on three things:
 * how many posts use it, how much better those posts performed than the corpus
 * median (`lift`), and whether usage is concentrated in the recent half of the
 * window (`momentum`). A term that's common but flat is not a content idea.
 */
export function extractTopics(posts: ScoredPost[], options: TopicOptions = {}): Topic[] {
  // Three posts is the floor for a median to mean anything at all; above a few
  // hundred posts the bar rises with the corpus, but never past 8 or genuinely
  // niche themes get squeezed out of a large archive.
  const minPosts =
    options.minPosts ?? Math.max(3, Math.min(8, Math.round(posts.length * 0.02)));
  const limit = options.limit ?? 40;
  if (posts.length === 0) return [];

  const times = posts.map((p) => Date.parse(p.createdAt)).sort((a, b) => a - b);
  const midpoint = times[Math.floor(times.length / 2)];
  const corpusMedian = Math.max(median(posts.map((p) => p.engagement)), 1);

  // term -> indexes of the posts containing it
  const index = new Map<string, number[]>();
  posts.forEach((post, i) => {
    for (const term of ngrams(tokenize(post.text))) {
      const list = index.get(term);
      if (list) list.push(i);
      else index.set(term, [i]);
    }
  });

  let topics: Topic[] = [];
  for (const [term, postIdx] of index) {
    if (postIdx.length < minPosts) continue;
    const group = postIdx.map((i) => posts[i]);
    const recent = group.filter((p) => Date.parse(p.createdAt) >= midpoint).length;

    topics.push({
      term,
      posts: group.length,
      engagement: group.reduce((sum, p) => sum + p.engagement, 0),
      lift: median(group.map((p) => p.engagement)) / corpusMedian,
      momentum: recent / group.length,
      examplePostIds: [...group]
        .sort((a, b) => b.outlier - a.outlier)
        .slice(0, 3)
        .map((p) => p.id),
    });
  }

  topics = dropSubsumedTerms(topics, index);
  return topics.sort((a, b) => topicScore(b) - topicScore(a)).slice(0, limit);
}

/**
 * How much evidence a term needs before its measured lift is taken at face
 * value. At 4 posts the lift counts half; by 20 it counts ~83%.
 */
const LIFT_SHRINKAGE = 4;

/** Multi-word phrases name a topic; bare words usually just co-occur with one. */
const PHRASE_BONUS = 1.25;

/**
 * Ranking signal, deliberately not the same as the reported `lift`.
 *
 * Three corrections on top of raw frequency. Volume is log-damped so one very
 * common term can't dominate. Lift is shrunk toward 1 in proportion to how few
 * posts back it — a three-post term whose median happens to be high is noise,
 * not a trend, and without this the top of the list is entirely such terms.
 * Phrases get a small edge over single words because "prompt caching" is a
 * topic and "caching" is a word that appears near one.
 */
export function topicScore(t: Topic): number {
  const confidence = t.posts / (t.posts + LIFT_SHRINKAGE);
  const adjustedLift = 1 + (t.lift - 1) * confidence;
  const phrase = t.term.includes(" ") ? PHRASE_BONUS : 1;

  return Math.log1p(t.posts) * Math.max(adjustedLift, 0.1) * (0.6 + 0.8 * t.momentum) * phrase;
}

/**
 * "context window" and "context" will both surface, and the bare unigram is the
 * less useful of the two. Drop a short term when a longer one covers most of the
 * same posts.
 */
function dropSubsumedTerms(topics: Topic[], index: Map<string, number[]>): Topic[] {
  const byLength = [...topics].sort(
    (a, b) => b.term.split(" ").length - a.term.split(" ").length,
  );
  const dropped = new Set<string>();

  for (const longer of byLength) {
    const longWords = longer.term.split(" ");
    if (longWords.length === 1) continue;
    const longPosts = new Set(index.get(longer.term) ?? []);

    for (const shorter of topics) {
      if (shorter.term === longer.term || dropped.has(shorter.term)) continue;
      if (!longer.term.includes(shorter.term)) continue;

      const shortPosts = index.get(shorter.term) ?? [];
      const overlap = shortPosts.filter((i) => longPosts.has(i)).length;
      if (overlap / Math.max(shortPosts.length, 1) >= 0.8) dropped.add(shorter.term);
    }
  }

  return topics.filter((t) => !dropped.has(t.term));
}
