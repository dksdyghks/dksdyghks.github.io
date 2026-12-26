package main

import (
	"runtime"
	"strings"
	"syscall"
	"unsafe"
)

var kernel = syscall.NewLazyDLL("kernel32.dll")

func system(name string) *syscall.LazyDLL {
	var dir [1024]uint16
	n, _, _ := kernel.NewProc("GetSystemDirectoryW").Call(uintptr(unsafe.Pointer(&dir[0])), 1024)
	if n == 0 || n > 1023 {
		panic("Windows system directory unavailable")
	}
	return syscall.NewLazyDLL(syscall.UTF16ToString(dir[:]) + "\\" + name + ".dll")
}

var user = system("user32")
var adv = system("advapi32")
var send = user.NewProc("SendMessageW")

func w(s string) *uint16    { p, _ := syscall.UTF16PtrFromString(s); return p }
func ptr(p *uint16) uintptr { return uintptr(unsafe.Pointer(p)) }
func message(h uintptr, s string) {
	a, t := w(s), w("0128 · 토론실")
	user.NewProc("MessageBoxW").Call(h, ptr(a), ptr(t), 0x40)
	runtime.KeepAlive(a)
	runtime.KeepAlive(t)
}
func fatal(s string) { message(0, s) }

// Windows Credential Manager. Generic, persisted only on this computer when requested.
const vaultName = "0128.kr / AI writing desk"

type credential struct {
	Flags, Kind     uint32
	Target, Comment *uint16
	Updated         syscall.Filetime
	Size            uint32
	Data            *byte
	Persist, Count  uint32
	Attributes      uintptr
	Alias, Username *uint16
}

func loadKeys() keys {
	var p *credential
	name := w(vaultName)
	ok, _, _ := adv.NewProc("CredReadW").Call(ptr(name), 1, 0, uintptr(unsafe.Pointer(&p)))
	runtime.KeepAlive(name)
	if ok == 0 || p == nil {
		return keys{}
	}
	defer adv.NewProc("CredFree").Call(uintptr(unsafe.Pointer(p)))
	if p.Size == 0 || p.Size > 2400 || p.Data == nil {
		return keys{}
	}
	a, c, okSplit := strings.Cut(string(unsafe.Slice(p.Data, p.Size)), "\n")
	if !okSplit {
		return keys{}
	}
	return keys{a, c}
}
func saveKeys(k keys) bool {
	data := []byte(k.GPT + "\n" + k.Claude)
	v := credential{Kind: 1, Target: w(vaultName), Size: uint32(len(data)), Data: &data[0], Persist: 2, Username: w("0128")}
	ok, _, _ := adv.NewProc("CredWriteW").Call(uintptr(unsafe.Pointer(&v)), 0)
	runtime.KeepAlive(v)
	clear(data)
	return ok != 0
}
func erase() bool {
	name := w(vaultName)
	ok, _, e := adv.NewProc("CredDeleteW").Call(ptr(name), 1, 0)
	runtime.KeepAlive(name)
	return ok != 0 || e == syscall.Errno(1168)
}

type windowClass struct {
	style                              uint32
	callback                           uintptr
	extra, winExtra                    int32
	instance, icon, cursor, background uintptr
	menuName, className                *uint16
}
type msg struct {
	hwnd    uintptr
	code    uint32
	wp, lp  uintptr
	time    uint32
	x, y    int32
	private uint32
}

func textOf(h uintptr) string {
	var v [1100]uint16
	user.NewProc("GetWindowTextW").Call(h, uintptr(unsafe.Pointer(&v[0])), uintptr(len(v)))
	return strings.TrimSpace(syscall.UTF16ToString(v[:]))
}
func setText(h uintptr, s string) {
	t := w(s)
	user.NewProc("SetWindowTextW").Call(h, ptr(t))
	runtime.KeepAlive(t)
}
func openURLInBrowser(url string) bool {
	a, u := w("open"), w(url)
	r, _, _ := system("shell32").NewProc("ShellExecuteW").Call(0, ptr(a), ptr(u), 0, 0, 1)
	runtime.KeepAlive(a)
	runtime.KeepAlive(u)
	return r > 32
}
func canReplaceWindow(h uintptr, b *bridge) bool {
	b.mu.Lock()
	busy, paired := b.busy, b.token != "" || b.launch != ""
	b.mu.Unlock()
	if busy {
		message(h, "지금 요청을 처리하고 있습니다. 현재 탭을 계속 사용하세요. 연결을 바꾸려면 먼저 웹에서 중단하고 기록을 저장하세요.")
		return false
	}
	if !paired {
		return true
	}
	warning, title := w("새 탭을 열면 기존 탭의 연결이 끊깁니다.\r\n작업을 이어가려면 먼저 웹에서 기록을 저장하세요.\r\n새 탭을 여시겠습니까?"), w("0128 · 연결 바꾸기")
	// Yes/No, default No. Declining preserves the existing connection.
	ok, _, _ := user.NewProc("MessageBoxW").Call(h, ptr(warning), ptr(title), 0x124)
	runtime.KeepAlive(warning)
	runtime.KeepAlive(title)
	return ok == 6
}

func run(b *bridge) {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	instance, _, _ := kernel.NewProc("GetModuleHandleW").Call(0)
	cursor, _, _ := user.NewProc("LoadCursorW").Call(0, 32512)
	var g, c, remember, status uintptr
	goOnline := func(h uintptr) {
		k := keys{textOf(g), textOf(c)}
		if !strings.HasPrefix(k.GPT, "sk-") || strings.HasPrefix(k.GPT, "sk-ant-") || !strings.HasPrefix(k.Claude, "sk-ant-") || strings.ContainsAny(k.GPT+k.Claude, " \r\n\t") || len(k.GPT) < 20 || len(k.Claude) < 20 {
			message(h, "OpenAI와 Anthropic의 키를 각각 확인해 주세요. 두 칸의 순서도 확인하세요.")
			return
		}
		if !canReplaceWindow(h, b) {
			return
		}
		checked, _, _ := send.Call(remember, 0xf0, 0, 0)
		if checked == 1 {
			if !saveKeys(k) {
				message(h, "Windows 자격 증명 관리자에 저장할 수 없습니다. 저장을 해제하고 다시 여세요.")
				return
			}
		} else if !erase() {
			message(h, "저장된 키를 지울 수 없습니다. Windows 자격 증명 관리자를 확인하세요.")
			return
		}
		if !openURLInBrowser(b.issue(k)) {
			b.forget()
			message(h, "기본 브라우저를 열 수 없습니다. Windows 기본 앱을 확인하세요.")
			return
		}
		setText(status, "진행 중에는 창을 열어 두세요.")
	}
	proc := func(h uintptr, m uint32, wp, lp uintptr) uintptr {
		switch m {
		case 2:
			b.forget()
			user.NewProc("PostQuitMessage").Call(0)
			return 0
		case 0x111:
			switch wp & 65535 {
			case 101:
				if wp>>16 == 0 {
					goOnline(h)
				}
				return 0
			case 103:
				if wp>>16 == 0 {
					if b.extend() {
						setText(status, "허용됨 · 웹에서 ‘이어서 진행’을 누르세요.")
					} else {
						message(h, "연결한 탭에서 40회를 모두 사용한 뒤 누르세요.")
					}
				}
				return 0
			case 102:
				if wp>>16 != 0 {
					return 0
				}
				b.forget()
				setText(g, "")
				setText(c, "")
				send.Call(remember, 0xf1, 0, 0)
				if erase() {
					setText(status, "연결을 끊고 저장된 키를 지웠습니다.")
				} else {
					message(h, "Windows 자격 증명 관리자에서 저장된 키를 확인하세요.")
				}
				return 0
			}
		}
		r, _, _ := user.NewProc("DefWindowProcW").Call(h, uintptr(m), wp, lp)
		return r
	}
	wc := windowClass{callback: syscall.NewCallback(proc), instance: instance, cursor: cursor, background: 6, className: w("Desk0128")}
	ok, _, _ := user.NewProc("RegisterClassW").Call(uintptr(unsafe.Pointer(&wc)))
	if ok == 0 {
		fatal("연결 창을 만들지 못했습니다.")
		return
	}
	create := user.NewProc("CreateWindowExW")
	title := w("0128.kr     문체 다듬기  ·  토론실  v4")
	width, _, _ := user.NewProc("GetSystemMetrics").Call(0)
	height, _, _ := user.NewProc("GetSystemMetrics").Call(1)
	h, _, _ := create.Call(0, ptr(wc.className), ptr(title), 0x00ca0000, (width-504)/2, (height-400)/2, 504, 400, 0, 0, instance, 0)
	runtime.KeepAlive(title)
	runtime.KeepAlive(wc)
	if h == 0 {
		fatal("연결 창을 열지 못했습니다.")
		return
	}
	fontName := w("Malgun Gothic")
	font, _, _ := system("gdi32").NewProc("CreateFontW").Call(^uintptr(14), 0, 0, 0, 400, 0, 0, 0, 1, 0, 0, 5, 0, ptr(fontName))
	runtime.KeepAlive(fontName)
	add := func(kind, label string, x, y, width, height, style, id uintptr) uintptr {
		ex := uintptr(0)
		if kind == "EDIT" {
			ex = 512
		}
		name, caption := w(kind), w(label)
		z, _, _ := create.Call(ex, ptr(name), ptr(caption), 0x50000000|style, x, y, width, height, h, id, instance, 0)
		runtime.KeepAlive(name)
		runtime.KeepAlive(caption)
		send.Call(z, 0x30, font, 1)
		return z
	}
	add("STATIC", "OpenAI Platform    API 키", 24, 19, 430, 23, 0, 0)
	g = add("EDIT", "", 24, 46, 438, 31, 0x100a0, 1)
	add("STATIC", "Claude Console    API 키", 24, 91, 430, 23, 0, 0)
	c = add("EDIT", "", 24, 118, 438, 31, 0x100a0, 2)
	send.Call(g, 0xc5, 1024, 0)
	send.Call(c, 0xc5, 1024, 0)
	remember = add("BUTTON", "이 PC의 Windows 자격 증명 관리자에 저장", 24, 163, 434, 28, 0x10003, 3)
	add("STATIC", "키는 각 제공사로만 전송됩니다. 토론실에 키를 붙여 넣지 마세요.", 24, 204, 446, 25, 0, 0)
	add("BUTTON", "연결 끊고 키 삭제", 24, 247, 175, 43, 0x10000, 102)
	submit := add("BUTTON", "토론실 열기", 212, 247, 250, 43, 0x10001, 101)
	status = add("STATIC", "연결 후 40회까지 요청할 수 있습니다.", 24, 314, 294, 40, 0, 0)
	add("BUTTON", "40회 더 허용", 332, 303, 130, 37, 0x10000, 103)
	next := g
	if k := loadKeys(); k.GPT != "" && k.Claude != "" {
		setText(g, k.GPT)
		setText(c, k.Claude)
		send.Call(remember, 0xf1, 1, 0)
		next = submit
	}
	user.NewProc("ShowWindow").Call(h, 5)
	user.NewProc("SetFocus").Call(next)
	var m msg
	for {
		p := uintptr(unsafe.Pointer(&m))
		code, _, _ := user.NewProc("GetMessageW").Call(p, 0, 0, 0)
		if int32(code) <= 0 {
			break
		}
		if m.code == 0x100 && m.wp == 13 && (m.hwnd == g || m.hwnd == c || m.hwnd == submit) {
			goOnline(h)
			continue
		}
		handled, _, _ := user.NewProc("IsDialogMessageW").Call(h, p)
		if handled == 0 {
			user.NewProc("TranslateMessage").Call(p)
			user.NewProc("DispatchMessageW").Call(p)
		}
	}
}
