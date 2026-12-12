import { describe, expect, it } from "vitest";
import { fanImagePath, fanImageUrl, isFanImageToken, toFanProfile } from "./fan-profile";

// 팬 프로필 읽기 결과 (docs/specs/my-account.md INV-A13·A14). 화면에 닿는 값은 네 칸뿐이고, 사진 주소는 정해진 경로 꼴만 만든다.

const ID = "00000000-0000-4000-a000-000000000001";

describe("INV-A13: 프로필은 네 칸만 화면에 닿는다", () => {
  it("INV-A13: 닉네임·사진·배경·소개 넷만 꺼낸다 — 다른 칸이 섞여 와도 버린다", () => {
    const p = toFanProfile({ nickname: "별빛", photo_path: `${ID}/p-1.webp`, bg_path: `${ID}/bg-2.webp`, intro: "안녕", login_id: "byeolbit_fan", phone: "01012345678" });
    expect(p).toEqual({ nickname: "별빛", photoPath: `${ID}/p-1.webp`, bgPath: `${ID}/bg-2.webp`, intro: "안녕" });
    expect(Object.keys(p!).sort()).toEqual(["bgPath", "intro", "nickname", "photoPath"]);
  });

  it("INV-A13 (실패경로): 꼴이 틀린 행은 null, 꼴이 틀린 경로는 빈 사진", () => {
    expect(toFanProfile(undefined)).toBeNull();
    expect(toFanProfile({ nickname: 3 })).toBeNull();
    expect(toFanProfile({ nickname: "별빛", photo_path: "../etc/passwd", bg_path: `${ID}/p-1.webp`, intro: "" })).toEqual({
      nickname: "별빛",
      photoPath: null,
      bgPath: null,
      intro: "",
    });
  });
});

describe("INV-A14: 공개 저장소 주소", () => {
  it("INV-A14: 정해진 경로 꼴만 fan-photos 공개 주소로 만든다", () => {
    expect(fanImageUrl("http://x", `${ID}/p-12.webp`)).toBe(`http://x/storage/v1/object/public/fan-photos/${ID}/p-12.webp`);
    expect(fanImageUrl("http://x", `${ID}/bg-1.webp`)).toBe(`http://x/storage/v1/object/public/fan-photos/${ID}/bg-1.webp`);
  });

  it("INV-A14 · S14c: 무작위 글자(16진수 32자)가 붙은 새 꼴도 주소로 만든다 — 옮기기 전 옛 꼴과 함께", () => {
    const tok = "0123456789abcdef0123456789abcdef";
    expect(fanImageUrl("http://x", `${ID}/p-3-${tok}.webp`)).toBe(`http://x/storage/v1/object/public/fan-photos/${ID}/p-3-${tok}.webp`);
    expect(fanImageUrl("http://x", `${ID}/bg-1-${tok}.webp`)).not.toBeNull();
    for (const bad of [`${ID}/p-3-${tok.slice(1)}.webp`, `${ID}/p-3-${tok.toUpperCase()}.webp`, `${ID}/p-3-${tok}x.webp`, `${ID}/p--${tok}.webp`]) {
      expect(fanImageUrl("http://x", bad)).toBeNull();
    }
  });

  it("INV-A14 · S14c: 저장 경로는 판 뒤에 무작위 글자가 붙고, 만든 경로는 주소 꼴을 통과한다", () => {
    const tok = "0123456789abcdef0123456789abcdef";
    expect(fanImagePath(ID, "photo", 3, tok)).toBe(`${ID}/p-3-${tok}.webp`);
    expect(fanImagePath(ID, "background", 1, tok)).toBe(`${ID}/bg-1-${tok}.webp`);
    expect(fanImageUrl("http://x", fanImagePath(ID, "background", 1, tok))).not.toBeNull();
    expect(isFanImageToken(tok)).toBe(true);
    for (const bad of ["", tok.slice(1), tok.toUpperCase(), `${tok}0`, `../${tok.slice(3)}`]) expect(isFanImageToken(bad)).toBe(false);
  });

  it("INV-A14 (실패경로): 다른 꼴·빈 값은 주소를 만들지 않는다", () => {
    for (const bad of [null, "", `${ID}/1.webp`, `${ID}/p-0.webp`, `${ID}/p-1.png`, "x/../p-1.webp", `${ID}/p-1.webp?x=1`]) {
      expect(fanImageUrl("http://x", bad)).toBeNull();
    }
  });
});
