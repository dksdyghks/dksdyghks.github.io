package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"regexp"
)

// Keep exactly one response in memory per connection. The tab may lose
// a response to a POST, but an already accepted ID never starts another call.
type pendingTurn struct {
	id     string
	cancel context.CancelFunc
	status int
	result obj
}

var turnID = regexp.MustCompile("^[a-f0-9]{32}$")

// Caller holds b.mu. Session changes invalidate all old receipts.
func (b *bridge) clearTurns() {
	if b.pending != nil && b.pending.cancel != nil {
		b.pending.cancel()
	}
	b.pending = nil
	b.seen = nil
}

func (b *bridge) poll(w http.ResponseWriter, r *http.Request) {
	var q struct{ ID string }
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 128)).Decode(&q) != nil || !turnID.MatchString(q.ID) {
		fail(w, 400, "발언 번호를 확인하세요.")
		return
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	if !auth(r.Header.Get("Authorization"), b.token) {
		fail(w, 401, "이 탭의 연결이 바뀌었습니다. 기록을 저장하세요.")
		return
	}
	p := b.pending
	if p == nil || p.id != q.ID {
		if r.URL.Path == "/cancel" {
			if b.seen == nil {
				b.seen = make(map[string]bool)
			}
			b.seen[q.ID] = true // Cancellation can race a slow upload.
			write(w, 200, obj{"cancelled": true})
			return
		}
		fail(w, 404, "PC에 이 발언의 결과가 없습니다. 자동으로 다시 보내지 않았습니다.")
		return
	}
	if r.URL.Path == "/cancel" {
		if p.cancel != nil {
			p.cancel()
		}
		write(w, 200, obj{"cancelled": p.status == 0})
		return
	}
	if p.status == 0 {
		write(w, 202, obj{"pending": true, "received": b.received})
		return
	}
	write(w, p.status, p.result)
}

func (b *bridge) startTurn(w http.ResponseWriter, r *http.Request) {
	var req struct {
		ID   string
		Turn turn
	}
	d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 970000))
	d.DisallowUnknownFields()
	if d.Decode(&req) != nil || d.Decode(&struct{}{}) != io.EOF || !turnID.MatchString(req.ID) || !req.Turn.valid() {
		fail(w, 400, "원고 길이와 교정 설정을 확인하세요.")
		return
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	if !auth(r.Header.Get("Authorization"), b.token) {
		fail(w, 401, "이 탭의 연결이 바뀌었습니다. 기록을 저장하세요.")
		return
	}
	if b.pending != nil && b.pending.id == req.ID {
		write(w, 202, obj{"pending": true})
		return
	}
	if b.seen[req.ID] {
		fail(w, 409, "이미 처리한 요청입니다. 다시 청구하지 않았습니다.")
		return
	}
	if b.busy {
		fail(w, 409, "앞선 요청이 끝난 뒤 다시 시도하세요.")
		return
	}
	if b.used >= batchSize {
		fail(w, 429, batchMessage)
		return
	}
	if b.seen == nil {
		b.seen = make(map[string]bool)
	}
	b.seen[req.ID] = true
	b.used++
	b.busy = true
	b.received = -1
	ctx, cancel := context.WithCancel(context.Background())
	p := &pendingTurn{id: req.ID, cancel: cancel}
	b.pending = p
	go b.processTurn(ctx, p, b.pair, req.Turn)
	write(w, 202, obj{"pending": true})
}

const batchMessage = "40회 호출했습니다. PC 프로그램에서 ‘40회 더 허용’을 누른 뒤 여기서 ‘이어서 진행’을 누르세요."

func (b *bridge) processTurn(ctx context.Context, p *pendingTurn, k keys, t turn) {
	result, err := b.generate(ctx, k, t)
	b.mu.Lock()
	defer b.mu.Unlock()
	b.busy = false
	b.received = -1
	if b.pending != p {
		return
	}
	if ctx.Err() != nil {
		err = fmt.Errorf("요청을 중단했습니다. 이미 보낸 요청은 청구될 수 있습니다.")
	}
	p.cancel()
	p.cancel = nil
	p.status = 200
	if err != nil {
		p.status = 502
		result = obj{"error": err.Error(), "raiseLimit": result["raiseLimit"] == true, "reason": result["reason"]}
	}
	p.result = result
}
