package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"testing"
)

func event(data string) string { return "data: " + data + "\r\n\r\n" }

func mockClaude(answer, reason string) string {
	return event("{\"type\":\"message_start\",\"message\":{\"usage\":{\"input_tokens\":45,\"output_tokens\":1}}}") +
		event("{\"type\":\"content_block_start\",\"index\":0,\"content_block\":{\"type\":\"thinking\"}}") +
		event("{\"type\":\"content_block_delta\",\"index\":0,\"delta\":{\"type\":\"thinking_delta\",\"thinking\":\"private\"}}") +
		event("{\"type\":\"content_block_stop\",\"index\":0}") +
		event("{\"type\":\"ping\"}") +
		event("{\"type\":\"content_block_start\",\"index\":1,\"content_block\":{\"type\":\"text\",\"text\":\"\"}}") +
		event(fmt.Sprintf("{\"type\":\"content_block_delta\",\"index\":1,\"delta\":{\"type\":\"text_delta\",\"text\":%q}}", answer)) +
		event("{\"type\":\"content_block_stop\",\"index\":1}") +
		event(fmt.Sprintf("{\"type\":\"message_delta\",\"delta\":{\"stop_reason\":%q},\"usage\":{\"output_tokens\":10}}", reason)) +
		event("{\"type\":\"message_stop\"}")
}

func TestTenReviews(t *testing.T) {
	for _, first := range []string{"GPT", "Claude"} {
		b := &bridge{address: "127.0.0.1:59791"}
		k := keys{"not-a-real-key-GPT", "not-a-real-key-Claude"}
		b.issue(k)
		token := "local-test"
		b.token = token
		counts := map[string]int{}
		step := turn{Mode: "edit", First: first, GPT: "gpt-6.3-astra", Claude: "claude-fable-5-2", Source: "제1조의 검토", Total: 10}
		expect := [][]int{{}, {}, {1}, {0}, {0, 1, 2, 3}, {4}, {4, 5}, {6}, {6, 7}, {8}}
		for i := range 10 {
			who := step.speaker()
			sys, input := step.prompt()
			if !strings.Contains(sys, tenStages[i]) || strings.Contains(sys, sep) != ([]bool{true, true, false, false, true, false, true, false, true, true})[i] {
				t.Fatal("wrong role", i)
			}
			var payload struct {
				Previous []struct {
					Text string
					Turn int
				}
			}
			if json.Unmarshal([]byte(input), &payload) != nil || len(payload.Previous) != len(expect[i]) {
				t.Fatal("unexpected history", i)
			}
			for j, item := range payload.Previous {
				wanted := expect[i][j]
				if item.Text != step.Prior[wanted] || item.Turn != wanted+1 {
					t.Fatal("wrong history", i, j)
				}
			}
			text := fmt.Sprintf("turn %d", i)
			b.client = &http.Client{Transport: intercept(func(r *http.Request) (*http.Response, error) {
				counts[who]++
				var p map[string]any
				json.NewDecoder(r.Body).Decode(&p)
				raw := ""
				h := http.Header{}
				if who == "Claude" {
					if p["stream"] != true || r.URL.String() != claudeURL || p["model"] != step.Claude {
						t.Fatal("Claude request")
					}
					h.Set("Content-Type", "text/event-stream; charset=utf-8")
					raw = mockClaude(text, "end_turn")
				} else {
					if r.URL.String() != openURL || p["model"] != step.GPT {
						t.Fatal("GPT request")
					}
					raw = fmt.Sprintf("{\"status\":\"completed\",\"output\":[{\"content\":[{\"type\":\"output_text\",\"text\":%q}]}]}", text)
				}
				return &http.Response{StatusCode: 200, Header: h, Body: io.NopCloser(strings.NewReader(raw))}, nil
			})}
			blob, _ := json.Marshal(step)
			got := web(t, b, origin, token, "/turn", string(blob), 200)
			var reply struct{ Who, Text string }
			if json.Unmarshal([]byte(got), &reply) != nil || reply.Who != who || reply.Text != text || strings.Contains(got, "private") {
				t.Fatal(i, got)
			}
			step.Prior = append(step.Prior, text)
		}
		if counts["GPT"] != 5 || counts["Claude"] != 5 || step.valid() {
			t.Fatal(counts)
		}
		step.Prior = nil
		step.Mode = "debate"
		if step.valid() {
			t.Fatal("10 is edit only")
		}
	}
}

func TestStops(t *testing.T) {
	for _, reason := range []string{"max_tokens", "refusal", "pause_turn", "model_context_window_exceeded", "tool_use", "server_timeout", "private-other", ""} {
		calls := 0
		step := turn{Mode: "edit", First: "Claude", GPT: "gpt-6.3-astra", Claude: "claude-fable-5-2", Source: "본문", Total: 10}
		b := &bridge{address: "127.0.0.1:59881", token: "local-test", pair: keys{"not-a-real-key-GPT", "not-a-real-key-Claude"}}
		b.client = &http.Client{Transport: intercept(func(r *http.Request) (*http.Response, error) {
			calls++
			var p map[string]any
			json.NewDecoder(r.Body).Decode(&p)
			if p["max_tokens"] != float64(32768*calls) {
				t.Fatal("wrong budget", p["max_tokens"])
			}
			raw := mockClaude("partial manuscript", reason)
			return &http.Response{StatusCode: 200, Header: http.Header{"Content-Type": []string{"text/event-stream"}}, Body: io.NopCloser(strings.NewReader(raw))}, nil
		})}
		body, _ := json.Marshal(step)
		got := web(t, b, origin, b.token, "/turn", string(body), 502)
		if calls != 1 || strings.Contains(got, "partial") || strings.Contains(got, "private") || strings.Contains(got, "\"raiseLimit\":true") != (reason == "max_tokens") {
			t.Fatal(got)
		}
		if reason != "private-other" && !strings.Contains(got, reason) {
			t.Fatal("missing reason", reason, got)
		}
		if reason == "max_tokens" {
			step.RaiseLimit = true
			body, _ = json.Marshal(step)
			got = web(t, b, origin, b.token, "/turn", string(body), 502)
			if !strings.Contains(got, "\"raiseLimit\":false") || calls != 2 {
				t.Fatal(got)
			}
		}
	}
}

func TestStreamBoundary(t *testing.T) {
	s := mockClaude("가📖다", "end_turn")
	n := -1
	raw, err := readClaude(strings.NewReader(s), func(i int) { n = i })
	if err != nil || n != 3 || len(raw.Content) != 1 || raw.Content[0].Text != "가📖다" || raw.Usage.Output != 10 || raw.Usage.Input != 45 {
		t.Fatal(raw, err, n)
	}
	for _, v := range []string{s[:len(s)-20], event("{"), event("{\"type\":\"error\",\"error\":{\"type\":\"overloaded_error\",\"message\":\"private\"}}")} {
		if _, err := readClaude(strings.NewReader(v), func(int) {}); err == nil || strings.Contains(err.Error(), "private") {
			t.Fatal("failed open")
		}
	}
	b := bridge{client: &http.Client{Transport: intercept(func(r *http.Request) (*http.Response, error) {
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader("{\"stop_reason\":\"refusal\"}"))}, nil
	})}}
	if _, err := b.generate(context.Background(), keys{"keyA", "keyB"}, turn{First: "Claude", Mode: "edit", Total: 4}); err == nil || !strings.Contains(err.Error(), "refusal") {
		t.Fatal(err)
	}
}
