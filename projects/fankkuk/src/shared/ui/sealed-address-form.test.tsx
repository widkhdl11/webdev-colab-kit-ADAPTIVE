import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SealedAddressForm } from "./sealed-address-form";

// 주소 검색 창 스크립트는 시험에서 불러오지 않는다
vi.mock("@/shared/lib/postcode/load-postcode", async (orig) => ({
  ...(await orig<typeof import("@/shared/lib/postcode/load-postcode")>()),
  loadPostcode: () => new Promise(() => {}),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const base = {
  idPrefix: "t",
  sealingKeyPem: "-----BEGIN PUBLIC KEY-----\nx\n-----END PUBLIC KEY-----",
  toPlaintext: () => "",
  classify: () => null,
  submitClassName: "btn",
  submitContent: () => "저장",
  onLoginExpired: () => {},
  send: async () => ({ kind: "ok" as const }),
  onSaved: () => {},
};

// 2026-11-30 사용자 지시: 가입에서 닉네임·아이디·번호 인증까지 했는데 받는 사람 이름·번호를 또 쓰라니 헷갈린다 —
// 두 칸이 무엇에 쓰이고 어떻게 저장되는지 칸 바로 아래에 적는다(택배 기사 배송 연락 · 암호화 저장)
const RECIPIENT_NOTE = "받는 사람 이름과 휴대폰 번호는 택배 기사님이 배송할 때 연락용으로 씁니다. 주소와 함께 암호화해 저장합니다.";

describe("받는 사람 칸 안내", () => {
  it("이름·번호 칸 아래에 쓰임새와 암호화 저장 안내가 있고, 두 칸이 그 안내를 설명으로 가리킨다", () => {
    act(() => root.render(<SealedAddressForm {...base} />));
    const note = [...host.querySelectorAll("p")].find((p) => p.textContent === RECIPIENT_NOTE);
    expect(note).toBeDefined();
    for (const name of ["recipientName", "phone"]) {
      const input = host.querySelector<HTMLInputElement>(`#t-${name}`);
      expect(input?.getAttribute("aria-describedby") ?? "", name).toContain(note!.id);
    }
  });

  it("받는 이름을 칸으로 받지 않는 폼(고정 이름)에는 이름 안내가 없다", () => {
    act(() => root.render(<SealedAddressForm {...base} fixedRecipientName="팬꾹" />));
    expect(host.textContent).not.toContain("받는 사람 이름과 휴대폰 번호는");
  });
});
