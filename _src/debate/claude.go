package main

import (
	"bufio"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"strings"
	"unicode/utf8"
)

type responseBlock struct{ Type, Text string }
type tokenUsage struct {
	Input  int `json:"input_tokens"`
	Output int `json:"output_tokens"`
}
type modelResponse struct {
	Status  string
	Stop    string `json:"stop_reason"`
	Output  []struct{ Content []responseBlock }
	Content []responseBlock
	Usage   tokenUsage
}

// Only send known reasons to the browser. Provider errors and unpublished input
// can contain private material. Never promote a partial reply to a completed draft.
func safeReason(s string) string {
	switch s {
	case "max_tokens", "refusal", "model_context_window_exceeded", "pause_turn", "server_timeout", "tool_use":
		return s
	}
	return "unknown"
}

func claudeStop(reason string, limit int, raised bool) error {
	switch reason {
	case "end_turn", "stop_sequence":
		return nil
	case "max_tokens":
		if raised {
			return fmt.Errorf("Claude가 늘린 출력 한도(%d토큰, max_tokens)에 도달했습니다. 원문 분량이나 설정을 조정하세요. 미완성 답변은 반영하지 않았습니다.", limit)
		}
		return fmt.Errorf("Claude가 추론을 포함한 출력 한도(%d토큰, max_tokens)에 도달했습니다. ‘이어서 진행’을 누르면 이 발언만 한도를 늘려 다시 요청한 뒤 계속합니다. 추가 요금이 발생할 수 있습니다.", limit)
	case "refusal":
		return errors.New("Claude가 이 요청에 대한 답변을 거절했습니다(refusal). 원문과 요청 사항을 확인하세요. 같은 요청을 자동으로 다시 보내지 않습니다.")
	case "model_context_window_exceeded":
		return errors.New("Claude가 처리할 수 있는 문맥 길이를 초과했습니다(model_context_window_exceeded). 기록을 저장하고 원고를 줄여 주세요.")
	case "pause_turn":
		return errors.New("Claude가 작업을 일시 정지했습니다(pause_turn). 이번 답변은 반영하지 않았습니다.")
	case "server_timeout":
		return errors.New("Claude 서버에서 처리 시간이 초과됐습니다(server_timeout). 잠시 뒤 이어서 진행할 수 있습니다.")
	case "tool_use":
		return errors.New("Claude가 지원하지 않는 도구를 요청했습니다(tool_use). 도구를 사용하지 않는 교정 요청으로 바꿔 주세요.")
	default:
		return errors.New("Claude의 응답에서 종료 사유를 확인할 수 없습니다. 미완성 답변은 반영하지 않았습니다.")
	}
}

var brokenStream = errors.New("Claude의 응답이 도중에 끊겼습니다. 완료된 발언은 유지됩니다. 다시 요청하면 추가 요금이 발생할 수 있습니다.")

// Collect SSE only on the PC. Ignore private thinking/signatures, pings and
// future events. An EOF without a final message_stop is not success.
func readClaude(r io.Reader, progress func(int)) (modelResponse, error) {
	var out modelResponse
	scanner := bufio.NewScanner(io.LimitReader(r, 16<<20))
	scanner.Buffer(make([]byte, 4096), 3<<20)
	var data, text strings.Builder
	started, open, visible := false, false, false
	index, count := 0, 0
	for {
		line := ""
		if scanner.Scan() {
			line = scanner.Text()
		} else if scanner.Err() != nil || data.Len() == 0 {
			break
		}
		if strings.HasPrefix(line, "data:") {
			if data.Len()+len(line) > 3<<20 {
				return out, brokenStream
			}
			if data.Len() > 0 {
				data.WriteByte('\n')
			}
			data.WriteString(strings.TrimPrefix(line[5:], " "))
			continue
		}
		if line != "" || data.Len() == 0 {
			continue
		}
		var e struct {
			Type    string
			Index   int
			Message struct{ Usage tokenUsage }
			Usage   tokenUsage
			Block   responseBlock `json:"content_block"`
			Delta   struct {
				Type, Text string
				Stop       string `json:"stop_reason"`
			}
			Error struct{ Type string }
		}
		if json.Unmarshal([]byte(data.String()), &e) != nil {
			return out, brokenStream
		}
		data.Reset()
		switch e.Type {
		case "message_start":
			if started {
				return out, brokenStream
			}
			started = true
			out.Usage = e.Message.Usage
			progress(0)
		case "content_block_start":
			if !started || open || e.Index != index {
				return out, brokenStream
			}
			open, visible = true, e.Block.Type == "text"
			if visible {
				text.WriteString(e.Block.Text)
				count += utf8.RuneCountInString(e.Block.Text)
			}
		case "content_block_delta":
			if !open || e.Index != index {
				return out, brokenStream
			}
			if visible && e.Delta.Type == "text_delta" {
				text.WriteString(e.Delta.Text)
				count += utf8.RuneCountInString(e.Delta.Text)
				progress(count)
			}
		case "content_block_stop":
			if !open || e.Index != index {
				return out, brokenStream
			}
			if visible {
				out.Content = append(out.Content, responseBlock{"text", text.String()})
				text.Reset()
			}
			open = false
			index++
		case "message_delta":
			if e.Delta.Stop != "" {
				out.Stop = e.Delta.Stop
			}
			if e.Usage.Input > 0 {
				out.Usage.Input = e.Usage.Input
			}
			if e.Usage.Output > 0 {
				out.Usage.Output = e.Usage.Output
			}
		case "message_stop":
			if out.Stop != "" && out.Stop != "end_turn" && out.Stop != "stop_sequence" {
				return out, nil
			}
			if !started || open {
				return out, brokenStream
			}
			return out, nil
		case "error":
			switch e.Error.Type {
			case "overloaded_error":
				return out, errors.New("Claude 서버가 혼잡합니다. 잠시 뒤 이어서 진행해 주세요.")
			case "rate_limit_error":
				return out, errors.New("Claude 호출 한도에 도달했습니다. 잠시 뒤 이어서 진행해 주세요.")
			}
			return out, brokenStream
		}
	}
	// An explicit rejection or token cap must not be misreported as a
	// transport failure, even when the connection ends before message_stop.
	if out.Stop != "" && out.Stop != "end_turn" && out.Stop != "stop_sequence" {
		return out, nil
	}
	return out, brokenStream
}
