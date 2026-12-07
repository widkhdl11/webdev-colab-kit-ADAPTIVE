"use client";

import { currentHashId } from "@/shared/lib/navigation/hash-id";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { CreatorColors } from "@/entities/creator/model/creator-color";
import { creatorBackgroundUrl, creatorPhotoUrl } from "@/entities/creator/model/link-images";
import { CreatorCardPreview } from "@/entities/creator/ui/creator-card-preview";
import { CREATOR_PROFILE_TABS, creatorProfileTabHref, movedProfileTabSectionHref, type CreatorProfileTab } from "@/entities/session/model/home-path";
import { NICKNAME_MAX } from "@/entities/session/model/nickname-rule";
import { photoSpecLine, SQUARE_SIZE_LABEL } from "@/shared/lib/image/photo-help";
import { sendCreatorPhoto } from "@/features/creator-photo/api/send-creator-photo";
import { ImageField, type ImageSendResult } from "@/features/creator-photo/ui/image-field";
import { sendCreatorProfile } from "@/features/creator-settings-save/api/send-creator-settings";
import { clipChars, INTRO_MAX, oneLine } from "@/features/creator-settings-save/model/creator-settings-input";
import { useSaveBaseline } from "@/shared/lib/form-draft/use-save-baseline";
import { useSaveLine } from "@/shared/lib/form-draft/use-save-line";
import { charCount } from "@/shared/lib/validation/char-count";
import { FaceAvatar } from "@/shared/ui/face-avatar";
import { SaveBar } from "@/shared/ui/save-bar";
import panel from "@/shared/ui/settings-panel.module.css";
import s from "./creator-profile-edit.module.css";

// 크리에이터 프로필 수정 (design-rules 27절 「4파트 나머지」, 시안 docs/design/mockups/site/pilot-2026-10-22/creator-profile.html, 틀 1200).
// 2026-11-13 재분류(UX 명세 creator-profile 「바뀌는 것」, DECISIONS 같은 날) — 탭은 주소에 싣는다(?tab=profile|look|channel, 없으면 프로필). 2026-12-03 꾸미기 탭을 더해 셋.
// 같은 날 사용자 지시로 「계정」 탭을 없앴다 — 프로필 사진은 프로필 탭으로, 보안·회원 탈퇴는 계정 설정(/creator/settings)으로.
// 2026-12-06 v3(UX 명세 「2026-12-05 바뀌는 것 — v3」, 시안 profile-edit-20261205-v3, 카드 fankkuk-20261205-11-d1):
// - 탭마다 바탕 한 장(settings-panel .pane) — 묶음은 h2 제목과 묶음 사이 줄로 나눈다. 묶음 부제 문장·미리보기 아래 안내 문장은 뺐다.
// - 프로필: 묶음 「기본 프로필」(프로필 사진 — 고르는 즉시 저장 · 닉네임 · 한 줄 소개, 늘 펼침) 뒤에 앱 레이어가 넘긴 구역(생일과 기념일 — 접힌 줄)
// - 꾸미기: 앱 레이어가 넘긴 구역만(배경 사진 · 팬덤 이름 · 팬마크 · 테마 색 · 태그 · 찾기 노출 — 저장 줄 하나) · 오른쪽 카드 미리보기(lookPreview)
// - 채널: 앱 레이어가 넘긴 구역만(팬꾹 링크 → 본인 채널 인증 → 공지 이미지 다운로드). 미리보기 열은 비운다 — 바깥 채널 확인 흐름이라 팬꾹 카드와 상관없다
// 2026-12-06 v4(UX 명세 「2026-12-06 바뀌는 것 — v4」, design-rules 58절, 시안 profile-edit-v4-20261206, 카드 fankkuk-20261206-12-d1) — 배치만 바꾼다(저장 방식 그대로):
// - 바탕 한 장 대신 카드를 간격 20 으로 쌓는다(카드 하나 = 함께 정하는 것). 프로필 탭 「기본 정보」 = 사진 열(왼쪽 150) · 닉네임(폭 320 상한)·한 줄 소개(오른쪽),
//   글자 수는 라벨 줄 오른쪽, 닉네임 도움말은 입력하는 동안에만. 사진 안내는 한 줄. 그 아래 앱 레이어가 넘긴 「생일과 기념일」 카드.
// - 머리말은 세 탭 같은 제목·같은 설명. 미리보기는 세 탭 같은 자리(오른쪽 320, 따라 내려옴)·같은 카드(팬에게 보이는 크리에이터 카드) —
//   프로필 탭은 입력 중인 닉네임·소개, 채널 탭은 저장된 값, 꾸미기 탭은 앱 레이어가 넘긴 카드(입력 중 팬덤 값)다. 휴대폰은 카드들 아래.
// 2026-12-07 배치 재작업(UX 명세 「2026-12-07 바뀌는 것 — 프로필 탭」, 카드 fankkuk-20261207-3-d1, design-rules 58절): 「기본 정보」는 사진 줄
//   (사진 왼쪽 · 「사진 변경」과 안내 한 줄 오른쪽) → 닉네임 → 한 줄 소개로 위아래 한 줄기(PC·휴대폰 같음). 닉네임 도움말은 늘 보인다.
//   「생일과 기념일」은 접힌 줄 대신 가로 칸(days-section).
// 다른 위젯의 구역은 이 위젯이 import 하지 않고 ReactNode 로 받는다(FSD — 같은 레이어 슬라이스끼리 import 하지 않는다).
// 배치: 세 탭이 같은 두 열(채널 탭은 오른쪽 열이 없다) — 왼쪽 기둥(--col-form) · 오른쪽 미리보기 열(나머지, 따라옴).
// 저장 줄(design-prompt 9-5의 4)·2-21의 4)): 닉네임·한 줄 소개를 바꿨을 때만 보이고 [되돌리기][저장] 둘뿐. 저장하면 줄이 닫히고 「저장되었습니다.」가
// 다음 변경 전까지 남는다. 실패하면 줄과 서버 문구가 그대로 남는다. 사진은 고르는 즉시 저장이라 저장 줄을 띄우지 않는다.
// 저장 경로는 그대로다 — 새 저장 규칙은 없다:
// - 사진은 고르는 즉시 서버로 보낸다(creator-link INV-E9 — 서버가 열어 보고 사진 정보를 지운 뒤 다시 굽는다).
// - 「저장」은 닉네임(= 크리에이터 이름, creator-display-name INV-CN2)·한 줄 소개만 /api/creator/profile 에 보낸다.
//   서버는 보낸 칸만 바꾼다(my-account INV-A9) — 꾸미기 탭의 저장과 서로의 칸을 덮어쓰지 않는다.

export type CreatorProfileEditProps = {
  /** 지금 탭(주소 ?tab=) — 없으면 프로필 */
  tab?: CreatorProfileTab;
  /** 프로필 탭 아래에 놓을 구역(생일과 기념일 — 2026-11-14 계정 설정에서 옮김) — 앱 레이어가 다른 위젯 구역을 넘긴다 */
  profileSections?: ReactNode;
  /** 꾸미기 탭 구역(배경 사진 · 팬덤 · 태그 · 찾기 노출과 저장 줄) — 앱 레이어가 다른 위젯 구역을 넘긴다 */
  lookSections?: ReactNode;
  /** 꾸미기 탭 오른쪽 열의 미리보기 하나(팬덤 카드 미리보기 — 입력 중 팬덤 값을 본다) */
  lookPreview?: ReactNode;
  /** 프로필·채널 탭 카드 미리보기의 공개 카드 값(찾기 화면 카드와 같다) */
  card: { faceTone: string; tags: readonly string[]; verified: boolean };
  /** 채널 탭 구역(팬꾹 링크 · 본인 채널 인증 · 공지 이미지 다운로드) — 앱 레이어가 다른 위젯 구역을 넘긴다 */
  channelSections?: ReactNode;
  name: string;
  intro: string;
  fanName: string;
  colors: CreatorColors;
  photoPath: string | null;
  /** 배경 사진 — 프로필·채널 탭 카드 미리보기에만 쓴다(바꾸는 칸은 꾸미기 탭) */
  bgPath: string | null;
  symbolUrl: string | null;
  /** 공개 저장소 주소 — 사진 미리보기 주소를 만든다 */
  photoBase: string;
};

// 화면 이름 「내 팬꾹 설정」, 탭 프로필 · 꾸미기 · 채널 인증(2026-12-06 사용자 — 같은 날 한 번 「채널 설정」 · 프로필/채널/인증으로 바꿨다가 다시 정함.
// 「채널」은 바깥 방송 채널만 뜻한다, 용어집). 주소(?tab=look|channel)는 옛 링크가 끊기지 않게 그대로
const TAB_LABEL: Readonly<Record<CreatorProfileTab, string>> = { profile: "프로필", look: "꾸미기", channel: "채널 인증" };

/** 탭 줄 — 화면 주소를 바꾸는 링크라 「보낸 내역」 탭(site-header SentTabs)과 같은 줄 탭(base.css .tabs--line)·aria-current */
function ProfileTabs({ current }: { current: CreatorProfileTab }) {
  return (
    <nav className="tabs tabs--line" aria-label="내 팬꾹 설정">
      {CREATOR_PROFILE_TABS.map((t) => (
        <Link key={t} href={creatorProfileTabHref(t)} aria-current={t === current ? "page" : undefined}>
          {TAB_LABEL[t]}
        </Link>
      ))}
    </nav>
  );
}

export function CreatorProfileEditPage({ tab = "profile", profileSections, lookSections, lookPreview, channelSections, ...p }: CreatorProfileEditProps) {
  const router = useRouter();
  // 주소 끝 #칸(#fandom · #link · #days · #verify — 안내 링크, 옮겨진 옛 주소)이면 그려진 뒤 그 칸으로 내려간다.
  // 브라우저가 먼저 내려가도 이어서 그려지는 구역 때문에 맨 위로 돌아오는 일이 있었다(2026-11-14 화면 확인)
  useEffect(() => {
    const id = currentHashId();
    if (!id) return;
    // 꾸미기 탭으로 옮긴 칸(#fandom)을 옛 채널 탭 주소로 열면 꾸미기 탭으로, 없앤 칸(#preview-image)은 꾸미기 탭 맨 위로 바꿔 연다(뒤로 가기에 빈 자리를 남기지 않게 replace)
    const moved = movedProfileTabSectionHref(tab, id);
    if (moved) {
      router.replace(moved);
      return;
    }
    const frame = requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start" }));
    return () => cancelAnimationFrame(frame);
  }, [tab, router]);
  const [name, setName] = useState(p.name);
  const [intro, setIntro] = useState(p.intro);
  const [saved, setSaved] = useState({ name: p.name, intro: p.intro });
  const [photoPath, setPhotoPath] = useState(p.photoPath);
  const snapshot = JSON.stringify([name, intro]);
  const line = useSaveLine(snapshot);
  const { dirty, markSaved } = useSaveBaseline(snapshot);

  const toLogin = () => router.push(`/login?next=${encodeURIComponent(creatorProfileTabHref(tab))}`);
  const photoUrl = creatorPhotoUrl(p.photoBase, photoPath);
  const bgUrl = creatorBackgroundUrl(p.photoBase, p.bgPath);
  const photoOut = (r: Awaited<ReturnType<typeof sendCreatorPhoto>>): ImageSendResult => (r.kind === "ok" ? { kind: "ok", path: r.photoPath } : r);

  // 서버가 저장한 뒤에만 「저장되었습니다.」. 입력 검사는 서버가 다시 한다 — 화면은 서버가 준 문구를 그대로 보인다.
  // 닉네임·한 줄 소개만 보낸다(찾기 노출·태그·팬덤은 꾸미기 탭 칸이라 싣지 않는다, INV-A9).
  const saveProfile = async () => {
    if (line.saving || !dirty) return;
    line.begin();
    const r = await sendCreatorProfile({ nickname: name, intro });
    if (r.kind === "login") {
      line.stop();
      return toLogin();
    }
    if (r.kind === "failed") return line.fail(r.message);
    markSaved(snapshot);
    setSaved({ name, intro });
    line.succeed(snapshot);
    router.refresh(); // 사이드바 이름 메뉴도 새 닉네임으로
  };

  const revert = () => {
    setName(saved.name);
    setIntro(saved.intro);
    line.clearError();
  };

  // 오른쪽 미리보기 — 「미리보기」 제목 아래 팬에게 보이는 카드 하나, 스크롤하면 따라온다(세 탭 같은 자리·같은 폭 320, 58절)
  const cardPreview = (
    <aside className={s.pv} aria-labelledby="pe-pv">
      <h2 className={s.pvT} id="pe-pv">
        미리보기
      </h2>
      <CreatorCardPreview
        name={name.trim() || p.name}
        intro={intro.trim()}
        look={{ photoUrl, backgroundUrl: bgUrl, symbolUrl: p.symbolUrl, fanName: p.fanName.trim() || null }}
        theme={p.colors.personal}
        faceTone={p.card.faceTone}
        verified={p.card.verified}
        tags={p.card.tags}
      />
    </aside>
  );

  return (
    <div className={`stack ${s.col}`}>
      <header className="page-head">
        <h1 className="ph-title">내 팬꾹 설정</h1>
        <p className="ph-desc">팬에게 공개되는 프로필입니다. 변경할 내용을 미리보기에서 확인해 주세요.</p>
      </header>

      <ProfileTabs current={tab} />

      <div className={s.grid} data-pe-tab={tab}>
        {/* 카드를 간격 20 으로 쌓는다 — 카드 하나 = 함께 정하는 것(2026-12-06 v4) */}
        <div className={panel.cards} data-cards="">
          {tab === "profile" ? (
            <>
              <section className={panel.card} aria-labelledby="pe-basic">
                <h2 className={panel.cardTitle} id="pe-basic">
                  기본 정보
                </h2>
                <div className={s.basic}>
                  {/* 프로필 사진 — 고르는 즉시 저장(creator-link INV-E9), 그래서 「저장」 form 밖. 사진 줄: 사진 왼쪽 · 「사진 변경」과 안내 한 줄 오른쪽(58절, 2026-12-07) */}
                  <div>
                    <span className="sr-only" id="pe-ph">
                      프로필 사진
                    </span>
                    <ImageField
                      id="pe-photo"
                      labelledBy="pe-ph"
                      layout="photo"
                      helpStyle="line"
                      view={<span className={s.face}>{photoUrl ? <img src={photoUrl} alt="" width={512} height={512} /> : <FaceAvatar className="" />}</span>}
                      hasImage={photoPath !== null}
                      pickLabel="사진 변경"
                      help={[photoSpecLine(SQUARE_SIZE_LABEL)]}
                      crop={{ title: "프로필 사진 자르기", aspect: 1, shape: "round" }}
                      upload={async (f) => photoOut(await sendCreatorPhoto(f))}
                      onSaved={setPhotoPath}
                      onLogin={toLogin}
                      savedText="프로필 사진이 변경되었습니다."
                    />
                  </div>
                  <form
                    className={s.fields}
                    aria-labelledby="pe-basic"
                    noValidate
                    onSubmit={(e) => {
                      e.preventDefault();
                      void saveProfile();
                    }}
                  >
                    <div className={`${s.field} ${s.capped}`}>
                      <div className={s.lab}>
                        <label htmlFor="pe-name">닉네임</label>
                        <span className={panel.count} aria-hidden="true">
                          {charCount(name)}/{NICKNAME_MAX}
                        </span>
                      </div>
                      <input
                        className="field"
                        id="pe-name"
                        type="text"
                        value={name}
                        autoComplete="off"
                        // 글자 수는 저장 검사와 같은 셈(코드 포인트)으로 막는다 — maxLength 는 이모지를 두 글자로 센다
                        // 크리에이터 이름은 닉네임이다(creator-display-name INV-CN2) — 저장하면 닉네임이 바뀌고 이름이 따라 바뀐다
                        onChange={(e) => setName(clipChars(e.currentTarget.value, NICKNAME_MAX))}
                        aria-describedby="pe-name-h"
                      />
                      {/* 도움말 한 줄은 늘 보인다(2026-12-07 — 입력하는 동안에만 보이던 때는 칸에서 커서가 빠지는 순간 줄이 사라져
                          바로 아래 「저장」이 29px 올라가 누른 것이 빗나갔다). 칸의 설명으로 읽힌다 */}
                      <p className={panel.hint} id="pe-name-h">
                        {`팬에게 표시되는 이름 · 최대 ${NICKNAME_MAX}자`}
                      </p>
                    </div>
                    <div className={s.field}>
                      <div className={s.lab}>
                        <label htmlFor="pe-bio">한 줄 소개</label>
                        <span className={panel.count} id="pe-bio-c" aria-live="polite">
                          {charCount(intro.trim())}/{INTRO_MAX}
                        </span>
                      </div>
                      <textarea
                        className={`field ${s.bio}`}
                        id="pe-bio"
                        rows={2}
                        value={intro}
                        aria-describedby="pe-bio-c"
                        // 한 줄 — 붙여 넣은 줄바꿈은 띄어쓰기로 바꾼다(creator-link INV-E6)
                        onChange={(e) => setIntro(clipChars(oneLine(e.currentTarget.value), INTRO_MAX))}
                      />
                    </div>
                    <SaveBar id="pe" show={dirty} saving={line.saving} error={line.error} saved={line.saved} onRevert={revert} />
                  </form>
                </div>
              </section>
              {profileSections}
            </>
          ) : null}

          {tab === "look" ? lookSections : null}

          {tab === "channel" ? channelSections : null}
        </div>

        {/* 오른쪽 열 — 세 탭 모두 같은 카드 미리보기 하나. 꾸미기 탭은 입력 중 팬덤 값을 보는 카드를 앱 레이어가 넘긴다 */}
        {tab === "look" ? lookPreview : cardPreview}
      </div>
    </div>
  );
}
