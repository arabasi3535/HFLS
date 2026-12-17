// (v2.38.25) 초기화 확인 창 — 내려받기·삭제 확인 창과 같은 틀
//  · ResetAsk: 탭 이름 아래 「초기화」 → 그 탭에 입력·검색한 내용만 지움
//  · HomeAsk: 맨 위 제목 → 「전체 초기화」(모든 탭 입력 지움) 또는 「새로고침」(입력은 그대로, 처음 화면으로)
//  · 「취소」·바깥 누르기·휴대폰 뒤로가기 = 아무것도 하지 않음, 처음 초점은 「취소」(잘못 누름 방지)
import { useBack } from "../lib/backNav";

function Frame({ label, onClose, children }) {
  useBack(true, onClose);
  return (
    <div className="qs-bg fd-send-bg rs-ask-bg no-print" onClick={onClose}>
      <div className="qs fd-send rs-ask" role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

export function ResetAsk({ name, note, onYes, onClose }) {
  return (
    <Frame label="초기화 확인" onClose={onClose}>
      <div className="fd-send-h">
        <b>「{name}」 탭을 초기화할까요?</b>
      </div>
      <div className="rs-info">이 탭에 입력·검색한 내용을 모두 지우고 처음 상태로 돌립니다. 다른 탭은 그대로입니다.</div>
      {note && <div className="rs-note">{note}</div>}
      <div className="fd-acts">
        <button
          type="button"
          className="btn on"
          onClick={() => {
            onClose();
            onYes();
          }}
        >
          초기화
        </button>
        <button type="button" className="btn" onClick={onClose} autoFocus>
          취소
        </button>
      </div>
    </Frame>
  );
}

export function HomeAsk({ onAll, onRefresh, onClose }) {
  return (
    <Frame label="처음 화면으로" onClose={onClose}>
      <div className="fd-send-h">
        <b>처음 화면(신축 건축물)으로 돌아갈까요?</b>
      </div>
      <div className="rs-opts">
        <button type="button" className="rs-opt" onClick={onRefresh}>
          <b>새로고침</b>
          <span>입력한 내용은 그대로 두고 앱을 다시 불러옵니다.</span>
        </button>
        <button type="button" className="rs-opt rs-all" onClick={onAll}>
          <b>전체 초기화</b>
          <span>모든 탭에 입력·검색한 내용을 지우고 빈 화면으로 시작합니다.</span>
        </button>
      </div>
      <div className="rs-note">현장 확인 탭에 저장한 지적사항 기록, 관리자·공무원 로그인, 게임 기록은 전체 초기화해도 남습니다.</div>
      <div className="fd-acts">
        <button type="button" className="btn" onClick={onClose} autoFocus>
          취소
        </button>
      </div>
    </Frame>
  );
}
