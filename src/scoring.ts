/**
 * Trend scoring and ranking logic
 */

import type { VideoDetails } from "./youtube.js";

export interface RankedVideo extends VideoDetails {
  daysSincePublish: number;
  viewsPerDay: number;
  engagementRate: number;
  freshnessBonus: number;
  trendScore: number;
  scoreReason: string;
}

export interface RankParams {
  shortsOnly: boolean;
  topN: number;
}

/**
 * Score and rank videos according to the trend formula.
 *
 * trendScore = viewsPerDay * (1 + 3*engagementRate) * freshnessBonus * shortsBonus
 *
 * - daysSincePublish = max(1, floor((now - publishedAt) / 1day))
 * - viewsPerDay = viewCount / daysSincePublish
 * - engagementRate = (likeCount + commentCount) / max(1, viewCount)
 * - freshnessBonus = exp(-daysSincePublish / 7)
 * - shortsBonus = durationSeconds <= 60 ? 1 : 0  (only applied when shortsOnly)
 */
export function rankVideos(
  videos: VideoDetails[],
  params: RankParams
): RankedVideo[] {
  const now = Date.now();
  const oneDay = 24 * 60 * 60 * 1000;

  let scored = videos.map((v) => {
    const daysSincePublish = Math.max(
      1,
      Math.floor((now - new Date(v.publishedAt).getTime()) / oneDay)
    );
    const viewsPerDay = v.viewCount / daysSincePublish;
    const engagementRate =
      (v.likeCount + v.commentCount) / Math.max(1, v.viewCount);
    const freshnessBonus = Math.exp(-daysSincePublish / 7);
    const isShort = v.durationSeconds <= 60;
    const shortsBonus = params.shortsOnly ? (isShort ? 1 : 0) : 1;

    const trendScore =
      viewsPerDay * (1 + 3 * engagementRate) * freshnessBonus * shortsBonus;

    // Build human-readable reason
    const reasons: string[] = [];
    reasons.push(
      `投稿${daysSincePublish}日で${viewsPerDay.toFixed(0)}views/day`
    );
    if (engagementRate > 0.05) {
      reasons.push(`高ER(${(engagementRate * 100).toFixed(1)}%)`);
    }
    if (daysSincePublish <= 3) {
      reasons.push("新着ボーナス");
    }
    if (isShort) {
      reasons.push("Shorts");
    }

    return {
      ...v,
      daysSincePublish,
      viewsPerDay: Math.round(viewsPerDay * 100) / 100,
      engagementRate: Math.round(engagementRate * 10000) / 10000,
      freshnessBonus: Math.round(freshnessBonus * 10000) / 10000,
      trendScore: Math.round(trendScore * 100) / 100,
      scoreReason: reasons.join("、"),
    };
  });

  // Filter out non-shorts when shortsOnly
  if (params.shortsOnly) {
    scored = scored.filter((v) => v.durationSeconds <= 60);
  }

  // Sort by trendScore descending
  scored.sort((a, b) => b.trendScore - a.trendScore);

  // Return topN
  return scored.slice(0, params.topN);
}
