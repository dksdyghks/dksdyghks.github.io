package main

// The two drafts and their reviews are independent until the synthesis turn.
// These roles are based on position, so the author can reverse the first speaker.
var tenStages = [...]string{
	"독립 초안 A. 독자가 행위 주체와 이유를 따라갈 수 있도록 호응과 지시어를 고친다. 필자의 문장 리듬을 남기고 손볼 필요가 없는 문장은 그대로 둔다.",
	"독립 초안 B. 원문만 읽고 앞 문장의 논거가 다음 문장에 연결되는지 살펴 독자적인 교정안을 만든다. 정보와 저자의 평가를 섞지 않는다.",
	"B안의 법적 의미를 원문과 대조한다. 권한의 주체와 상대방, 요건ㆍ예외ㆍ효과, 재량과 의무, 부정과 단정의 정도가 달라진 대목을 찾는다.",
	"A안의 논증을 원문과 대조한다. 사실의 서술에서 필자의 결론에 이르는 이유가 남았는지, 판결의 이유와 필자의 비판을 구별하는지, 반론과 답변의 연결이 유지되는지 점검한다.",
	"두 초안과 교차 검토를 종합한다. 문장마다 원문, A안, B안에서 논증과 필자의 목소리를 가장 잘 살리는 표현을 고른다. 대안이 비슷하면 원문을 택한다. 서로 다른 논거를 섞지 않는다.",
	"통합안의 논증을 반대 견해에서 검토한다. 앞뒤 판단이 서로 양립하는지, 근거보다 강한 결론이나 생략된 전제가 있는지 확인한다. 원문 자체의 문제는 ‘저자 확인’으로 남기고 논거를 만들어 메우지 않는다.",
	"통합안을 원문 및 반론 검토와 대조한다. 연결이 약해진 곳은 원문에 있는 이유로만 복구하고, 실질적인 견해 변경을 요구하는 지적은 유보한다.",
	"문체를 전담한다. 독자가 다시 읽게 되는 부분에 한해 주어와 술어, 조사, 반복, 번역투, 어미의 리듬을 검토한다. 긴 설명은 이유와 결론의 연결을 살리고 짧은 판례 평가는 늘리지 않는다.",
	"문체 지적을 선별하여 반영한다. 원문 첫 문장부터 마지막 문장까지 일대일로 재대조하고 직접 인용, 각주, 수치, 조문, 사건번호, 단서와 빠진 문단을 원문대로 복구한다.",
	"최종 교정자다. 직전 안을 원문과 다시 대조해 잘못 바뀐 부분만 복원한다. 인용과 주석의 위치, 핵심 용어와 법적 효과를 확인한다. 취향에 따른 재작성은 멈춘다. 견해가 달라지는 대목은 원문을 유지하고 저자 확인 사항으로 따로 적는다.",
}

func (t turn) fullDraft() bool {
	n := len(t.Prior)
	if t.Mode != "edit" {
		return false
	}
	if t.Total == 10 {
		switch n {
		case 0, 1, 4, 6, 8, 9:
			return true
		}
		return false
	}
	return n%2 == 0 || n == t.Total-1
}

func (t turn) include(i int) bool {
	if t.Mode != "edit" || t.Total != 10 {
		return true
	}
	n := len(t.Prior)
	switch n {
	case 1:
		return false
	case 2:
		return i == 1
	case 3:
		return i == 0
	case 4:
		return true
	}
	// Keep the latest complete draft and its critique. Avoid replaying obsolete
	// versions that could override corrections or waste the input budget.
	if n >= 5 {
		return i == n-1 || (n == 6 || n == 8) && i == n-2
	}
	return true
}

func (t turn) editInstruction() string {
	n := len(t.Prior)
	if t.Total == 10 {
		return tenStages[n]
	}
	switch {
	case n == 0:
		return tenStages[0]
	case n == t.Total-1:
		return tenStages[9]
	case n == 1 && t.Total == 6:
		return "원문과 초안의 논거, 요건과 법적 효과, 단정의 강도 및 반론에 대한 답변을 대조한다."
	case n == 3 && t.Total == 6:
		return "수정안의 문장 호응과 리듬을 읽고, 원문 대비 누락된 문단ㆍ인용ㆍ수치와 바뀐 각주 위치를 찾는다."
	case n%2 == 1:
		return "직전 안의 의미와 논증, 단정의 강도, 문체와 각주를 원문에 비추어 검토한다."
	default:
		return "직전 비평의 타당성을 확인한 뒤 원문과 대조하여 수용할 부분만 반영한다. 논지를 바꾸는 제안은 유보한다."
	}
}
