#!/usr/bin/env node

/**
 * YouTube Trends MCP Server
 *
 * Provides three tools:
 *   - trends_search        : Search YouTube for recent videos
 *   - trends_enrich_videos : Get detailed stats for video IDs
 *   - trends_rank           : Search → enrich → score → rank (all-in-one)
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { searchVideos, getVideoDetails } from "./youtube.js";
import { rankVideos } from "./scoring.js";

const server = new McpServer({
  name: "youtube-trends",
  version: "1.0.0",
});

// ---------------------------------------------------------------------------
// Tool 1: trends_search
// ---------------------------------------------------------------------------
server.tool(
  "trends_search",
  "YouTube Data API v3 search.list を使い、指定ジャンル・期間の動画IDリストを返す",
  {
    query: z.string().describe("検索クエリ（例: 転職）"),
    days: z.number().int().min(1).max(30).default(7).describe("過去何日以内"),
    maxResults: z
      .number()
      .int()
      .min(1)
      .max(50)
      .default(20)
      .describe("取得件数"),
    regionCode: z.string().length(2).default("JP").describe("地域コード"),
    language: z.string().default("ja").describe("言語コード"),
    shortsOnly: z
      .boolean()
      .default(true)
      .describe("Shortsのみ検索（#shortsヒントを付与）"),
  },
  async (params) => {
    try {
      const results = await searchVideos({
        query: params.query,
        days: params.days,
        maxResults: params.maxResults,
        regionCode: params.regionCode,
        language: params.language,
        shortsOnly: params.shortsOnly,
      });
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(
              { videoIds: results.map((r) => r.videoId), count: results.length },
              null,
              2
            ),
          },
        ],
      };
    } catch (err) {
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify({
              error: err instanceof Error ? err.message : String(err),
            }),
          },
        ],
        isError: true,
      };
    }
  }
);

// ---------------------------------------------------------------------------
// Tool 2: trends_enrich_videos
// ---------------------------------------------------------------------------
server.tool(
  "trends_enrich_videos",
  "videoId配列を受け取り、各動画の統計・詳細情報を返す",
  {
    videoIds: z
      .array(z.string())
      .min(1)
      .max(50)
      .describe("動画IDの配列（最大50）"),
  },
  async (params) => {
    try {
      const videos = await getVideoDetails(params.videoIds);
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify({ videos, count: videos.length }, null, 2),
          },
        ],
      };
    } catch (err) {
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify({
              error: err instanceof Error ? err.message : String(err),
            }),
          },
        ],
        isError: true,
      };
    }
  }
);

// ---------------------------------------------------------------------------
// Tool 3: trends_rank
// ---------------------------------------------------------------------------
server.tool(
  "trends_rank",
  "検索→詳細取得→スコアリング→ランキングを一発で実行。転職Shortsなどのトレンド動画を返す",
  {
    query: z.string().describe("検索クエリ（例: 転職）"),
    days: z.number().int().min(1).max(30).default(7).describe("過去何日以内"),
    maxResults: z
      .number()
      .int()
      .min(1)
      .max(50)
      .default(30)
      .describe("検索取得件数（スコアリング前）"),
    regionCode: z.string().length(2).default("JP").describe("地域コード"),
    language: z.string().default("ja").describe("言語コード"),
    shortsOnly: z
      .boolean()
      .default(true)
      .describe("Shorts（60秒以下）のみに絞る"),
    topN: z
      .number()
      .int()
      .min(1)
      .max(50)
      .default(10)
      .describe("返却するランキング件数"),
  },
  async (params) => {
    try {
      // Step 1: Search
      const searchResults = await searchVideos({
        query: params.query,
        days: params.days,
        maxResults: params.maxResults,
        regionCode: params.regionCode,
        language: params.language,
        shortsOnly: params.shortsOnly,
      });

      if (searchResults.length === 0) {
        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify({
                ranking: [],
                message: "該当する動画が見つかりませんでした",
              }),
            },
          ],
        };
      }

      // Step 2: Enrich
      const videoIds = searchResults.map((r) => r.videoId);
      const videos = await getVideoDetails(videoIds);

      // Step 3: Score & Rank
      const ranking = rankVideos(videos, {
        shortsOnly: params.shortsOnly,
        topN: params.topN,
      });

      // Phase 2 TODO: スナップショットDBに保存して差分増加率を計算

      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(
              {
                ranking: ranking.map((v, i) => ({ rank: i + 1, ...v })),
                totalCandidates: videos.length,
                filtered: ranking.length,
                query: params.query,
                days: params.days,
                shortsOnly: params.shortsOnly,
              },
              null,
              2
            ),
          },
        ],
      };
    } catch (err) {
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify({
              error: err instanceof Error ? err.message : String(err),
            }),
          },
        ],
        isError: true,
      };
    }
  }
);

// ---------------------------------------------------------------------------
// Start server
// ---------------------------------------------------------------------------
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("YouTube Trends MCP Server is running on stdio");
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
