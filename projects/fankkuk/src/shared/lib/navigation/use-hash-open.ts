import { useEffect, useState } from "react";
import { currentHashId } from "./hash-id";

// 접힌 줄을 주소의 #칸으로 펼친 채 연다 — 옛 안내 링크·북마크(#days · #fandom · #verify 등)가 접힌 줄 앞에서 멈추지 않게.
// 주소 끝 #이름은 서버가 받지 못해 화면이 그려진 뒤에 읽는다. ids 중 하나면 펼친다. 처음 값은 접힘(서버 그림과 같게).
// 같은 화면 안에서 #칸 링크를 눌러 주소가 바뀌어도(hashchange) 펼친다 — 예: 공지 이미지 안내의 「본인 채널 인증」 링크(2026-12-06 ux 리뷰).
export function useHashOpen(ids: readonly string[]): [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(false);
  const key = ids.join(" ");
  useEffect(() => {
    const check = () => {
      const id = currentHashId();
      if (id !== "" && key.split(" ").includes(id)) setOpen(true);
    };
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, [key]);
  return [open, setOpen];
}
