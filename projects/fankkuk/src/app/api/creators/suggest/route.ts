import { NextResponse, type NextRequest } from "next/server";
import { readCreatorSuggestions } from "@/entities/creator/api/creator-reads";
import { SUGGEST_LIMIT, suggestLineOf, suggestQueryOf } from "@/entities/creator/model/creator-suggest";
import { createPublicReadSupabase, readPublicStorageBase } from "@/shared/api/supabase/detached";

// 상단 바 검색칸 크리에이터 자동완성(스펙 sidebar-follow-autocomplete INV-CQ1~CQ6). GET /api/creators/suggest?q=…
// 결과는 찾기 목록(로그인 전에도 열린 공개 목록)의 일부라 보는 사람과 상관없이 같다 — 쿠키 없이 브라우저 키로 읽는다(INV-CQ1·CQ5).
// 검색어는 여기서 한 번 자르고(INV-CQ3) DB 함수가 다시 자른다. 개수는 서버 상한만 쓴다(INV-CQ4 — 주소로 개수를 받지 않는다).
// 읽기 실패는 500 으로 돌려 화면이 「결과 없음」과 구별하게 한다(INV-CQ8).
export async function GET(req: NextRequest) {
  const headers = { "Cache-Control": "no-store" };
  const query = suggestQueryOf(req.nextUrl.searchParams.get("q") ?? "");
  try {
    const rows = await readCreatorSuggestions(createPublicReadSupabase(), query, SUGGEST_LIMIT);
    const storageBase = readPublicStorageBase();
    return NextResponse.json({ creators: rows.map((r) => suggestLineOf(r, storageBase)) }, { headers });
  } catch {
    return NextResponse.json({ message: "크리에이터를 불러오지 못했습니다." }, { status: 500, headers });
  }
}
