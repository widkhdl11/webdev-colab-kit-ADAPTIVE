import s from "./banner-picture.module.css";

// 배너 그림 한 장 (docs/specs/banners.md INV-Y6·Y7). 배너를 그리는 자리는 모두 이 부품을 쓴다 —
// 큰 배너 넘김 칸(메인·팬 홈·크리에이터 홈·크리에이터 찾기)·옆 세로 배너·운영자 화면 미리보기.
// - INV-Y7: 「크리에이터 광고」로 표시한 배너는 그림 왼쪽 위에 「광고」 꼬리표. 표시 값만 따른다(늘 그리거나 늘 빼지 않는다).
// - INV-Y6: 운영자가 적는 글은 없다 — 대체 글(alt)은 부르는 쪽이 순번으로 정해 넘긴다.
// 링크·넘김은 부르는 쪽이 감싼다. 그림 칸의 크기·모서리는 imgClassName 으로 부르는 쪽이 정한다.

type Props = {
  src: string;
  width: number;
  height: number;
  alt: string;
  isAd: boolean;
  imgClassName?: string;
  /** 좁은 그림 — 꼬리표를 모서리에 더 붙인다 */
  small?: boolean;
  loading?: "eager" | "lazy";
  draggable?: boolean;
};

export function BannerPicture({ src, width, height, alt, isAd, imgClassName, small = false, loading, draggable }: Props) {
  return (
    <span className={`${s.wrap} ${small ? s.sm : ""}`} data-banner-card="">
      <img className={imgClassName} src={src} width={width} height={height} alt={alt} loading={loading} draggable={draggable} />
      {isAd ? (
        <span className={s.tag} data-banner-tag="">
          광고
        </span>
      ) : null}
    </span>
  );
}
