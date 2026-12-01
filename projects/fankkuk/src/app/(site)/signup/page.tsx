import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { readSealingPublicKeyPem } from "@/shared/lib/envelope/sealing-key-config";
import { SiteFooter } from "@/widgets/site-footer/ui/site-footer";
import { loadSession, signedInHome } from "@/widgets/site-header/api/session-header";
import { SiteHeader } from "@/widgets/site-header/ui/site-header";
import { SignupPage } from "@/widgets/signup/ui/signup-page";

// 검색 결과 설명(2026-12-01 사용자 확인 문구 그대로 — 글자·문장부호를 바꾸지 않는다)
export const metadata: Metadata = {
  title: "회원가입",
  description: "팬 또는 크리에이터로 팬꾹에 가입할 수 있어요. 유형을 고르고 회원 정보를 입력한 뒤 휴대폰 번호를 확인하면 가입이 끝나요.",
};

export const dynamic = "force-dynamic";

// 이미 로그인한 사람은 자기 첫 화면으로 보낸다 — 손님 화면을 보여 주면 로그인이 풀린 것처럼 보인다.
export default async function Page() {
  const { viewer } = await loadSession();
  const home = signedInHome(viewer);
  if (home) redirect(home);
  return (
    <>
      <SiteHeader role="guest" current="/signup" />
      {/* 크리에이터 3단계에서 이름·생년월일·번호를 봉인할 공개키(signup INV-U19 ⑤ — 승인 서명 연결과 같은 키) */}
      <SignupPage sealingKeyPem={readSealingPublicKeyPem(process.env)} />
      <SiteFooter />
    </>
  );
}
