/**
 * YouTube Data API v3 client utilities
 */

// --- Types ---

export interface SearchParams {
  query: string;
  days: number;
  maxResults: number;
  regionCode: string;
  language: string;
  shortsOnly: boolean;
}

export interface SearchResultItem {
  videoId: string;
}

export interface VideoDetails {
  videoId: string;
  title: string;
  channelTitle: string;
  publishedAt: string;
  durationSeconds: number;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  url: string;
  tags: string[];
}

// --- YouTube API response types (partial) ---

interface YouTubeSearchItem {
  id: { videoId: string };
}

interface YouTubeSearchResponse {
  items?: YouTubeSearchItem[];
  error?: { message: string; code: number };
}

interface YouTubeVideoItem {
  id: string;
  snippet: {
    title: string;
    channelTitle: string;
    publishedAt: string;
    tags?: string[];
  };
  contentDetails: {
    duration: string; // ISO 8601
  };
  statistics: {
    viewCount?: string;
    likeCount?: string;
    commentCount?: string;
  };
}

interface YouTubeVideosResponse {
  items?: YouTubeVideoItem[];
  error?: { message: string; code: number };
}

// --- Utilities ---

/**
 * Parse ISO 8601 duration (e.g. "PT1M30S", "PT3H2M10S") to seconds.
 */
export function parseDuration(iso8601: string): number {
  const match = iso8601.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;
  const hours = parseInt(match[1] || "0", 10);
  const minutes = parseInt(match[2] || "0", 10);
  const seconds = parseInt(match[3] || "0", 10);
  return hours * 3600 + minutes * 60 + seconds;
}

function getApiKey(): string {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) {
    throw new Error(
      "YOUTUBE_API_KEY environment variable is not set. " +
        "Get a key at https://console.cloud.google.com/apis/credentials"
    );
  }
  return key;
}

// --- API calls ---

/**
 * Search YouTube videos using search.list endpoint.
 */
export async function searchVideos(
  params: SearchParams
): Promise<SearchResultItem[]> {
  const apiKey = getApiKey();
  const now = new Date();
  const publishedAfter = new Date(
    now.getTime() - params.days * 24 * 60 * 60 * 1000
  );

  // Build query — add #shorts hint when shortsOnly for better results
  let q = params.query;
  if (params.shortsOnly && !q.toLowerCase().includes("#shorts")) {
    q = `${q} #shorts`;
  }

  const urlParams = new URLSearchParams({
    part: "id",
    type: "video",
    order: "date",
    q,
    maxResults: String(params.maxResults),
    regionCode: params.regionCode,
    relevanceLanguage: params.language,
    publishedAfter: publishedAfter.toISOString(),
    key: apiKey,
  });

  const res = await fetch(
    `https://www.googleapis.com/youtube/v3/search?${urlParams}`
  );
  const data = (await res.json()) as YouTubeSearchResponse;

  if (data.error) {
    throw new Error(
      `YouTube search API error (${data.error.code}): ${data.error.message}`
    );
  }

  return (data.items ?? []).map((item) => ({
    videoId: item.id.videoId,
  }));
}

/**
 * Get video details using videos.list endpoint.
 * Accepts up to 50 video IDs per call (API limit).
 */
export async function getVideoDetails(
  videoIds: string[]
): Promise<VideoDetails[]> {
  if (videoIds.length === 0) return [];
  if (videoIds.length > 50) {
    throw new Error("videos.list accepts at most 50 IDs per request");
  }

  const apiKey = getApiKey();

  const urlParams = new URLSearchParams({
    part: "snippet,contentDetails,statistics",
    id: videoIds.join(","),
    key: apiKey,
  });

  const res = await fetch(
    `https://www.googleapis.com/youtube/v3/videos?${urlParams}`
  );
  const data = (await res.json()) as YouTubeVideosResponse;

  if (data.error) {
    throw new Error(
      `YouTube videos API error (${data.error.code}): ${data.error.message}`
    );
  }

  return (data.items ?? []).map((item) => ({
    videoId: item.id,
    title: item.snippet.title,
    channelTitle: item.snippet.channelTitle,
    publishedAt: item.snippet.publishedAt,
    durationSeconds: parseDuration(item.contentDetails.duration),
    viewCount: Number(item.statistics.viewCount ?? 0),
    likeCount: Number(item.statistics.likeCount ?? 0),
    commentCount: Number(item.statistics.commentCount ?? 0),
    url: `https://www.youtube.com/watch?v=${item.id}`,
    tags: item.snippet.tags ?? [],
  }));
}
