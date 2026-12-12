import { NextResponse } from "next/server";
import { readSuggestDirectory } from "@/entities/creator/api/creator-reads";
import { SUGGEST_DIRECTORY_MAX, suggestLineOf } from "@/entities/creator/model/creator-suggest";
import { createPublicReadSupabase, readPublicStorageBase } from "@/shared/api/supabase/detached";

// 상단 바 검색칸에 초점이 갈 때 받아 두는 찾기 목록(스펙 sidebar-follow-autocomplete INV-CQ11). GET /api/creators/suggest/directory
// 크리에이터 찾기 화면이 로그인 전에도 통째로 내는 목록과 같은 사람·같은 순서이고, 칸은 자동완성 줄에 필요한 것만이다(INV-CQ5) —
// 보는 사람과 상관없이 같아 쿠키 없이 브라우저 키로 읽는다. 앞 SUGGEST_DIRECTORY_MAX 명까지, 넘치면 complete=false.
// 읽기 실패는 500 — 화면은 받은 목록 없이 지금처럼 검색어마다 서버에 묻는다.
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    const { rows, complete } = await readSuggestDirectory(createPublicReadSupabase(), SUGGEST_DIRECTORY_MAX);
    const storageBase = readPublicStorageBase();
    return NextResponse.json({ creators: rows.map((r) => suggestLineOf(r, storageBase)), complete }, { headers });
  } catch {
    return NextResponse.json({ message: "크리에이터를 불러오지 못했습니다." }, { status: 500, headers });
  }
}
