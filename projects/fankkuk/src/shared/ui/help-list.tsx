import s from "./help-list.module.css";

// 버튼 아래 보조 안내 목록(점 목록) — 사진 올리기 칸의 크기·용량·형식처럼 비교해 읽는 조건을 줄마다 하나씩(화면 문구 규칙: 조건·한도는 항목으로).
// id 는 파일 칸 등의 aria-describedby 가 가리킨다.

export function HelpList({ id, lines, className }: { id: string; lines: readonly string[]; className?: string }) {
  return (
    <ul className={className ? `${s.list} ${className}` : s.list} id={id}>
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}
