"""0041 연결 도장의 DB 강제 장치를 하나씩 지워 시험이 실패하는지 본다 — 로컬 전용, 사람이 직접 실행한다.

변이마다: 0041 사본에서 장치 하나만 지운 파일을 로컬 DB 에 적용 → 관련 통합 시험 → 원본 0041 을 다시 적용(다시 돌려도 결과가 같은 파일이다).
끝나면 표로 「잡힘(시험 실패)」·「놓침(시험 통과)」을 출력한다. 놓침이 있으면 그 장치를 붙드는 시험이 없다는 뜻이다.
실행: python supabase/manual/mutate-0041-local.py   (projects/fankkuk 에서)
"""

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SQL = ROOT / "supabase" / "manual" / "0041_signature_link_attestation.sql"
TESTS = ["signature-link-attestation-db", "approval-attestation-db", "signature-link-db", "signup-kakao-sign-db", "approval-sign-db"]

RAW = "(select * from pii.signature_links x where x.creator_id = {arg})"

# (이름표, 바꿀 글자, 바꿀 글자) — 바꿀 글자는 파일에 정확히 한 번 있어야 한다
MUTATIONS = [
    ("M1 판정 함수가 도장을 보지 않음",
     "where l.creator_id = p_creator and l.attestation is not null and l.link_request_id is not null;",
     "where l.creator_id = p_creator;"),
    ("M2 my_signature_link 가 판정 함수를 거치지 않음",
     "left join lateral pii.valid_signature_link(c.id) l on true",
     "left join lateral " + RAW.format(arg="c.id") + " l on true"),
    ("M3 creator_signature_linked 가 판정 함수를 거치지 않음",
     "select exists (select 1 from pii.valid_signature_link(p_creator));",
     "select exists (select 1 from " + RAW.format(arg="p_creator") + " y);"),
    ("M4 주문 거부가 판정 함수를 거치지 않음",
     "if not exists (select 1 from pii.valid_signature_link(new.creator_id)) then",
     "if not exists (select 1 from " + RAW.format(arg="new.creator_id") + " y) then"),
    ("M5 승인 시작이 판정 함수를 거치지 않음",
     "into v_env, v_link_req, v_link_att from pii.valid_signature_link(v_order.creator_id) l;",
     "into v_env, v_link_req, v_link_att from " + RAW.format(arg="v_order.creator_id") + " l;"),
    ("M6 주소 등록 서명 시작이 판정 함수를 거치지 않음",
     "into v_link, v_link_req, v_link_att from pii.valid_signature_link(v_creator_id) l;",
     "into v_link, v_link_req, v_link_att from " + RAW.format(arg="v_creator_id") + " l;"),
    # 연결을 적는 길의 도장 검사 — 표의 꼴 제약(attestation 43자·요청 ID 와 짝)이 두 번째 장치라, 이것만 지우면 놓칠 수 있다(그대로 보고한다)
    ("M7 설정 연결 settle 이 도장 없음을 받음",
     "  if p_signed_content is distinct from v_req.payload or v_req.gateway_tx_id is null\n     or p_link_attestation is null or p_link_attestation !~ '^[A-Za-z0-9_-]{43}$' then",
     "  if p_signed_content is distinct from v_req.payload or v_req.gateway_tx_id is null then"),
    ("M8 가입 서명 settle 이 도장 없음을 받음",
     "  if p_outcome <> 'signed' or p_signed_content is null or p_signed_content <> v_req.payload\n     or p_link_attestation is null or p_link_attestation !~ '^[A-Za-z0-9_-]{43}$' then",
     "  if p_outcome <> 'signed' or p_signed_content is null or p_signed_content <> v_req.payload then"),
    ("M9 가입 연결이 도장 없는 요청으로 연결함",
     "     or v_req.link_attestation is null or v_req.link_attestation !~ '^[A-Za-z0-9_-]{43}$' then\n    raise exception '본인 확인을 쓸 수 없다'",
     " then\n    raise exception '본인 확인을 쓸 수 없다'"),
]


def occurrences(text: str, needle: str) -> int:
    return text.count(needle)


def apply_sql(path: Path) -> bool:
    with path.open("rb") as f:
        r = subprocess.run(
            ["docker", "exec", "-i", "supabase_db_fankkuk", "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-q"],
            stdin=f, capture_output=True,
        )
    if r.returncode != 0:
        print(r.stderr.decode("utf-8", "replace")[-800:])
    return r.returncode == 0


def run_tests() -> bool:
    r = subprocess.run(
        "npx vitest run --config vitest.integration.config.mts " + " ".join(TESTS),
        cwd=ROOT, shell=True, capture_output=True,
    )
    tail = r.stdout.decode("utf-8", "replace").splitlines()
    print("   ", next((l.strip() for l in tail if l.strip().startswith("Tests")), "(Tests 줄 없음)"))
    return r.returncode == 0


def main() -> int:
    original = SQL.read_text(encoding="utf-8")
    for _, old, _ in MUTATIONS:
        if occurrences(original, old) != 1:
            print(f"변이 자리를 찾지 못했다(0041 이 바뀜?): {old[:80]}")
            return 2
    mutated_path = ROOT / "supabase" / "manual" / ".mutated-0041.sql"
    results = []
    try:
        for label, old, new in MUTATIONS:
            print(f"== {label}")
            mutated_path.write_text(original.replace(old, new), encoding="utf-8")
            if not apply_sql(mutated_path):
                results.append((label, "적용 실패"))
                continue
            passed = run_tests()
            results.append((label, "놓침(시험 통과)" if passed else "잡힘(시험 실패)"))
            if not apply_sql(SQL):
                print("원본 0041 을 다시 적용하지 못했다 — 여기서 멈춘다. apply-0041.sh 를 직접 다시 돌려라")
                return 1
    finally:
        if mutated_path.exists():
            mutated_path.unlink()
    print("\n결과")
    for label, r in results:
        print(f"  {r:14} {label}")
    print("원본 0041 이 다시 적용된 상태로 끝났다.")
    return 0 if all(r.startswith("잡힘") for _, r in results) else 1


if __name__ == "__main__":
    sys.exit(main())
