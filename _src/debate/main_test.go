package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

type intercept func(*http.Request) (*http.Response, error)

func (f intercept) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
func web(t *testing.T, b *bridge, origin, token, path, body string, code int) string {
	t.Helper()
	r := httptest.NewRequest("POST", "http://"+b.address+path, strings.NewReader(body))
	r.Header.Set("Origin", origin)
	r.Header.Set("Content-Type", "application/json")
	r.Header.Set("Authorization", "Bearer "+token)
	w := httptest.NewRecorder()
	b.ServeHTTP(w, r)
	if w.Code != code {
		t.Fatalf("%d expected %d %s", w.Code, code, w.Body)
	}
	if strings.Contains(w.Body.String(), "not-a-real-key") {
		t.Fatal("leak")
	}
	return w.Body.String()
}
func TestBridge(t *testing.T) {
	k := keys{"not-a-real-key-g", "not-a-real-key-c"}
	b := &bridge{address: "127.0.0.1:59791"}
	init := b.issue(k)
	if strings.Contains(init, k.GPT) || strings.Contains(init, k.Claude) {
		t.Fatal("key in link")
	}
	id := strings.Split(init, "59791.")[1]
	web(t, b, "https://outside.invalid", id, "/connect", "", 403)
	web(t, b, origin, "incorrect", "/connect", "", 401)
	var result struct {
		Session string
		Version int
	}
	json.Unmarshal([]byte(web(t, b, origin, id, "/connect", "", 200)), &result)
	tok := result.Session
	if result.Version != 5 || !strings.HasPrefix(init, origin+"/ai/?v=5#pc=") {
		t.Fatal("wrong version")
	}
	if tok == "" || tok == id {
		t.Fatal("not paired")
	}
	web(t, b, origin, id, "/connect", "", 401)
	web(t, b, origin, id, "/turn", "{}", 401)
	web(t, b, origin, tok, "/turn", "{}", 400)
	web(t, b, origin, tok, "/turn", `{"url":"other"}`, 400)
	req := httptest.NewRequest("OPTIONS", "http://"+b.address+"/turn", nil)
	req.Header.Set("Origin", origin)
	w := httptest.NewRecorder()
	b.ServeHTTP(w, req)
	if w.Code != 204 || w.Header().Get("Access-Control-Allow-Origin") != origin {
		t.Fatal("preflight")
	}
	req.Host = "attacker.invalid"
	w = httptest.NewRecorder()
	b.ServeHTTP(w, req)
	if w.Code != 403 {
		t.Fatal("host")
	}
	// Keep the same connection across 60 requests through the synchronous route.
	for _, mode := range []string{"edit", "debate", "edit"} {
		for _, first := range []string{"GPT", "Claude"} {
			for _, total := range []int{4, 6} {
				step := turn{Mode: mode, First: first, GPT: "gpt-6.3-astra", Claude: "claude-fable-5-2", Source: "테스트 원문", Note: "요청 사항", Total: total, Before: "앞 문장", After: "뒤 문장"}
				for i := 0; i < total; i++ {
					expected := first
					if i%2 == 1 {
						if first == "GPT" {
							expected = "Claude"
						} else {
							expected = "GPT"
						}
					}
					answer := fmt.Sprintf("reply_%d", i)
					b.client = &http.Client{Transport: intercept(func(r *http.Request) (*http.Response, error) {
						var p map[string]any
						json.NewDecoder(r.Body).Decode(&p)
						var user, content string
						if expected == "GPT" {
							if p["model"] != step.GPT || p["reasoning"].(map[string]any)["effort"] != "high" || r.URL.String() != openURL || r.Header.Get("Authorization") != "Bearer "+k.GPT || r.Header.Get("x-api-key") != "" || p["store"] != false {
								t.Fatal("openai")
							}
							user = p["input"].(string)
							content = `{"status":"completed","output":[{"type":"reasoning"},{"type":"message","content":[{"type":"output_text","text":"` + answer + `"}]}],"usage":{"input_tokens":45,"output_tokens":10}}`
						} else {
							if p["model"] != step.Claude || p["reasoning"] != nil || r.URL.String() != claudeURL || r.Header.Get("x-api-key") != k.Claude || r.Header.Get("authorization") != "" {
								t.Fatal("claude")
							}
							user = p["messages"].([]any)[0].(map[string]any)["content"].(string)
							content = `{"stop_reason":"end_turn","content":[{"type":"text","text":"` + answer + `"}],"usage":{"input_tokens":45,"output_tokens":10}}`
						}
						if !strings.Contains(user, step.Before) || !strings.Contains(user, step.After) || !strings.Contains(user, step.Source) || !strings.Contains(user, step.Note) {
							t.Fatal("missing source")
						}
						for _, old := range step.Prior {
							if !strings.Contains(user, old) {
								t.Fatal("no cross-reading")
							}
						}
						return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(content))}, nil
					})}
					d, _ := json.Marshal(step)
					raw := web(t, b, origin, tok, "/turn", string(d), 200)
					if !strings.Contains(raw, answer) || !strings.Contains(raw, expected) || !strings.Contains(raw, `"input":45`) {
						t.Fatal(raw)
					}
					step.Prior = append(step.Prior, answer)
				}
				if step.valid() {
					t.Fatal("too many turns permitted")
				}
			}
		}
	}
	web(t, b, origin, tok, "/turn", "{}", 400)
	b.forget()
	web(t, b, origin, tok, "/status", "", 401)
}
func TestSanitize(t *testing.T) {
	b := bridge{client: &http.Client{Transport: intercept(func(r *http.Request) (*http.Response, error) {
		return &http.Response{StatusCode: 401, Body: io.NopCloser(strings.NewReader("private data"))}, nil
	})}}
	_, err := b.generate(context.Background(), keys{"a", "b"}, turn{First: "GPT"})
	if err == nil || strings.Contains(err.Error(), "private data") {
		t.Fatal("provider error disclosure")
	}
}

func TestLongSource(t *testing.T) {
	step := turn{Mode: "edit", First: "GPT", GPT: "gpt-6.3-astra", Claude: "claude-fable-5-2", Total: 4, Source: strings.Repeat("가📖", 4000)}
	if !step.valid() {
		t.Fatal("8000 characters should pass")
	}
	step.Source += "가"
	if step.valid() {
		t.Fatal("oversize source")
	}
	step.Source = "가"
	step.Before = strings.Repeat("나", 501)
	if step.valid() {
		t.Fatal("oversize context")
	}
	step.Before = ""
	step.GPT = "unknown"
	if step.valid() {
		t.Fatal("model allowlist")
	}
}
