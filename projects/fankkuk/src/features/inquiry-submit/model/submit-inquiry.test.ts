import { describe, expect, it } from "vitest";
import { MailError, type OutgoingMail } from "@/shared/api/mail/send";
import { SITE_INFO } from "@/shared/config/site-info";
import { notifyInquiryReceived } from "../lib/inquiry-received-mail";
import { submitInquiry } from "./submit-inquiry";

function fakeClient(error: { code: string } | null) {
  const calls: { fn: string; args: unknown }[] = [];
  const client = {
    rpc: async (fn: string, args: unknown) => {
      calls.push({ fn, args });
      return { data: error ? null : "3f1c2b7a-9d4e-4c1a-8b2f-0a1b2c3d4e5f", error };
    },
  } as never;
  return { calls, client };
}

const OK = { kind: "gift", title: " 선물 문의 ", body: "본문", orderNo: "fc-7k3m9" };

describe("1:1 문의 등록 (INV-K11, 결정 d25)", () => {
  it("다듬은 값으로 DB 함수를 부르고 200 — 쓴 사람은 넘기지 않는다", async () => {
    const { calls, client } = fakeClient(null);
    expect(await submitInquiry(client, OK)).toEqual({ status: 200, body: { ok: true } });
    expect(calls).toEqual([{ fn: "create_inquiry", args: { p_kind: "gift", p_title: "선물 문의", p_body: "본문", p_order_no: "FC-7K3M9" } }]);
  });

  it("(실패경로): 입력이 틀리면 DB 를 부르지 않고 400 + 걸린 칸", async () => {
    const { calls, client } = fakeClient(null);
    expect(await submitInquiry(client, { ...OK, orderNo: "AB-1234" })).toEqual({
      status: 400,
      body: { message: "주문번호는 FC-7K3M9 형식으로 입력해 주세요.", field: "orderNo" },
    });
    expect(calls).toEqual([]);
  });

  it("(실패경로): 로그인하지 않았으면(DB 42501) 401", async () => {
    const { client } = fakeClient({ code: "42501" });
    expect(await submitInquiry(client, OK)).toEqual({ status: 401, body: { message: "로그인하고 문의를 남겨 주세요." } });
  });

  it("(실패경로): DB 가 한도로 거부하면 400, 그 밖은 500", async () => {
    expect((await submitInquiry(fakeClient({ code: "22023" }).client, OK)).status).toBe(400);
    expect((await submitInquiry(fakeClient({ code: "XX000" }).client, OK)).status).toBe(500);
  });

  it("INV-K12 (실패경로): 문의가 제한된 계정(DB P0051)이면 403 「현재 1:1 문의 이용이 제한되어 있습니다.」", async () => {
    expect(await submitInquiry(fakeClient({ code: "P0051" }).client, OK)).toEqual({
      status: 403,
      body: { message: "현재 1:1 문의 이용이 제한되어 있습니다." },
    });
  });
});

// admin-console INV-K20 — 1:1 문의가 새로 등록되면 운영 메일 주소로 한 통(닉네임·관리자 「1:1 문의」 주소만). 등록 응답은 메일을 기다리지 않는다.
describe("INV-K20: 1:1 문의 접수 운영자 메일", () => {
  const ORIGIN = "https://fankkuk.test";
  const ID = "3f1c2b7a-9d4e-4c1a-8b2f-0a1b2c3d4e5f";
  const PRIVATE = { kind: "gift", title: "주소 문의", body: "010-1234-5678 로 연락 주세요", orderNo: "fc-7k3m9" };

  function mailer(mode: "ok" | "fail" | "config" = "ok") {
    const sent: OutgoingMail[] = [];
    const getMailer = () => {
      if (mode === "config") throw new Error("메일 설정 없음");
      return {
        appOrigin: ORIGIN,
        send: async (m: OutgoingMail) => {
          if (mode === "fail") throw new MailError("resend_network");
          sent.push(m);
          return { id: "mail-1" };
        },
      };
    };
    return { sent, getMailer };
  }

  it("INV-K20 (S20): 등록되면 운영 주소로 한 통 — 닉네임·관리자 「1:1 문의」 주소만, 문의 제목·본문·주문번호·전화번호는 없다. 메일은 응답 뒤에 보낸다", async () => {
    const { client } = fakeClient(null);
    const m = mailer();
    const later: Array<() => Promise<void>> = [];
    const res = await submitInquiry(client, PRIVATE, { onCreated: (id) => later.push(() => notifyInquiryReceived({ getMailer: m.getMailer }, { nickname: "별빛", inquiryId: id })) });
    expect(res).toEqual({ status: 200, body: { ok: true } });
    // 응답이 나갈 때 메일은 아직 보내지 않았다
    expect(m.sent).toHaveLength(0);
    expect(later).toHaveLength(1);
    await later[0]!();
    expect(m.sent).toHaveLength(1);
    const mail = m.sent[0]!;
    expect(mail.to).toBe(SITE_INFO.supportEmail);
    expect(mail.subject).toBe("[팬꾹 운영] 1:1 문의 접수 — 별빛");
    for (const part of [mail.text, mail.html ?? ""]) {
      expect(part).toContain("1:1 문의가 접수되었습니다.");
      expect(part).toContain("닉네임: 별빛");
      expect(part).toContain(`${ORIGIN}/admin/inquiries`);
      expect(part).not.toContain("주소 문의");
      expect(part).not.toContain("010-1234-5678");
      expect(part.toLowerCase()).not.toContain("fc-7k3m9");
    }
    // 같은 문의로 두 번 가지 않게 문의 번호로 이름을 붙인다
    expect(mail.idempotencyKey).toBe(`inquiry-received-${ID}`);
  });

  it("INV-K20 (S20b, 실패경로): 등록이 거부되면(로그인 안 함·제한된 계정·입력 오류) 메일 자리를 부르지 않는다", async () => {
    for (const code of ["42501", "P0051", "22023"]) {
      const created: string[] = [];
      const res = await submitInquiry(fakeClient({ code }).client, PRIVATE, { onCreated: (id) => created.push(id ?? "") });
      expect(res.status, code).not.toBe(200);
      expect(created, code).toEqual([]);
    }
    const created: string[] = [];
    expect((await submitInquiry(fakeClient(null).client, { ...PRIVATE, title: "" }, { onCreated: (id) => created.push(id ?? "") })).status).toBe(400);
    expect(created).toEqual([]);
  });

  it("INV-K20 (S20b, 실패경로): 메일을 못 보내도(발송 실패·설정 없음) 알림 함수는 실패를 삼킨다 — 문의 등록 응답은 이미 200", async () => {
    for (const mode of ["fail", "config"] as const) {
      const m = mailer(mode);
      await expect(notifyInquiryReceived({ getMailer: m.getMailer }, { nickname: "별빛", inquiryId: ID }), mode).resolves.toBeUndefined();
      expect(m.sent).toEqual([]);
    }
  });

  it("INV-K20: DB 가 돌려준 문의 번호가 uuid 꼴이 아니면 번호 없이(null) 알린다 — 중복 막기 이름에 아무 글자나 들어가지 않게", async () => {
    const client = { rpc: async () => ({ data: "abc\r\nX-Bad: 1", error: null }) } as never;
    const created: Array<string | null> = [];
    expect((await submitInquiry(client, PRIVATE, { onCreated: (id) => created.push(id) })).status).toBe(200);
    expect(created).toEqual([null]);
  });

  it("INV-K20: 닉네임이 없는 계정은 「닉네임 없음」, 줄바꿈은 한 줄로", async () => {
    const m = mailer();
    await notifyInquiryReceived({ getMailer: m.getMailer }, { nickname: "", inquiryId: null });
    await notifyInquiryReceived({ getMailer: m.getMailer }, { nickname: "별\n빛", inquiryId: null });
    expect(m.sent.map((x) => x.subject)).toEqual(["[팬꾹 운영] 1:1 문의 접수 — 닉네임 없음", "[팬꾹 운영] 1:1 문의 접수 — 별 빛"]);
    expect(m.sent[0]!.idempotencyKey).toBeUndefined();
  });
});
