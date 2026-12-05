// 시험 정리도 가입 번호 키가 있어야 한다(시험 번호의 확인 기록을 번호 해시로 지운다) — globalSetup 은 setupFiles 보다 먼저, 따로 돌아서 직접 불러온다
import "./setup-env";
import { fileURLToPath } from "node:url";
import { acquireRunLock } from "../setup/integration-run-lock";
import { removeTestAccounts } from "./account-fixtures";
import { countTestOrders, deleteTestBlocks, deleteTestOrders, DUMMY_ADDRESS_IV, MANUAL_CHECK_PROFILES_SQL, psql, SEED } from "./helpers";
import { removeTestCreator } from "./test-creator";

// 시험마다 새 주문을 만든다. 남겨 두면 쌓여서 「최근 n 건」 목록에서 시드 주문을 밀어낸다.
// 시작 전에 한 번(지난 실행이 중간에 죽어 남은 것), 끝난 뒤에 한 번 지운다.
function cleanup(): void {
  deleteTestOrders(); // 확인용 계정(qa_·widkhdl12)이 보내거나 받은 주문도 같이 지운다
  deleteTestBlocks();
  // 확인용 계정의 가입 경로 기록(metrics INV-Q4) — 남겨 두면 가입 경로 집계 시험의 분모가 흔들린다. 계정은 남긴다
  psql(`do $$ begin if to_regclass('public.signup_sources') is not null then delete from public.signup_sources where account_id in (${MANUAL_CHECK_PROFILES_SQL}); end if; end $$;`);
  // 승인 준비용 자리 표시 주소(ensureApprovalAddress) — 진짜 봉투는 iv 가 무작위라 이 줄에 걸리지 않는다
  psql(`delete from pii.creator_addresses where envelope ->> 'iv' = '${DUMMY_ADDRESS_IV}'`);
  removeTestCreator(); // 주소 시험 전용 크리에이터 — 지난 실행이 끊겨 남았으면 주소째 지운다
  removeTestAccounts(); // 비밀번호·번호 바꾸기 시험 계정(it_)과 그 기록 — 지난 실행이 끊겨 남았으면 지운다
  // 비밀번호 확인 횟수(session-login INV-L14) — 틀린 비밀번호를 넣는 시험이 시드 아이디를 막아 둔 채로 남지 않게(로컬 DB 에만 붙는다)
  psql("do $$ begin if to_regclass('public.password_attempts') is not null then delete from public.password_attempts; end if; end $$;");
  const left = countTestOrders();
  if (left !== 0) throw new Error(`시험 주문 ${left}건이 지워지지 않았다`);
}

/** 시드 크리에이터(하루)의 주소 칸 — 사람이 화면에서 등록한 진짜 봉투다. 시험은 이 칸을 건드리면 안 된다. */
function haruAddressFingerprint(): string {
  return psql(
    `select coalesce((select updated_at::text || ':' || md5(envelope::text) from pii.creator_addresses where creator_id = '${SEED.haruCreatorId}'), 'none')`,
  );
}

/** 실행 잠금 파일 — 레포를 같이 쓰는 세션·Codex 가 모두 보는 자리(git 이 무시하는 node_modules 아래) */
const RUN_LOCK_PATH = fileURLToPath(new URL("../../node_modules/.cache/fankkuk-integration-run.lock", import.meta.url));

export default function setup(): () => void {
  // 정리보다 먼저 잡는다 — 다른 실행이 돌고 있으면 그 실행의 시험 데이터를 지우기 전에 여기서 멈춘다
  const release = acquireRunLock(RUN_LOCK_PATH);
  let haruBefore: string;
  try {
    cleanup();
    haruBefore = haruAddressFingerprint();
  } catch (e) {
    release();
    throw e;
  }
  return () => {
    try {
      cleanup();
      const haruAfter = haruAddressFingerprint();
      if (haruAfter !== haruBefore) throw new Error(`시험이 하루의 주소 칸을 바꿨다: ${haruBefore} → ${haruAfter}`);
    } finally {
      release();
    }
  };
}
