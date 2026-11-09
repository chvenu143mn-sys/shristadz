export type VideoCandidate = {
  id: string;
  score: number;
  category?: string;
  creatorId: string;
  createdAt: number;
};

export type RankOptions = {
  exploreRatio?: number;
};

const DEFAULT_EXPLORE_RATIO = 0.1;
const MAX_CONSECUTIVE_SAME_CATEGORY = 2;
const DIVERSITY_WINDOW = 10;
const MAX_SAME_CATEGORY_IN_WINDOW = 3;

const byScoreDesc = (a: VideoCandidate, b: VideoCandidate): number => {
  if (b.score !== a.score) return b.score - a.score;
  return b.createdAt - a.createdAt;
};

const canPlace = (result: VideoCandidate[], item: VideoCandidate): boolean => {
  if (!item.category) return true;

  let run = 0;
  for (let i = result.length - 1; i >= 0 && result[i].category === item.category; i -= 1) {
    run += 1;
  }
  if (run >= MAX_CONSECUTIVE_SAME_CATEGORY) return false;

  const start = Math.max(0, result.length - (DIVERSITY_WINDOW - 1));
  let inWindow = 0;
  for (let i = start; i < result.length; i += 1) {
    if (result[i].category === item.category) inWindow += 1;
  }
  return inWindow < MAX_SAME_CATEGORY_IN_WINDOW;
};

const enforceDiversity = (items: VideoCandidate[]): VideoCandidate[] => {
  const result: VideoCandidate[] = [];
  const queue = [...items];
  while (queue.length > 0) {
    const index = queue.findIndex((item) => canPlace(result, item));
    const [next] = index === -1 ? queue.splice(0, 1) : queue.splice(index, 1);
    result.push(next);
  }
  return result;
};

const allocateExploration = (ranked: VideoCandidate[], exploreRatio: number): VideoCandidate[] => {
  const count = Math.floor(Math.max(0, Math.min(1, exploreRatio)) * ranked.length);
  if (count <= 0) return ranked;

  const byScoreAsc = (a: VideoCandidate, b: VideoCandidate): number =>
    a.score - b.score || a.createdAt - b.createdAt;
  const sortedAsc = [...ranked].sort(byScoreAsc);
  const pool = new Set(sortedAsc.slice(0, count).map((item) => item.id));
  const front = ranked.filter((item) => !pool.has(item.id));
  const tail = sortedAsc.slice(0, count);
  return [...front, ...tail];
};

export function rankVideos(items: VideoCandidate[], opts: RankOptions = {}): string[] {
  const sorted = [...items].sort(byScoreDesc);
  const diverse = enforceDiversity(sorted);
  const exploreRatio = opts.exploreRatio ?? DEFAULT_EXPLORE_RATIO;
  return allocateExploration(diverse, exploreRatio).map((item) => item.id);
}
