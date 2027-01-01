package extractors

import (
	"context"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"html"
	"net/url"
	"regexp"
	"strconv"
	"strings"

	"github.com/cuedeck/worker/internal/model"
)

var (
	ytIDRe        = regexp.MustCompile(`^[A-Za-z0-9_-]{11}$`)
	chapterLineRe = regexp.MustCompile(`^\s*(?:[-*•]\s*)?\[?((?:\d{1,2}:)?\d{1,2}:\d{2})\]?\s*(?:[-–—:|]\s*)?(.+?)\s*$`)
	isoDurationRe = regexp.MustCompile(`^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$`)
	playerRespRe  = regexp.MustCompile(`(?s)ytInitialPlayerResponse\s*=\s*(\{.*?\});\s*(?:var\s|</script>|if\s*\()`)
	approxDurRe   = regexp.MustCompile(`"lengthSeconds":"(\d+)"`)
)

// YouTubeExtractor handles YouTube videos and Shorts metadata, chapters, and transcripts.
type YouTubeExtractor struct {
	fetcher *Fetcher
	apiKey  string
}

// NewYouTubeExtractor constructs a YouTubeExtractor. When apiKey is empty, zero-key
// oEmbed + watch HTML/innertube metadata fallback is used automatically.
func NewYouTubeExtractor(fetcher *Fetcher, apiKey string) *YouTubeExtractor {
	return &YouTubeExtractor{fetcher: fetcher, apiKey: strings.TrimSpace(apiKey)}
}

// ParseYouTubeURL extracts the 11-char video ID and whether the URL is a Short.
func ParseYouTubeURL(raw string) (videoID string, isShort bool, ok bool) {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil {
		return "", false, false
	}
	host := strings.TrimPrefix(strings.ToLower(u.Host), "www.")
	host = strings.TrimPrefix(host, "m.")
	parts := strings.Split(strings.Trim(u.Path, "/"), "/")

	switch host {
	case "youtu.be":
		if len(parts) >= 1 && ytIDRe.MatchString(parts[0]) {
			return parts[0], false, true
		}
	case "youtube.com", "youtube-nocookie.com":
		if u.Path == "/watch" {
			id := u.Query().Get("v")
			if ytIDRe.MatchString(id) {
				return id, false, true
			}
		}
		if len(parts) >= 2 && (parts[0] == "shorts" || parts[0] == "embed" || parts[0] == "live" || parts[0] == "v") {
			if ytIDRe.MatchString(parts[1]) {
				return parts[1], parts[0] == "shorts", true
			}
		}
	}
	return "", false, false
}

// Extract enriches a YouTube video or Short job.
func (e *YouTubeExtractor) Extract(ctx context.Context, job model.IngestJob) (*Result, error) {
	videoID, isShort, ok := ParseYouTubeURL(job.URL)
	if !ok {
		return nil, fmt.Errorf("not a valid YouTube URL: %q", job.URL)
	}

	sourceType := model.SourceYouTube
	canonicalURL := "https://www.youtube.com/watch?v=" + videoID
	if isShort || job.SourceType == model.SourceYouTubeShort {
		sourceType = model.SourceYouTubeShort
		canonicalURL = "https://www.youtube.com/shorts/" + videoID
	}

	res := &Result{
		SourceType:   sourceType,
		CanonicalURL: canonicalURL,
		Title:        strings.TrimSpace(job.Title),
		AuthorName:   strings.TrimSpace(job.AuthorName),
		AuthorHandle: strings.TrimSpace(job.AuthorHandle),
		CoverURL:     bestYouTubeThumbnail(videoID, job.CoverURL),
	}

	var description string

	// 1. Primary: YouTube Data API v3 when YOUTUBE_API_KEY is configured.
	if e.apiKey != "" {
		if apiMeta, err := e.fetchDataAPI(ctx, videoID); err == nil {
			res.Title = firstNonEmpty(apiMeta.Title, res.Title)
			res.AuthorName = firstNonEmpty(apiMeta.ChannelTitle, res.AuthorName)
			description = apiMeta.Description
			if apiMeta.DurationSeconds > 0 {
				d := apiMeta.DurationSeconds
				res.DurationSeconds = &d
			}
			if apiMeta.ThumbnailURL != "" {
				res.CoverURL = apiMeta.ThumbnailURL
			}
		}
	}

	// 2. Fallback: Zero-key oEmbed for title, author, thumbnail.
	if res.Title == "" || res.AuthorName == "" {
		if oe, err := e.fetchOEmbed(ctx, canonicalURL); err == nil {
			res.Title = firstNonEmpty(res.Title, oe.Title)
			res.AuthorName = firstNonEmpty(res.AuthorName, oe.AuthorName)
			if oe.ThumbnailURL != "" && res.CoverURL == "" {
				res.CoverURL = oe.ThumbnailURL
			}
		}
	}

	// 3. Watch HTML inspection for ytInitialPlayerResponse (duration, description, caption tracks).
	var captionTrackURL string
	watchHTML := job.RawHTML
	if watchHTML == "" {
		if body, _, err := e.fetcher.GetBytes(ctx, "https://www.youtube.com/watch?v="+videoID, ""); err == nil {
			watchHTML = string(body)
		}
	}
	if watchHTML != "" {
		pr := parsePlayerResponse(watchHTML)
		if pr != nil {
			res.Title = firstNonEmpty(res.Title, pr.VideoDetails.Title)
			res.AuthorName = firstNonEmpty(res.AuthorName, pr.VideoDetails.Author)
			if description == "" {
				description = pr.VideoDetails.ShortDescription
			}
			if res.DurationSeconds == nil && pr.VideoDetails.LengthSeconds != "" {
				if sec, err := strconv.Atoi(pr.VideoDetails.LengthSeconds); err == nil && sec > 0 {
					res.DurationSeconds = &sec
				}
			}
			captionTrackURL = pickCaptionTrack(pr.Captions.PlayerCaptionsTracklistRenderer.CaptionTracks)
		} else if res.DurationSeconds == nil {
			if m := approxDurRe.FindStringSubmatch(watchHTML); len(m) == 2 {
				if sec, err := strconv.Atoi(m[1]); err == nil && sec > 0 {
					res.DurationSeconds = &sec
				}
			}
		}
	}

	// 4. Chapters parsed from video description.
	if description != "" {
		dur := 0
		if res.DurationSeconds != nil {
			dur = *res.DurationSeconds
		}
		res.Chapters = ParseChapters(description, dur)
		res.PreviewExcerpt = BuildExcerpt(description, res.Title)
	} else {
		res.PreviewExcerpt = BuildExcerpt(job.RawText, res.Title)
	}

	// 5. Transcript extraction via captionTrackURL (graceful partial fallback when disabled).
	if captionTrackURL != "" {
		if segs, err := e.fetchTranscript(ctx, captionTrackURL); err == nil && len(segs) > 0 {
			res.Transcript = segs
		} else {
			res.Partial = true
			res.PartialReason = "transcript unavailable or failed to parse"
		}
	} else {
		res.Partial = true
		res.PartialReason = "transcripts disabled or unavailable for this video"
	}

	if res.Title == "" {
		res.Title = "YouTube Video (" + videoID + ")"
	}
	return res, nil
}

// ParseChapters extracts timestamped chapter markers from a YouTube video description.
func ParseChapters(description string, totalDurationSec int) []model.Chapter {
	lines := strings.Split(description, "\n")
	var raw []model.Chapter
	seen := make(map[int]bool)

	for _, line := range lines {
		m := chapterLineRe.FindStringSubmatch(line)
		if len(m) != 3 {
			continue
		}
		sec, ok := ParseTimestamp(m[1])
		if !ok || seen[sec] {
			continue
		}
		title := strings.TrimSpace(m[2])
		if title == "" {
			continue
		}
		seen[sec] = true
		raw = append(raw, model.Chapter{
			Title:    title,
			StartSec: sec,
		})
	}

	if len(raw) < 2 {
		return nil
	}

	for i := range raw {
		if i+1 < len(raw) && raw[i+1].StartSec > raw[i].StartSec {
			raw[i].EndSec = raw[i+1].StartSec
		} else if totalDurationSec > raw[i].StartSec {
			raw[i].EndSec = totalDurationSec
		}
	}
	return raw
}

// ParseTimestamp converts "MM:SS" or "HH:MM:SS" to seconds.
func ParseTimestamp(ts string) (int, bool) {
	parts := strings.Split(strings.TrimSpace(ts), ":")
	if len(parts) == 2 {
		m, err1 := strconv.Atoi(parts[0])
		s, err2 := strconv.Atoi(parts[1])
		if err1 != nil || err2 != nil || m < 0 || s < 0 || s >= 60 {
			return 0, false
		}
		return m*60 + s, true
	}
	if len(parts) == 3 {
		h, err0 := strconv.Atoi(parts[0])
		m, err1 := strconv.Atoi(parts[1])
		s, err2 := strconv.Atoi(parts[2])
		if err0 != nil || err1 != nil || err2 != nil || h < 0 || m < 0 || m >= 60 || s < 0 || s >= 60 {
			return 0, false
		}
		return h*3600 + m*60 + s, true
	}
	return 0, false
}

// ParseISODuration parses YouTube Data API ISO-8601 duration strings (e.g., "PT14M32S").
func ParseISODuration(raw string) int {
	m := isoDurationRe.FindStringSubmatch(strings.TrimSpace(raw))
	if len(m) != 4 {
		return 0
	}
	var h, min, s int
	if m[1] != "" {
		h, _ = strconv.Atoi(m[1])
	}
	if m[2] != "" {
		min, _ = strconv.Atoi(m[2])
	}
	if m[3] != "" {
		s, _ = strconv.Atoi(m[3])
	}
	return h*3600 + min*60 + s
}

type timedTextXML struct {
	Entries []struct {
		Start string `xml:"start,attr"`
		Dur   string `xml:"dur,attr"`
		Text  string `xml:",chardata"`
	} `xml:"text"`
}

type timedTextJSON3 struct {
	Events []struct {
		TStartMs   int64 `json:"tStartMs"`
		DurationMs int64 `json:"dDurationMs"`
		Segs       []struct {
			UTF8 string `json:"utf8"`
		} `json:"segs"`
	} `json:"events"`
}

// ParseTranscriptXML parses YouTube timedtext XML captions into timestamped segments.
func ParseTranscriptXML(raw []byte) ([]model.TranscriptSegment, error) {
	var doc timedTextXML
	if err := xml.Unmarshal(raw, &doc); err != nil {
		return nil, fmt.Errorf("parse transcript xml: %w", err)
	}
	segs := make([]model.TranscriptSegment, 0, len(doc.Entries))
	for _, entry := range doc.Entries {
		start, err := strconv.ParseFloat(entry.Start, 64)
		if err != nil {
			continue
		}
		dur, _ := strconv.ParseFloat(entry.Dur, 64)
		txt := normalizeSpace(html.UnescapeString(entry.Text))
		if txt == "" {
			continue
		}
		segs = append(segs, model.TranscriptSegment{
			StartSec: round2(start),
			EndSec:   round2(start + dur),
			Text:     txt,
		})
	}
	return segs, nil
}

// ParseTranscriptJSON3 parses YouTube JSON3 captions (fmt=json3) into timestamped segments.
func ParseTranscriptJSON3(raw []byte) ([]model.TranscriptSegment, error) {
	var doc timedTextJSON3
	if err := json.Unmarshal(raw, &doc); err != nil {
		return nil, fmt.Errorf("parse transcript json3: %w", err)
	}
	segs := make([]model.TranscriptSegment, 0, len(doc.Events))
	for _, ev := range doc.Events {
		var sb strings.Builder
		for _, s := range ev.Segs {
			sb.WriteString(s.UTF8)
		}
		txt := normalizeSpace(sb.String())
		if txt == "" {
			continue
		}
		start := float64(ev.TStartMs) / 1000.0
		end := start + float64(ev.DurationMs)/1000.0
		segs = append(segs, model.TranscriptSegment{
			StartSec: round2(start),
			EndSec:   round2(end),
			Text:     txt,
		})
	}
	return segs, nil
}

type ytAPIMeta struct {
	Title           string
	ChannelTitle    string
	Description     string
	DurationSeconds int
	ThumbnailURL    string
}

func (e *YouTubeExtractor) fetchDataAPI(ctx context.Context, videoID string) (*ytAPIMeta, error) {
	endpoint := fmt.Sprintf(
		"https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id=%s&key=%s",
		url.QueryEscape(videoID),
		url.QueryEscape(e.apiKey),
	)
	body, _, err := e.fetcher.GetBytes(ctx, endpoint, "application/json")
	if err != nil {
		return nil, err
	}
	var payload struct {
		Items []struct {
			Snippet struct {
				Title        string `json:"title"`
				ChannelTitle string `json:"channelTitle"`
				Description  string `json:"description"`
				Thumbnails   struct {
					Maxres struct {
						URL string `json:"url"`
					} `json:"maxres"`
					Standard struct {
						URL string `json:"url"`
					} `json:"standard"`
					High struct {
						URL string `json:"url"`
					} `json:"high"`
				} `json:"thumbnails"`
			} `json:"snippet"`
			ContentDetails struct {
				Duration string `json:"duration"`
			} `json:"contentDetails"`
		} `json:"items"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		return nil, err
	}
	if len(payload.Items) == 0 {
		return nil, fmt.Errorf("youtube api returned no items for %s", videoID)
	}
	it := payload.Items[0]
	thumb := firstNonEmpty(
		it.Snippet.Thumbnails.Maxres.URL,
		it.Snippet.Thumbnails.Standard.URL,
		it.Snippet.Thumbnails.High.URL,
	)
	return &ytAPIMeta{
		Title:           it.Snippet.Title,
		ChannelTitle:    it.Snippet.ChannelTitle,
		Description:     it.Snippet.Description,
		DurationSeconds: ParseISODuration(it.ContentDetails.Duration),
		ThumbnailURL:    thumb,
	}, nil
}

type ytOEmbed struct {
	Title        string `json:"title"`
	AuthorName   string `json:"author_name"`
	ThumbnailURL string `json:"thumbnail_url"`
}

func (e *YouTubeExtractor) fetchOEmbed(ctx context.Context, videoURL string) (*ytOEmbed, error) {
	endpoint := "https://www.youtube.com/oembed?format=json&url=" + url.QueryEscape(videoURL)
	body, _, err := e.fetcher.GetBytes(ctx, endpoint, "application/json")
	if err != nil {
		return nil, err
	}
	var oe ytOEmbed
	if err := json.Unmarshal(body, &oe); err != nil {
		return nil, err
	}
	return &oe, nil
}

func (e *YouTubeExtractor) fetchTranscript(ctx context.Context, captionURL string) ([]model.TranscriptSegment, error) {
	// Prefer JSON3 format when supported; fall back to XML timedtext.
	json3URL := captionURL
	if strings.Contains(json3URL, "?") {
		if !strings.Contains(json3URL, "fmt=") {
			json3URL += "&fmt=json3"
		}
	}
	if body, _, err := e.fetcher.GetBytes(ctx, json3URL, "application/json,text/xml,*/*"); err == nil && len(body) > 0 {
		trimmed := strings.TrimSpace(string(body))
		if strings.HasPrefix(trimmed, "{") {
			if segs, err := ParseTranscriptJSON3(body); err == nil && len(segs) > 0 {
				return segs, nil
			}
		} else if strings.HasPrefix(trimmed, "<") {
			if segs, err := ParseTranscriptXML(body); err == nil && len(segs) > 0 {
				return segs, nil
			}
		}
	}
	body, _, err := e.fetcher.GetBytes(ctx, captionURL, "text/xml,application/xml,*/*")
	if err != nil {
		return nil, err
	}
	return ParseTranscriptXML(body)
}

type playerResponse struct {
	VideoDetails struct {
		Title            string `json:"title"`
		Author           string `json:"author"`
		ShortDescription string `json:"shortDescription"`
		LengthSeconds    string `json:"lengthSeconds"`
	} `json:"videoDetails"`
	Captions struct {
		PlayerCaptionsTracklistRenderer struct {
			CaptionTracks []captionTrack `json:"captionTracks"`
		} `json:"playerCaptionsTracklistRenderer"`
	} `json:"captions"`
}

type captionTrack struct {
	BaseURL      string `json:"baseUrl"`
	LanguageCode string `json:"languageCode"`
	Kind         string `json:"kind"`
}

func parsePlayerResponse(watchHTML string) *playerResponse {
	m := playerRespRe.FindStringSubmatch(watchHTML)
	if len(m) != 2 {
		return nil
	}
	var pr playerResponse
	if err := json.Unmarshal([]byte(m[1]), &pr); err != nil {
		return nil
	}
	return &pr
}

func pickCaptionTrack(tracks []captionTrack) string {
	if len(tracks) == 0 {
		return ""
	}
	// Prefer manual English, then auto English, then first available.
	for _, t := range tracks {
		if strings.HasPrefix(strings.ToLower(t.LanguageCode), "en") && t.Kind != "asr" && t.BaseURL != "" {
			return t.BaseURL
		}
	}
	for _, t := range tracks {
		if strings.HasPrefix(strings.ToLower(t.LanguageCode), "en") && t.BaseURL != "" {
			return t.BaseURL
		}
	}
	return tracks[0].BaseURL
}

func bestYouTubeThumbnail(videoID, existing string) string {
	if strings.TrimSpace(existing) != "" {
		return strings.TrimSpace(existing)
	}
	return fmt.Sprintf("https://i.ytimg.com/vi/%s/hqdefault.jpg", videoID)
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if strings.TrimSpace(v) != "" {
			return strings.TrimSpace(v)
		}
	}
	return ""
}

func round2(v float64) float64 {
	if v < 0 {
		return 0
	}
	return float64(int(v*100+0.5)) / 100.0
}
