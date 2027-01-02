package model

import "time"

// SourceType enumerates supported CueDeck v2 media platforms.
type SourceType string

const (
	SourceYouTube      SourceType = "youtube"
	SourceYouTubeShort SourceType = "youtube_short"
	SourceBlog         SourceType = "blog"
	SourceLinkedIn     SourceType = "linkedin"
	SourceX            SourceType = "x"
	SourceOther        SourceType = "other"
)

// IsValid reports whether the source type is recognized.
func (s SourceType) IsValid() bool {
	switch s {
	case SourceYouTube, SourceYouTubeShort, SourceBlog, SourceLinkedIn, SourceX, SourceOther:
		return true
	default:
		return false
	}
}

// IdeaStatus enumerates the lifecycle states for an Idea to Build.
type IdeaStatus string

const (
	IdeaSaved       IdeaStatus = "saved"
	IdeaPlanned     IdeaStatus = "planned"
	IdeaBuilding    IdeaStatus = "building"
	IdeaImplemented IdeaStatus = "implemented"
)

// IdeaPriority enumerates priority levels for an Idea to Build.
type IdeaPriority string

const (
	IdeaPriorityLow    IdeaPriority = "low"
	IdeaPriorityMedium IdeaPriority = "medium"
	IdeaPriorityHigh   IdeaPriority = "high"
)

// IdeaChecklistItem represents one actionable step inside an Idea Panel checklist.
type IdeaChecklistItem struct {
	ID   string `json:"id"`
	Text string `json:"text"`
	Done bool   `json:"done"`
}

// IngestStatus reflects the worker enrichment state of a media item.
type IngestStatus string

const (
	IngestPending IngestStatus = "pending"
	IngestReady   IngestStatus = "ready"
	IngestPartial IngestStatus = "partial"
	IngestFailed  IngestStatus = "failed"
)

// IngestJob matches the shared RabbitMQ message payload contract across NestJS and Go in v2.
type IngestJob struct {
	JobID           string     `json:"jobId"`
	ItemID          string     `json:"itemId"`
	UserID          string     `json:"userId"`
	URL             string     `json:"url"`
	SourceType      SourceType `json:"sourceType"`
	CoverURL        string     `json:"coverUrl,omitempty"`
	SavedExcerpt    string     `json:"savedExcerpt,omitempty"`
	RawHTML         string     `json:"rawHtml,omitempty"`
	RawText         string     `json:"rawText,omitempty"`
	Title           string     `json:"title,omitempty"`
	AuthorName      string     `json:"authorName,omitempty"`
	AuthorHandle    string     `json:"authorHandle,omitempty"`
	AuthorAvatarURL string     `json:"authorAvatarUrl,omitempty"`
	Attempt         int        `json:"attempt"`
}

// MediaItem represents the PostgreSQL v2 media_items row owned/read by the worker.
type MediaItem struct {
	ID              string
	UserID          string
	SourceType      SourceType
	CanonicalURL    string
	OriginalURL     string
	Domain          string
	Title           string
	AuthorName      string
	AuthorHandle    string
	AuthorAvatarKey string
	SavedExcerpt    string
	CoverImageKey   string
	CoverBlurhash   string
	DurationSeconds *int
	ReadTimeSeconds *int
	IsIdea          bool
	IdeaStatus      IdeaStatus
	IdeaPriority    IdeaPriority
	IdeaNotes       string
	IdeaChecklist   []IdeaChecklistItem
	RepoURL         string
	Tags            []string
	IngestStatus    IngestStatus
	IngestError     string
	CreatedAt       time.Time
	UpdatedAt       time.Time
}

// MetadataUpdate holds fields persisted by the ingest.metadata pipeline step.
type MetadataUpdate struct {
	SourceType      SourceType
	CanonicalURL    string
	Domain          string
	Title           string
	AuthorName      string
	AuthorHandle    string
	SavedExcerpt    string
	DurationSeconds *int
	ReadTimeSeconds *int
	IngestStatus    IngestStatus
	IngestError     string
}

// CoverUpdate holds fields persisted by the ingest.cover pipeline step.
type CoverUpdate struct {
	CoverImageKey   string
	CoverBlurhash   string
	AuthorAvatarKey string
}

// RealtimeEvent matches the Redis Pub/Sub payload broadcast on cuedeck:events:{userId}.
type RealtimeEvent struct {
	Type      string         `json:"type"`
	UserID    string         `json:"userId"`
	ItemID    string         `json:"itemId,omitempty"`
	Payload   map[string]any `json:"payload"`
	Timestamp string         `json:"timestamp"`
}
