import s from "./keep-tail.module.css";

/**
 * 글 끝의 구절(keep)을 한 줄에 묶는다 — 좁은 화면에서 「해 주세요」 같은 꼬리만 다음 줄로 떨어지지 않게,
 * 줄을 바꿔야 하면 그 구절 앞에서 바꾼다. text 가 keep 으로 끝나지 않으면 그대로 그린다(읽는 글자는 같다).
 */
export function KeepTail({ text, keep }: { text: string; keep?: string }) {
  if (!keep || !text.endsWith(keep) || text.length === keep.length) return <>{text}</>;
  return (
    <>
      {text.slice(0, text.length - keep.length)}
      <span className={s.keep} data-keep="">
        {keep}
      </span>
    </>
  );
}
