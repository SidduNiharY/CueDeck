package model

import "time"

// SourceType enumerates supported CueDeck media platforms.
type SourceType string

const (
	SourceYouTube      SourceType = "youtube"
	SourceYouTubeShort SourceType = "youtube_short"
	SourceLinkedIn     SourceType = "linkedin"
	SourceX            SourceType = "x"
	SourceBlog         SourceType = "blog"
)

// IsValid reports whether the source type is recognized.
func (s SourceType) IsValid() bool {
	switch s {
	case SourceYouTube, SourceYouTubeShort, SourceLinkedIn, SourceX, SourceBlog:
		return true
	default:
		return false
	}
}

// IngestStatus reflects the worker enrichment state of a media item.
type IngestStatus string

const (
	IngestPending IngestStatus = "pending"
	IngestReady   IngestStatus = "ready"
	IngestPartial IngestStatus = "partial"
	IngestFailed  IngestStatus = "failed"
)

// IngestJob matches the shared RabbitMQ message payload contract across NestJS and Go.
type IngestJob struct {
	JobID           string     `json:"jobId"`
	ItemID          string     `json:"itemId"`
	UserID          string     `json:"userId"`
	URL             string     `json:"url"`
	SourceType      SourceType `json:"sourceType"`
	CoverURL        string     `json:"coverUrl,omitempty"`
	RawHTML         string     `json:"rawHtml,omitempty"`
	RawText         string     `json:"rawText,omitempty"`
	Title           string     `json:"title,omitempty"`
	AuthorName      string     `json:"authorName,omitempty"`
	AuthorHandle    string     `json:"authorHandle,omitempty"`
	AuthorAvatarURL string     `json:"authorAvatarUrl,omitempty"`
	MediaURLs       []string   `json:"mediaUrls,omitempty"`
	Attempt         int        `json:"attempt"`
}

// Chapter represents a navigable video chapter marker.
type Chapter struct {
	Title    string `json:"title"`
	StartSec int    `json:"startSec"`
	EndSec   int    `json:"endSec,omitempty"`
}

// TranscriptSegment represents a single timestamped caption segment.
type TranscriptSegment struct {
	StartSec float64 `json:"startSec"`
	EndSec   float64 `json:"endSec"`
	Text     string  `json:"text"`
}

// MediaItem represents the subset of the PostgreSQL media_items table owned/read by the worker.
type MediaItem struct {
	ID              string
	UserID          string
	SourceType      SourceType
	CanonicalURL    string
	OriginalURL     string
	Title           string
	AuthorName      string
	AuthorHandle    string
	AuthorAvatarKey string
	PreviewExcerpt  string
	CoverImageKey   string
	CoverBlurhash   string
	DurationSeconds *int
	ReadTimeSeconds *int
	ReaderMarkdown  string
	Chapters        []Chapter
	Transcript      []TranscriptSegment
	MediaKeys       []string
	Tags            []string
	Status          string
	IngestStatus    IngestStatus
	IngestError     string
	CreatedAt       time.Time
	UpdatedAt       time.Time
}

// MetadataUpdate holds fields persisted by the ingest.metadata pipeline step.
type MetadataUpdate struct {
	SourceType      SourceType
	CanonicalURL    string
	Title           string
	AuthorName      string
	AuthorHandle    string
	PreviewExcerpt  string
	DurationSeconds *int
	ReadTimeSeconds *int
	ReaderMarkdown  string
	Chapters        []Chapter
	Transcript      []TranscriptSegment
	IngestStatus    IngestStatus
	IngestError     string
}

// CoverUpdate holds fields persisted by the ingest.cover pipeline step.
type CoverUpdate struct {
	CoverImageKey   string
	CoverBlurhash   string
	AuthorAvatarKey string
	MediaKeys       []string
}

// Highlight mirrors the PostgreSQL highlights table for Meilisearch indexing.
type Highlight struct {
	ID               string
	ItemID           string
	UserID           string
	Kind             string // "text" | "video_timestamp"
	QuoteText        string
	Note             string
	Color            string
	StartOffsetOrSec float64
	EndOffsetOrSec   float64
	CreatedAt        time.Time
	UpdatedAt        time.Time
}

// RealtimeEvent matches the Redis Pub/Sub payload broadcast on cuedeck:events:{userId}.
type RealtimeEvent struct {
	Type      string         `json:"type"`
	UserID    string         `json:"userId"`
	ItemID    string         `json:"itemId,omitempty"`
	Payload   map[string]any `json:"payload"`
	Timestamp string         `json:"timestamp"`
}
