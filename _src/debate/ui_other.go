//go:build !windows

package main

import (
	"fmt"
	"os"
	"os/exec"
	"os/signal"
	"runtime"
)

func fatal(s string) { fmt.Fprintln(os.Stderr, s) }
func run(b *bridge) {
	k := keys{os.Getenv("OPENAI_API_KEY"), os.Getenv("ANTHROPIC_API_KEY")}
	if k.GPT == "" || k.Claude == "" {
		fatal("OPENAI_API_KEY 및 ANTHROPIC_API_KEY가 필요합니다.")
		return
	}
	cmd := "xdg-open"
	if runtime.GOOS == "darwin" {
		cmd = "open"
	}
	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt)
	if exec.Command(cmd, b.issue(k)).Run() != nil {
		fatal("기본 브라우저를 열지 못했습니다.")
		return
	}
	fmt.Println("0128 · 창을 닫거나 Ctrl+C를 누르면 연결이 종료됩니다.")
	<-stop
}
