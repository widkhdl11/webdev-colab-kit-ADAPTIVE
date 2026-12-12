import { describe, expect, it } from "vitest";
import { ownedBytes } from "./reencode-photo";

// sharp 의 WebAssembly 판(@img/sharp-wasm32 — 그 컴퓨터용 네이티브 판이 설치되지 않았을 때 쓰인다)은 결과를 SharedArrayBuffer 위의 Buffer 로 준다.
// Node 의 fetch 는 그런 본문을 바이트로 보지 않고 글자로 바꿔 보내서, 저장소에 깨진 파일이 남았다(2026-12-12 로컬, 44바이트 → 54바이트, EF BF BD).
// 다시 그린 결과는 늘 보통 ArrayBuffer 위의 바이트로 내보낸다.

/** fetch 가 실제로 보내는 바이트 — 저장소 올리기(storage-js)는 받은 본문을 그대로 fetch 에 넘긴다 */
async function sentBytes(body: Buffer): Promise<Uint8Array> {
  // 타입은 SharedArrayBuffer 위의 Buffer 를 본문으로 받지 않는다 — 실제로 무엇이 나가는지 보려고 일부러 넘긴다
  return new Uint8Array(await new Request("http://local.test/", { method: "POST", body: body as unknown as BodyInit }).arrayBuffer());
}

function sharedBuffer(bytes: number[]): Buffer {
  const sab = new SharedArrayBuffer(bytes.length);
  new Uint8Array(sab).set(bytes);
  return Buffer.from(sab);
}

// webp 머리(RIFF … WEBP)와 글자로 읽으면 깨지는 바이트(0x9d·0xa4·0xfe)
const WEBP_LIKE = [0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x9d, 0x01, 0x2a, 0xa4, 0xfe];

describe("다시 그린 사진 바이트는 저장소로 그대로 간다", () => {
  it("SharedArrayBuffer 위의 결과도 보통 바이트로 바꿔 내보낸다 — fetch 가 보내는 바이트가 원본과 같다", async () => {
    const shared = sharedBuffer(WEBP_LIKE);
    const out = ownedBytes(shared);
    expect(out.buffer).toBeInstanceOf(ArrayBuffer);
    expect([...(await sentBytes(out))]).toEqual(WEBP_LIKE);
  });

  it("(실패경로 확인) 바꾸지 않은 SharedArrayBuffer 위의 Buffer 는 fetch 가 글자로 바꿔 깨뜨린다 — 이 시험이 지키는 사고", async () => {
    const sent = await sentBytes(sharedBuffer(WEBP_LIKE));
    expect(sent.length).not.toBe(WEBP_LIKE.length);
    expect(Buffer.from(sent).includes(Buffer.from([0xef, 0xbf, 0xbd]))).toBe(true);
  });

  it("보통 Buffer 는 복사하지 않고 그대로 돌려준다", () => {
    const plain = Buffer.from(WEBP_LIKE);
    expect(ownedBytes(plain)).toBe(plain);
  });
});
