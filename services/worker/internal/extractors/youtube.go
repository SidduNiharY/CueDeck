package extractors

import (
	"context"
	"encoding/json"
	"fmt"
	"net/url"
	"regexp"
	"strconv"
	"strings"

	"github.com/cuedeck/worker/internal/model"
)

var (
	ytIDRe        = regexp.MustCompile(`^[A-Za-z0-9_-]{11}$`)
	isoDurationRe = regexp.MustCompile(`^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$`)
	playerRespRe  = regexp.MustCompile(`(?s)ytInitialPlayerResponse\s*=\s*(\{.*?\});\s*(?:var\s|</script>|if\s*\()`)
	approxDurRe   = regexp.MustCompile(`"lengthSeconds":"(\d+)"`)
)

// YouTubeExtractor fetches fast YouTube video & Short previews (title, channel/author,
// duration, HD thumbnail, and short plain-text description backup). No transcripts/chapters in v2.
type YouTubeExtractor struct {
	fetcher *Fetcher
	apiKey  string
}

// NewYouTubeExtractor constructs a YouTubeExtractor. When apiKey is empty, zero-key
// oEmbed + watch HTML metadata fallback is used automatically.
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

// Extract enriches a YouTube video or Short preview.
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
		Domain:       "youtube.com",
		Title:        strings.TrimSpace(job.Title),
		AuthorName:   strings.TrimSpace(job.AuthorName),
		AuthorHandle: strings.TrimSpace(job.AuthorHandle),
		CoverURL:     bestYouTubeThumbnail(videoID, job.CoverURL),
		SavedExcerpt: BuildSavedExcerpt(job.SavedExcerpt, job.RawText),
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

	// 3. Watch HTML fallback for duration & description backup when Data API wasn't used.
	if res.DurationSeconds == nil || (res.SavedExcerpt == "" && description == "") || res.Title == "" {
		watchHTML := job.RawHTML
		if watchHTML == "" {
			if body, _, err := e.fetcher.GetBytes(ctx, "https://www.youtube.com/watch?v="+videoID, ""); err == nil {
				watchHTML = string(body)
			}
		}
		if watchHTML != "" {
			if pr := parsePlayerResponse(watchHTML); pr != nil {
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
			} else if res.DurationSeconds == nil {
				if m := approxDurRe.FindStringSubmatch(watchHTML); len(m) == 2 {
					if sec, err := strconv.Atoi(m[1]); err == nil && sec > 0 {
						res.DurationSeconds = &sec
					}
				}
			}
		}
	}

	if res.SavedExcerpt == "" && description != "" {
		res.SavedExcerpt = BuildSavedExcerpt(description, "")
	}
	if res.Title == "" {
		res.Title = "YouTube Video (" + videoID + ")"
		res.Partial = true
		res.PartialReason = "could not fetch YouTube title metadata"
	}
	return res, nil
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
					Maxres   struct{ URL string `json:"url"` } `json:"maxres"`
					Standard struct{ URL string `json:"url"` } `json:"standard"`
					High     struct{ URL string `json:"url"` } `json:"high"`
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

type playerResponse struct {
	VideoDetails struct {
		Title            string `json:"title"`
		Author           string `json:"author"`
		ShortDescription string `json:"shortDescription"`
		LengthSeconds    string `json:"lengthSeconds"`
	} `json:"videoDetails"`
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

func bestYouTubeThumbnail(videoID, existing string) string {
	if strings.TrimSpace(existing) != "" {
		return strings.TrimSpace(existing)
	}
	return fmt.Sprintf("https://i.ytimg.com/vi/%s/hqdefault.jpg", videoID)
}
