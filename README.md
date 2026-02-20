# YouTube Trends MCP Server

YouTube Data API v3 を使って「特定ジャンルの Shorts で直近伸びている動画」を検出する MCP サーバー。Claude Desktop からツールとして呼び出せます。

## セットアップ

### 1. YouTube Data API キーの取得

1. [Google Cloud Console](https://console.cloud.google.com/) でプロジェクトを作成
2. YouTube Data API v3 を有効化
3. 認証情報 → API キーを作成

### 2. インストール & ビルド

```bash
npm install
npm run build
```

### 3. 環境変数

```bash
export YOUTUBE_API_KEY="your-api-key-here"
```

### 4. Claude Desktop への登録

`~/Library/Application Support/Claude/claude_desktop_config.json` に以下を追加:

```json
{
  "mcpServers": {
    "youtube-trends": {
      "command": "node",
      "args": ["/Users/yoichiro.suzuki/Desktop/projects/youtube-mcp/dist/index.js"],
      "env": {
        "YOUTUBE_API_KEY": "your-api-key-here"
      }
    }
  }
}
```

設定後、Claude Desktop を再起動してください。

## 提供ツール

### trends.search

YouTube 検索で動画 ID リストを取得。

| パラメータ    | 型      | デフォルト | 説明                     |
| ------------- | ------- | ---------- | ------------------------ |
| query         | string  | (必須)     | 検索クエリ               |
| days          | number  | 7          | 過去何日以内             |
| maxResults    | number  | 20         | 取得件数                 |
| regionCode    | string  | "JP"       | 地域コード               |
| language      | string  | "ja"       | 言語コード               |
| shortsOnly    | boolean | true       | #shorts ヒント付与       |

### trends.enrich_videos

動画 ID 配列から詳細情報（再生数、いいね、コメント数、duration 等）を取得。

| パラメータ | 型       | 説明                    |
| ---------- | -------- | ----------------------- |
| videoIds   | string[] | 動画 ID（1〜50 件）     |

### trends.rank

検索 → 詳細取得 → スコアリング → ランキングを一括実行。

| パラメータ    | 型      | デフォルト | 説明                         |
| ------------- | ------- | ---------- | ---------------------------- |
| query         | string  | (必須)     | 検索クエリ                   |
| days          | number  | 7          | 過去何日以内                 |
| maxResults    | number  | 30         | 検索取得件数                 |
| regionCode    | string  | "JP"       | 地域コード                   |
| language      | string  | "ja"       | 言語コード                   |
| shortsOnly    | boolean | true       | 60 秒以下のみに絞る         |
| topN          | number  | 10         | 返却ランキング件数           |

**スコア計算式:**

```
trendScore = viewsPerDay × (1 + 3 × engagementRate) × freshnessBonus × shortsBonus
```

- `viewsPerDay = viewCount / daysSincePublish`
- `engagementRate = (likeCount + commentCount) / max(1, viewCount)`
- `freshnessBonus = exp(-daysSincePublish / 7)`
- `shortsBonus = durationSeconds <= 60 ? 1 : 0` (shortsOnly 時のみ)

## 動作確認

### 直接起動テスト

```bash
# サーバーが stdio で起動するか確認（Ctrl+C で終了）
YOUTUBE_API_KEY="your-key" node dist/index.js
```

### Claude Desktop からの呼び出し例

Claude Desktop で以下のように質問:

> 「転職ジャンルのYouTube Shortsで直近1週間に伸びている動画をランキングして」

Claude が `trends.rank` ツールを使って結果を返します。

## 開発

```bash
# TypeScript を直接実行（開発用）
YOUTUBE_API_KEY="your-key" npm run dev
```
