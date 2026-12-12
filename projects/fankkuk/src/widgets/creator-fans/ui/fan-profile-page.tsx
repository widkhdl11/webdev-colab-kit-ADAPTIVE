import { fanImageUrl } from "@/entities/fan/model/fan-profile";
import type { CreatorFanProfile } from "@/entities/fan/model/creator-fan-profile";
import { FaceAvatar } from "@/shared/ui/face-avatar";
import s from "./creator-fans.module.css";

// 크리에이터가 보는 팬 공개 프로필(스펙 creator-fan-profile INV-CP2 · CP5, 승인 시안 creator-fan-page-20261212 「팬 프로필」).
// 크리에이터 상세 페이지와 같은 모양 — 배경 면 + 걸친 흰 카드(사진 · 닉네임 · 가입일 · 소개). 선물 기록·숫자·버튼은 없다.
// 그리는 값은 여섯 칸뿐이다. 사진 주소는 경로 꼴 검사(fanImageUrl)를 지난 것만 만들고, 없으면 사이트 기본 그림(첫 글자 동그라미 없음).

/** 가입일 표기 — 「가입 2025.03.14」(시안 확인 포인트 1) */
export function joinedLabel(joinedOn: string): string {
  return `가입 ${joinedOn.replaceAll("-", ".")}`;
}

export function FanProfilePage({ fan, storageBase }: { fan: CreatorFanProfile; storageBase: string }) {
  const photoUrl = fanImageUrl(storageBase, fan.photoPath);
  const bgUrl = fanImageUrl(storageBase, fan.bgPath);
  return (
    <main id="main" className={s.app}>
      {/* 꾸밈이라 읽지 않는다 — 사진이 없으면 기본 커버 */}
      <div className={s.cover} aria-hidden="true">
        {bgUrl ? <img src={bgUrl} alt="" width={1280} height={457} /> : null}
      </div>
      <div className={s.col}>
        <section className={s.head} aria-labelledby="fan-name">
          <div className={s.id}>
            {photoUrl ? (
              <img className={`face ${s.photo}`} src={photoUrl} alt="" width={240} height={240} />
            ) : (
              <FaceAvatar className={`face ${s.photo}`} />
            )}
            <div className={s.idText}>
              <h1 className={s.name} id="fan-name">
                {fan.nickname}
              </h1>
              <p className={s.metaLine}>{joinedLabel(fan.joinedOn)}</p>
              {fan.intro ? <p className={s.intro}>{fan.intro}</p> : null}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
