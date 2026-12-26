package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func testTask(id string) string {
	data, _ := json.Marshal(obj{"id": id, "turn": turn{Mode: "edit", First: "Claude", Total: 10, GPT: "gpt-6.3-astra", Claude: "claude-fable-5-2", Source: "제10조를 인용한다."}})
	return string(data)
}
func receipt(id string) string {
	raw, _ := json.Marshal(obj{"id": id})
	return string(raw)
}
func waitTurn(t *testing.T, b *bridge) {
	t.Helper()
	until := time.Now().Add(3 * time.Second)
	for time.Now().Before(until) {
		b.mu.Lock()
		done := !b.busy
		b.mu.Unlock()
		if done {
			return
		}
		time.Sleep(time.Millisecond)
	}
	t.Fatal("worker hung")
}
func delayedBridge(n *atomic.Int32, gate <-chan struct{}, reason string) *bridge {
	b := &bridge{address: "127.0.0.1:55117", token: "local-token", pair: keys{"not-a-real-key-g", "not-a-real-key-c"}}
	b.client = &http.Client{Transport: intercept(func(r *http.Request) (*http.Response, error) {
		n.Add(1)
		select {
		case <-r.Context().Done():
			return nil, r.Context().Err()
		case <-gate:
		}
		raw := mockClaude("교정된 문장", reason)
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(raw)), Header: http.Header{"Content-Type": []string{"text/event-stream"}}}, nil
	})}
	return b
}

func TestSurviveBrowserDrop(t *testing.T) {
	var n atomic.Int32
	gate := make(chan struct{})
	b := delayedBridge(&n, gate, "end_turn")
	id := strings.Repeat("a", 32)
	id2 := strings.Repeat("b", 32)
	// Cancel the browser's original POST context before polling.
	ctx, cancel := context.WithCancel(context.Background())
	req := httptest.NewRequestWithContext(ctx, "POST", "http://"+b.address+"/start", strings.NewReader(testTask(id)))
	req.Header.Set("Origin", origin)
	req.Header.Set("Authorization", "Bearer "+b.token)
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	b.ServeHTTP(w, req)
	cancel()
	if w.Code != 202 {
		t.Fatal(w.Code)
	}
	web(t, b, origin, b.token, "/start", testTask(id), 202)
	web(t, b, origin, b.token, "/start", testTask(id2), 409)
	web(t, b, origin, b.token, "/result", receipt(id), 202)
	web(t, b, origin, "bad", "/result", receipt(id), 401)
	web(t, b, origin, b.token, "/result", receipt(id2), 404)
	close(gate)
	waitTurn(t, b)
	web(t, b, origin, b.token, "/start", testTask(id), 202)
	for range 3 {
		got := web(t, b, origin, b.token, "/result", receipt(id), 200)
		if !strings.Contains(got, "교정된 문장") || strings.Contains(got, "private") {
			t.Fatal(got)
		}
	}
	if n.Load() != 1 {
		t.Fatal("duplicate request")
	}
	web(t, b, origin, b.token, "/start", testTask(id2), 202)
	waitTurn(t, b)
	web(t, b, origin, b.token, "/start", testTask(id), 409)
	web(t, b, origin, b.token, "/result", receipt(id), 404)
	b.issue(keys{})
	if b.pending != nil || len(b.seen) > 0 {
		t.Fatal("stale state")
	}
	web(t, b, origin, "local-token", "/result", receipt(id2), 401)
}
func TestCancelTurn(t *testing.T) {
	var n atomic.Int32
	gate := make(chan struct{})
	b := delayedBridge(&n, gate, "end_turn")
	id, id2 := strings.Repeat("1", 32), strings.Repeat("2", 32)
	web(t, b, origin, b.token, "/cancel", receipt(id), 200)
	web(t, b, origin, b.token, "/start", testTask(id), 409)
	web(t, b, origin, b.token, "/start", testTask("bad"), 400)
	if n.Load() != 0 {
		t.Fatal("cancelled or invalid request reached the provider")
	}
	web(t, b, origin, b.token, "/start", testTask(id2), 202)
	web(t, b, origin, b.token, "/cancel", receipt(id2), 200)
	waitTurn(t, b)
	got := web(t, b, origin, b.token, "/result", receipt(id2), 502)
	if !strings.Contains(got, "중단") || strings.Contains(got, "교정된 문장") {
		t.Fatal(got)
	}
	close(gate)
}
func TestStoppedReceipt(t *testing.T) {
	for _, reason := range []string{"refusal", "max_tokens", "server_timeout", "unknown-secret"} {
		var n atomic.Int32
		gate := make(chan struct{})
		close(gate)
		b := delayedBridge(&n, gate, reason)
		id := strings.Repeat("c", 32)
		web(t, b, origin, b.token, "/start", testTask(id), 202)
		waitTurn(t, b)
		got := web(t, b, origin, b.token, "/result", receipt(id), 502)
		if strings.Contains(got, "교정된 문장") || strings.Contains(got, "unknown-secret") || !strings.Contains(got, safeReason(reason)) || n.Load() != 1 {
			t.Fatal(got)
		}
	}
}
func TestStreamEndings(t *testing.T) {
	raw := mockClaude("문장", "end_turn")
	if a, err := readClaude(strings.NewReader(strings.TrimRight(raw, "\r\n")), func(int) {}); err != nil || a.Stop != "end_turn" {
		t.Fatal("final event", err)
	}
	raw = mockClaude("미완성", "max_tokens")
	raw = raw[:strings.LastIndex(raw, "data:")]
	if a, err := readClaude(strings.NewReader(raw), func(int) {}); err != nil || a.Stop != "max_tokens" {
		t.Fatal("lost reason", err)
	}
}

func TestLongSession(t *testing.T) {
	var n atomic.Int32
	gate := make(chan struct{})
	close(gate)
	b := delayedBridge(&n, gate, "end_turn")
	for i := 1; i <= 130; i++ {
		id := fmt.Sprintf("%032x", i)
		web(t, b, origin, b.token, "/start", testTask(id), 202)
		waitTurn(t, b)
		web(t, b, origin, b.token, "/result", receipt(id), 200)
	}
	// The first request is still protected against replay after many new ones.
	web(t, b, origin, b.token, "/start", testTask(fmt.Sprintf("%032x", 1)), 409)
	if n.Load() != 130 {
		t.Fatalf("got %d provider requests", n.Load())
	}
}
