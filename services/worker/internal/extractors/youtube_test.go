package extractors

import (
	"testing"
)

func TestParseYouTubeURL(t *testing.T) {
	cases := []struct {
		raw     string
		wantID  string
		wantSh  bool
		wantOK  bool
	}{
		{"https://www.youtube.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ", false, true},
		{"https://youtu.be/dQw4w9WgXcQ?t=42", "dQw4w9WgXcQ", false, true},
		{"https://www.youtube.com/shorts/abc123DEF45", "abc123DEF45", true, true},
		{"https://m.youtube.com/watch?v=abc123DEF45&feature=share", "abc123DEF45", false, true},
		{"https://www.youtube.com/embed/abc123DEF45", "abc123DEF45", false, true},
		{"https://example.com/article", "", false, false},
		{"https://www.youtube.com/watch?v=short", "", false, false},
	}

	for _, tc := range cases {
		id, isShort, ok := ParseYouTubeURL(tc.raw)
		if id != tc.wantID || isShort != tc.wantSh || ok != tc.wantOK {
			t.Errorf("ParseYouTubeURL(%q) = (%q, %v, %v), want (%q, %v, %v)",
				tc.raw, id, isShort, ok, tc.wantID, tc.wantSh, tc.wantOK)
		}
	}
}

func TestParseChapters(t *testing.T) {
	desc := `Deep dive into distributed consensus.

00:00 Intro & Motivation
04:15 Raft Leader Election
12:30 Log Replication & Safety
1:02:10 Production War Stories

Thanks for watching!`

	chapters := ParseChapters(desc, 4200)
	if len(chapters) != 4 {
		t.Fatalf("expected 4 chapters, got %d: %+v", len(chapters), chapters)
	}
	if chapters[0].Title != "Intro & Motivation" || chapters[0].StartSec != 0 || chapters[0].EndSec != 255 {
		t.Errorf("unexpected chapter[0]: %+v", chapters[0])
	}
	if chapters[1].Title != "Raft Leader Election" || chapters[1].StartSec != 255 || chapters[1].EndSec != 750 {
		t.Errorf("unexpected chapter[1]: %+v", chapters[1])
	}
	if chapters[3].StartSec != 3730 || chapters[3].EndSec != 4200 {
		t.Errorf("unexpected chapter[3]: %+v", chapters[3])
	}
}

func TestParseChaptersRequiresTwo(t *testing.T) {
	desc := "Mentioning 03:15 briefly in the description."
	if got := ParseChapters(desc, 600); len(got) != 0 {
		t.Fatalf("expected nil chapters for single timestamp, got %+v", got)
	}
}

func TestParseISODuration(t *testing.T) {
	cases := map[string]int{
		"PT45S":      45,
		"PT14M32S":   872,
		"PT1H2M3S":   3723,
		"PT2H":       7200,
		"INVALID":    0,
	}
	for raw, want := range cases {
		if got := ParseISODuration(raw); got != want {
			t.Errorf("ParseISODuration(%q) = %d, want %d", raw, got, want)
		}
	}
}

func TestParseTranscriptXML(t *testing.T) {
	xmlData := []byte(`<?xml version="1.0" encoding="utf-8" ?>
<transcript>
  <text start="0.0" dur="3.5">Welcome to &amp; CueDeck architecture.</text>
  <text start="3.5" dur="4.2">Today we cover RabbitMQ
and Go workers.</text>
  <text start="8.0" dur="1.0">   </text>
</transcript>`)

	segs, err := ParseTranscriptXML(xmlData)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(segs) != 2 {
		t.Fatalf("expected 2 segments, got %d", len(segs))
	}
	if segs[0].Text != "Welcome to & CueDeck architecture." || segs[0].StartSec != 0 || segs[0].EndSec != 3.5 {
		t.Errorf("unexpected seg[0]: %+v", segs[0])
	}
	if segs[1].Text != "Today we cover RabbitMQ and Go workers." || segs[1].EndSec != 7.7 {
		t.Errorf("unexpected seg[1]: %+v", segs[1])
	}
}

func TestParseTranscriptJSON3(t *testing.T) {
	raw := []byte(`{
  "events": [
    {"tStartMs": 0, "dDurationMs": 2500, "segs": [{"utf8": "Zero-latency "}, {"utf8": "capture"}]},
    {"tStartMs": 2500, "dDurationMs": 3000, "segs": [{"utf8": "\n"}]},
    {"tStartMs": 5500, "dDurationMs": 4200, "segs": [{"utf8": "with async Go workers"}]}
  ]
}`)
	segs, err := ParseTranscriptJSON3(raw)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(segs) != 2 {
		t.Fatalf("expected 2 segments, got %d", len(segs))
	}
	if segs[0].Text != "Zero-latency capture" || segs[0].EndSec != 2.5 {
		t.Errorf("unexpected seg[0]: %+v", segs[0])
	}
	if segs[1].StartSec != 5.5 || segs[1].EndSec != 9.7 {
		t.Errorf("unexpected seg[1]: %+v", segs[1])
	}
}

func TestParsePlayerResponse(t *testing.T) {
	htmlDoc := `<html><script>var ytInitialPlayerResponse = {"videoDetails":{"title":"Systems Talk","author":"Jane","lengthSeconds":"900","shortDescription":"00:00 Intro\n05:00 Design"},"captions":{"playerCaptionsTracklistRenderer":{"captionTracks":[{"baseUrl":"https://www.youtube.com/api/timedtext?v=1","languageCode":"en","kind":"asr"}]}}};</script></html>`
	pr := parsePlayerResponse(htmlDoc)
	if pr == nil {
		t.Fatal("expected parsed player response")
	}
	if pr.VideoDetails.Title != "Systems Talk" || pr.VideoDetails.LengthSeconds != "900" {
		t.Errorf("unexpected video details: %+v", pr.VideoDetails)
	}
	if u := pickCaptionTrack(pr.Captions.PlayerCaptionsTracklistRenderer.CaptionTracks); u == "" {
		t.Error("expected caption track URL")
	}
}
