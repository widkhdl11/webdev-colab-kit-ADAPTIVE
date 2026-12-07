"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { HexColorPicker } from "react-colorful";
import { creatorColorOrNull, fitLight, THEME_COLORS, toThemeColor, toThemeColorLoose, type CreatorColors, type ThemeColor } from "@/entities/creator/model/creator-color";
import { resolveTagSelection, TAG_TOTAL_MAX, type TagOption } from "@/entities/creator/model/creator-tags";
import { creatorBackgroundMobileUrl, creatorBackgroundUrl, creatorSymbolUrl } from "@/entities/creator/model/link-images";
import { CreatorCardPreview } from "@/entities/creator/ui/creator-card-preview";
import { FandomBadge } from "@/entities/creator/ui/fandom-badge";
import { CreatorTag } from "@/entities/creator/ui/creator-tag";
import { deleteCreatorImage, sendCreatorImage } from "@/features/creator-photo/api/send-creator-image";
import { ImageField, type ImageCrop } from "@/features/creator-photo/ui/image-field";
import type { NamedCropFrame } from "@/shared/ui/photo-crop-dialog";
import { sendCreatorProfile, type SendSettingsOutcome } from "@/features/creator-settings-save/api/send-creator-settings";
import { clipChars, FAN_NAME_MAX, oneLine } from "@/features/creator-settings-save/model/creator-settings-input";
import { sendCreatorTags } from "@/features/creator-tags-edit/api/send-creator-tags";
import { TagPicker } from "@/features/creator-tags-edit/ui/tag-picker";
import { creatorProfileTabHref } from "@/entities/session/model/home-path";
import { BACKGROUND_SIZE_LABEL, IMAGE_RIGHTS_LINES } from "@/features/creator-photo/model/image-help";
import { photoFormatLine, photoSpecLine, SQUARE_SIZE_LABEL } from "@/shared/lib/image/photo-help";
import { useSaveLine } from "@/shared/lib/form-draft/use-save-line";
import { charCount } from "@/shared/lib/validation/char-count";
import { FoldRow } from "@/shared/ui/fold-row";
import { SaveBar } from "@/shared/ui/save-bar";
import panel from "@/shared/ui/settings-panel.module.css";
import s from "./fandom-section.module.css";

// 프로필 수정 「꾸미기」 탭 — 2026-11-13 상세 설정에서 「채널」 탭으로 옮김, 2026-12-03 꾸미기 탭으로. 원래: 상세 설정 · 팬덤 (design-rules 12절 · 17절 · 27절, 시안 pilot-2026-10-22/settings.html).
// 2026-12-06 v3(UX 명세 creator-profile 「2026-12-05 바뀌는 것 — v3」, 시안 profile-edit-20261205-v3, 카드 fankkuk-20261205-11-d1) — 탭 하나가 한 판(LookForm):
// - 묶음 「카드 꾸미기」: 배경 사진(고르는 즉시 저장) · 팬덤 이름 — 늘 펼침. 팬마크 — 접힌 줄(펼치면 올리기 버튼 + 안내 목록, 즉시 저장).
//   테마 색 — 칩 · 이름 · 「변경」 → 견본 8색 · 「직접 고르기」 · 「선택 안 함」 칸(하나만 고르는 목록이라 견본을 고르면 닫힌다, Esc · 바깥 누르기로도 닫힌다 — design-prompt 9-5의 2)·12).
// - (v3) 묶음 「태그와 공개 설정」: 태그 — 고른 칩만, 「태그 편집」 → 전체 태그 · 직접 입력 · 개수(여럿 고르는 목록이라 「완료」로 닫는다). 찾기 노출 한 줄.
// - 링크 미리보기 이미지 구역은 없앴다(미리보기는 늘 프로필 사진 — creator-link INV-E10 S10b).
// - 저장 줄은 탭에 하나(9-5의 4)) — 바꾼 것이 있고 열린 칸(테마 색 · 태그)이 없을 때만 보인다. 저장하면 바뀐 칸만 지금 보내는 곳에 보낸다:
//   팬덤 이름 · 테마 색 · 찾기 노출 → /api/creator/profile 한 번(바뀐 칸만 — my-account INV-A9, 서버는 보낸 칸만 바꾼다, 크리에이터 ID 는 보내지 않는다),
//   태그 → /api/creator/tags(creator-tags INV-T3 — 화면에서 먼저 1~5개인지 본다). 저장 경로 · 서버 검사는 그대로다.
//   한쪽만 실패하면 성공한 쪽은 저장된 값이 되고, 실패한 쪽 이름과 서버 문구가 저장 줄에 남는다(다시 저장하면 남은 쪽만 보낸다).
// 2026-12-06 v4(UX 명세 「v4」, design-rules 58절, 시안 profile-edit-v4-20261206) — 카드 하나 = 함께 정하는 것, 저장 방식은 위 그대로:
// - 「배경」: 배경 사진(왼쪽) · 「사진 변경」 · 안내 한 줄 / 선 / 테마 색 라벨 + 지금 상태 한 줄 · 견본(선택 안 함 + 8색) · 「직접 고르기」 — 늘 보임(접지 않는다)
// - 「팬덤」(id=fandom — 옛 안내 링크): 팬마크 칸(왼쪽, 비었으면 점선 올리기 칸) / 팬덤 이름 · 팬 배지 모양 / 아래 안내 한 줄(크기·용량·권리)
// - 「태그와 공개」: 고른 태그 칩 · 「태그 편집」(없으면 문장 + 점선 「+ 태그 추가」) · n/5 는 제목 줄 오른쪽 / 선 / 찾기 노출 스위치
// 입력 중 값(팬덤 이름 · 테마 색 · 팬마크 · 배경 사진)은 FandomDraftProvider 에 두어 오른쪽 카드 미리보기(FandomPreview)가 같이 본다.
// - 테마 색(creator-link INV-E13): 서버·DB 는 #RRGGBB 꼴만 다시 본다. 「옅게 맞추기」는 보내기 전에 화면이 색을 바꾸는 기능이고 체크 상태는 저장하지 않는다. 팬컬러는 고르지 않는다.
// - 팬마크 = 팬덤 심볼(INV-E9·E12). 체크 칸 없이 고르고, 버튼 아래 안내 목록(크기·용량·형식) 끝에 권리 안내 줄을 늘 둔다(design-rules 55절).
// - 팬덤 뱃지는 테마 색으로 그린다: 면 = 테마 색, 테두리 = 테마 색 + #1F2937 22%, 글자 = #000000·#FFFFFF 중 대비가 큰 쪽(INV-E14).

/** 견본 이름(줄 값 · 화면 낭독기) — THEME_COLORS 순서 그대로 */
const THEME_NAMES: Readonly<Record<(typeof THEME_COLORS)[number], string>> = {
  "#FDE2E4": "분홍",
  "#FFE5CC": "살구",
  "#FFF1B8": "노랑",
  "#DFF5D8": "연두",
  "#D3F0EC": "민트",
  "#DCEBFF": "하늘",
  "#E6E0FF": "보라",
  "#F6DFF0": "연분홍",
};

// 로그인이 끊기면 이 구역이 놓인 프로필 수정 「꾸미기」 탭으로 돌아온다
const LOGIN = `/login?next=${encodeURIComponent(creatorProfileTabHref("look"))}`;

/** 배경 사진 자르기 — 한 사진에서 PC 구역(2.8:1, 상세 페이지 1024 이상)과 모바일 구역(2:1, 1024 미만·크리에이터 카드)을 따로 고른다(creator-link INV-E9, 2026-12-06 사용자 지시) */
// 두 틀 — 자르기 창 칩과 저장 뒤 배경 칸 두 장의 이름표가 같은 이름을 쓴다(공통 문구는 한 상수에서, CLAUDE.md 화면 문구 14)
const BACKGROUND_FRAMES = {
  pc: { key: "pc", label: "PC", aspect: 2.8 },
  mobile: { key: "mobile", label: "모바일", aspect: 2 },
} as const satisfies Record<string, NamedCropFrame>;
const BACKGROUND_CROP: ImageCrop = {
  title: "배경 사진 자르기",
  frames: [BACKGROUND_FRAMES.pc, BACKGROUND_FRAMES.mobile],
};

/** 입력 중 값 — 입력 판과 카드 미리보기가 같이 본다 */
type FandomDraft = {
  fanName: string;
  setFanName: (v: string) => void;
  theme: ThemeColor | null;
  setTheme: (v: ThemeColor | null) => void;
  symbolUrl: string | null;
  setSymbolUrl: (v: string | null) => void;
  backgroundUrl: string | null;
  setBackgroundUrl: (v: string | null) => void;
};

const FandomDraftContext = createContext<FandomDraft | null>(null);

function useFandomDraft(): FandomDraft {
  const d = useContext(FandomDraftContext);
  if (!d) throw new Error("FandomDraftProvider 밖에서 팬덤 구역을 그렸다");
  return d;
}

/** 저장된 값으로 입력 중 값을 연다. 입력 판(LookForm)과 카드 미리보기(FandomPreview)를 이 안에 둔다 — 어느 열에 놓이든 같은 값을 본다 */
export function FandomDraftProvider({
  fanName: savedName,
  colors,
  symbolUrl: savedSymbol,
  backgroundUrl: savedBackground,
  children,
}: {
  fanName: string;
  colors: CreatorColors;
  symbolUrl: string | null;
  backgroundUrl: string | null;
  children: ReactNode;
}) {
  const [fanName, setFanName] = useState(savedName);
  // 읽는 쪽이 이미 걸렀지만 꼴이 틀린 값이 넘어와도 고른 것 없음(기본 모양)으로 연다(INV-E13 그리기 직전 확인)
  const [theme, setTheme] = useState<ThemeColor | null>(creatorColorOrNull(colors.personal));
  const [symbolUrl, setSymbolUrl] = useState(savedSymbol);
  const [backgroundUrl, setBackgroundUrl] = useState(savedBackground);
  return (
    <FandomDraftContext.Provider value={{ fanName, setFanName, theme, setTheme, symbolUrl, setSymbolUrl, backgroundUrl, setBackgroundUrl }}>{children}</FandomDraftContext.Provider>
  );
}

export type LookFormProps = {
  /** 저장된 팬덤 이름 · 테마 색 — 「되돌리기」가 돌아갈 값 */
  fanName: string;
  colors: CreatorColors;
  /** 공개 저장소 주소 — 올린 뒤 새 경로로 사진 주소를 만든다 */
  photoBase: string;
  bgPath: string | null;
  visibleInSearch: boolean;
  tagIds: readonly string[];
  customTag: string;
  /** 고를 수 있는 태그 선택지(숨기지 않은 것, 선택지 순서 — creator-tags INV-T3) */
  tagOptions: readonly TagOption[];
};

export type FandomPreviewProps = {
  publicName: string;
  photoUrl: string | null;
  /** 카드 미리보기 값 — 찾기 화면 카드와 같다 */
  card: { creatorId: string; channelTitle: string; intro: string; tags: readonly string[]; approvalMinutes: number | null; faceTone: string; verified?: boolean };
};

const PRESETS: ReadonlySet<string> = new Set(THEME_COLORS);
/** 「직접 고르기」를 처음 열 때 고르개가 놓이는 색 — 지금 테마 색이 없을 때만(견본 「하늘」).
 *  그대로 저장하면 견본과 같은 색이라 다시 열 때 「하늘」 견본이 골라진 채로 열린다 — 같은 값이라 그대로 둔다 */
const PICK_START: ThemeColor = THEME_COLORS[5];

/**
 * 테마 색 고르기 칸 — 원형 견본 8개 + 「직접 고르기」 + 「선택 안 함」(시안 settings-profile-20261113 #c-pick·#c-pick-raw·#c-pick-fit).
 * 한 무리의 라디오라 화살표로 옮겨 다닌다. 견본·「선택 안 함」을 누르면 칸이 닫힌다(onPicked). 「직접 고르기」를 고르면 아래에 고르개·색 코드 칸·「옅게 맞추기」가 펼쳐지고 칸은 열린 채다.
 * 저장될 색(value) = 「옅게 맞추기」가 켜졌으면 fitLight(고른 색), 아니면 고른 색 그대로.
 * 「되돌리기」는 부르는 쪽이 key 를 바꿔 이 칸을 새로 연다 — 안쪽 상태(고른 색·체크)를 저장된 값에서 다시 시작한다.
 */
function ThemeField({ value, onChange }: { value: ThemeColor | null; onChange: (v: ThemeColor | null) => void }) {
  const [custom, setCustom] = useState(value !== null && !PRESETS.has(value));
  const [picked, setPicked] = useState<ThemeColor>(value ?? PICK_START);
  const [code, setCode] = useState<string>(value ?? PICK_START);
  const [fit, setFit] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  // react-colorful 의 두 막대는 영어 이름(Color·Hue)과 영어 값을 단다 — 화면 낭독기가 읽는 이름을 한국어로, 값은 지금 색 코드로 바꿔 단다
  useEffect(() => {
    const sliders = pickerRef.current?.querySelectorAll<HTMLElement>('[role="slider"]') ?? [];
    const names = ["채도와 밝기", "색상"];
    sliders.forEach((el, i) => {
      el.setAttribute("aria-label", names[i] ?? "색");
      el.setAttribute("aria-valuetext", picked);
    });
  }, [custom, picked]);

  const apply = (p: ThemeColor, f: boolean) => onChange(f ? fitLight(p) : p);
  const pick = (p: ThemeColor) => {
    setPicked(p);
    apply(p, fit);
  };
  const fitted = fitLight(picked);

  return (
    <>
      {/* 견본은 늘 보인다(v4) — 「선택 안 함」 · 8색 · 선 · 「직접 고르기」(시안 .swatches) */}
      <div className={s.sws} role="radiogroup" aria-labelledby="fd-theme-name" aria-describedby="fd-theme-h">
        <label className={`${s.sw} ${s.swNone}`}>
          <input
            type="radio"
            name="fd-theme"
            value=""
            checked={!custom && value === null}
            onChange={() => {
              setCustom(false);
              onChange(null);
            }}
          />
          <span aria-hidden="true" />
          <span className="sr-only">선택 안 함</span>
        </label>
        {THEME_COLORS.map((c) => (
          <label key={c} className={s.sw}>
            <input
              type="radio"
              name="fd-theme"
              value={c}
              checked={!custom && value === c}
              onChange={() => {
                setCustom(false);
                onChange(c);
              }}
            />
            <span style={{ "--sw": c } as CSSProperties} aria-hidden="true" />
            <span className="sr-only">테마 색 {THEME_NAMES[c]}</span>
          </label>
        ))}
        <span className={s.vsep} aria-hidden="true" />
        <label className={s.swCustom}>
          <input
            type="radio"
            name="fd-theme"
            value="custom"
            checked={custom}
            onChange={() => {
              setCustom(true);
              apply(picked, fit);
            }}
          />
          <i style={(custom && value ? { "--sw": value } : {}) as CSSProperties} data-on={custom ? "" : undefined} aria-hidden="true" />
          <span>직접 고르기</span>
        </label>
      </div>
      {custom ? (
        <div className={s.picker} id="fd-picker" ref={pickerRef} role="group" aria-label="테마 색 직접 고르기">
          <HexColorPicker
            color={picked}
            onChange={(c) => {
              const t = toThemeColor(c);
              if (!t) return;
              setCode(t);
              pick(t);
            }}
          />
          <div className={s.pickSide}>
            <label className={s.pickLab} htmlFor="fd-hex">
              색 코드
            </label>
            <input
              className={`field ${s.hex}`}
              id="fd-hex"
              type="text"
              value={code}
              maxLength={9}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => {
                const v = e.currentTarget.value;
                setCode(v);
                const t = toThemeColorLoose(v);
                if (t) pick(t);
              }}
              onBlur={() => setCode(picked)}
            />
            <label className={s.chk} htmlFor="fd-fit">
              <input
                type="checkbox"
                id="fd-fit"
                checked={fit}
                onChange={(e) => {
                  const f = e.currentTarget.checked;
                  setFit(f);
                  apply(picked, f);
                }}
              />
              <span>옅게 맞추기</span>
            </label>
            {/* 낭독 알림 칸은 늘 두고 안의 줄만 바꾼다 — 체크를 켜면 저장될 색이 바뀐 것을 화면 낭독기도 알린다 */}
            <div aria-live="polite">
              {fit && fitted !== picked ? (
                <p className={s.fitLine}>
                  <i style={{ "--sw": fitted } as CSSProperties} aria-hidden="true" />
                  <span>
                    적용 색 <b>{fitted}</b>
                  </span>
                </p>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

/** 열린 칸을 Esc 로 닫는다(design-prompt 12). 닫으면 초점은 칸을 연 버튼으로 돌아간다.
 *  outside — 바깥을 눌러도 닫는다. 하나만 고르는 칸(테마 색)만 켠다 — 여럿 고르는 칸(태그)은 「완료」로 닫는다(9-5의 2)) */
function useDismiss(open: boolean, foldId: string, close: () => void, outside: boolean) {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open) return;
    const fold = () => document.querySelector<HTMLElement>(`[data-fold='${foldId}']`);
    const back = () => fold()?.querySelector<HTMLButtonElement>("button[aria-expanded]")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !fold()?.contains(e.target as Node)) return;
      closeRef.current();
      back();
    };
    const onDown = (e: MouseEvent) => {
      if (!fold()?.contains(e.target as Node)) closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    if (outside) document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open, foldId, outside]);
}

type LookSaved = { fanName: string; theme: ThemeColor | null; visible: boolean; tagIds: readonly string[]; customTag: string };

const sameIds = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));

export function LookForm(p: LookFormProps) {
  const router = useRouter();
  const { fanName, setFanName, theme, setTheme, setSymbolUrl, symbolUrl, setBackgroundUrl } = useFandomDraft();
  const [saved, setSaved] = useState<LookSaved>({
    fanName: p.fanName,
    theme: creatorColorOrNull(p.colors.personal),
    visible: p.visibleInSearch,
    tagIds: [...p.tagIds],
    customTag: p.customTag,
  });
  const [bgPath, setBgPath] = useState(p.bgPath);
  const [visible, setVisible] = useState(p.visibleInSearch);
  const [tagIds, setTagIds] = useState<string[]>([...p.tagIds]);
  const [customTag, setCustomTag] = useState(p.customTag);
  // 태그 검사·저장이 막힌 까닭 — 태그 칸을 다시 열어 그 옆에 보이고, 칸을 닫으면 저장 줄에 남는다(2026-12-06 ux 리뷰)
  const [tagError, setTagError] = useState<string | null>(null);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [animate, setAnimate] = useState(false);
  // 「되돌리기」마다 테마 색 칸을 새로 연다 — 칸 안의 고른 색·「옅게 맞추기」를 저장된 값에서 다시 시작한다
  const [themeKey, setThemeKey] = useState(0);

  useDismiss(tagsOpen, "fd-tags", () => setTagsOpen(false), false);

  const name = fanName.trim();
  const profileDirty = name !== saved.fanName || theme !== saved.theme || visible !== saved.visible;
  const tagsDirty = !sameIds(tagIds, saved.tagIds) || customTag.trim() !== saved.customTag.trim();
  const dirty = profileDirty || tagsDirty;
  const snapshot = JSON.stringify([name, theme, visible, [...tagIds].sort(), customTag.trim()]);
  const line = useSaveLine(snapshot);

  const bgUrl = creatorBackgroundUrl(p.photoBase, bgPath);
  // 저장 줄의 오류 — 태그 까닭은 태그 칸이 열린 동안 칸 옆에만(두 번 읽히지 않게)
  const barErrors = [line.error, tagsOpen ? null : tagError].filter((x): x is string => x !== null);
  const barError = barErrors.length > 0 ? barErrors.join(" ") : null;

  const save = async () => {
    if (line.saving || !dirty) return;
    // 태그는 보내기 전에 1~5개인지 화면에서 먼저 본다(INV-T3) — 막히면 아무것도 보내지 않는다
    const tags = tagsDirty ? resolveTagSelection(p.tagOptions, tagIds, customTag) : null;
    if (tags && !tags.ok) {
      line.clearError();
      setTagError(tags.message);
      setTagsOpen(true);
      return;
    }
    setTagError(null);
    line.begin();
    let next = saved;
    const failures: string[] = [];
    let login = false;
    let tagFailed = false;
    if (profileDirty) {
      // 바뀐 칸만 싣는다(INV-A9 — 서버는 보낸 칸만 바꾼다)
      const body: { fanName?: string; personalColor?: ThemeColor | ""; searchable?: boolean } = {};
      if (name !== saved.fanName) body.fanName = name;
      if (theme !== saved.theme) body.personalColor = theme ?? "";
      if (visible !== saved.visible) body.searchable = visible;
      const r: SendSettingsOutcome = await sendCreatorProfile(body);
      if (r.kind === "login") login = true;
      else if (r.kind === "failed") failures.push(`팬덤 이름·테마 색·찾기 노출을 저장하지 못했습니다. ${r.message}`);
      else next = { ...next, fanName: name, theme, visible };
    }
    if (tags?.ok && !login) {
      const t = await sendCreatorTags({ tagIds: tags.tagIds, customTag: tags.customTag });
      if (t.kind === "login") login = true;
      else if (t.kind === "failed") {
        setTagError(`태그를 저장하지 못했습니다. ${t.message}`);
        setTagsOpen(true);
        tagFailed = true;
      } else next = { ...next, tagIds: [...tagIds], customTag };
    }
    setSaved(next);
    if (next.fanName !== saved.fanName) setFanName(next.fanName);
    if (login) {
      line.stop();
      return router.push(LOGIN);
    }
    if (failures.length > 0) line.fail(failures.join(" "));
    else if (tagFailed) line.stop();
    else line.succeed(snapshot);
    router.refresh();
  };

  const revert = () => {
    setFanName(saved.fanName);
    setTheme(saved.theme);
    setThemeKey((k) => k + 1);
    setVisible(saved.visible);
    setTagIds([...saved.tagIds]);
    setCustomTag(saved.customTag);
    setTagError(null);
    line.clearError();
  };

  const pickedNames = [...p.tagOptions.filter((o) => tagIds.includes(o.id)).map((o) => o.name), ...(customTag.trim() ? [customTag.trim()] : [])];

  // 팬마크 안내 네 줄 — 형식·용량 / 크기 / 권리 안내 두 문장(2026-12-06 사용자 줄바꿈 지시, 앞의 「팬마크:」는 뺐다). 줄은 \n 으로 나누고 CSS 가 그대로 보인다(.hintLines)
  const fanMarkHint = [photoFormatLine(), SQUARE_SIZE_LABEL, ...IMAGE_RIGHTS_LINES].join("\n");

  return (
    <>
      <section className={`${panel.card} ${s.form}`} aria-labelledby="lk-bg-t">
        <h2 className={panel.cardTitle} id="lk-bg-t">
          배경
        </h2>
        {/* 배경 사진 — 고르는 즉시 저장, PC용·모바일용 두 장(같은 크기 카드) 아래에 버튼과 안내 한 줄(2026-12-06 시안 bg-pair-20261206 다안) */}
        <ImageField
          id="pe-bg"
          labelledBy="lk-bg-t"
          layout="side"
          helpStyle="line"
          // 저장한 PC용·모바일용을 둘 다 보인다 — 모바일용만 보이면 PC용이 어떻게 잘렸는지 공개 페이지를 PC 로 열어야 안다(2026-12-06 카드 d2 「두 장 다 보이게」).
          // 예전 한 장(bg-)은 짝이 없어 두 곳 모두 그 사진이다(creatorBackgroundMobileUrl 이 같은 주소를 돌려준다)
          view={
            // alt="" 사진에 이름표만 읽히면 낭독기에 「PC」「모바일」 낱말만 들린다 — 팬마크 칸처럼 통째로 가린다(사진이 있다는 것은 「사진 삭제」 버튼이 알린다)
            bgUrl ? (
              <div className={s.bgView} data-bg-view="" aria-hidden="true">
                <div className={s.bgPair}>
                  <figure className={s.bgFig}>
                    <span className={`${s.bgThumb} ${s.bgPc}`}>
                      <img src={bgUrl} alt="" width={1400} height={500} />
                    </span>
                    <figcaption>{BACKGROUND_FRAMES.pc.label}</figcaption>
                  </figure>
                  <figure className={s.bgFig}>
                    <span className={s.bgThumb}>
                      <img src={creatorBackgroundMobileUrl(bgUrl) ?? bgUrl} alt="" width={1200} height={600} />
                    </span>
                    <figcaption>{BACKGROUND_FRAMES.mobile.label}</figcaption>
                  </figure>
                </div>
              </div>
            ) : (
              <div className={`${s.bgThumb} ${s.bgEmpty}`} data-bg-view="" />
            )
          }
          hasImage={bgPath !== null}
          pickLabel="사진 변경"
          removeLabel="사진 삭제"
          help={[photoSpecLine(BACKGROUND_SIZE_LABEL)]}
          crop={BACKGROUND_CROP}
          upload={(pc, mobile) => sendCreatorImage("background", pc, mobile)}
          remove={() => deleteCreatorImage("background")}
          onSaved={(path) => {
            setBgPath(path);
            setBackgroundUrl(creatorBackgroundUrl(p.photoBase, path));
          }}
          onLogin={() => router.push(LOGIN)}
          savedText="배경 사진이 변경되었습니다."
          removedText="배경 사진이 삭제되었습니다."
        />
        <hr className={panel.divider} />
        {/* 테마 색 — 라벨 + 지금 상태 한 줄(배경 사진이 있으면 배지에만 쓰인다), 견본은 늘 보인다 */}
        <div className={s.theme}>
          <p className={s.themeHead}>
            <b id="fd-theme-name">테마 색</b>
            <span id="fd-theme-h">{bgPath !== null ? "배경 사진이 있어서 지금은 팬덤 배지에만 쓰입니다." : "배경 사진이 없으면 이 색이 카드 배경이 됩니다."}</span>
          </p>
          <ThemeField key={themeKey} value={theme} onChange={setTheme} />
        </div>
      </section>

      {/* id=fandom 은 옛 안내 링크(#fandom)가 오는 자리 */}
      <section className={`${panel.card} ${s.form}`} id="fandom" aria-labelledby="lk-fandom-t">
        <h2 className={panel.cardTitle} id="lk-fandom-t">
          팬덤
        </h2>
        <div className={s.fandom}>
          {/* 팬마크 — 그림 왼쪽(비었으면 점선 올리기 칸), 고르는 즉시 저장. 안내는 카드 아래 한 줄(fd-sym-hint) */}
          <div>
            <span className="sr-only" id="fd-sym-name">
              팬마크
            </span>
            <ImageField
              id="fd-sym"
              labelledBy="fd-sym-name"
              layout="mark"
              helpStyle="outside"
              view={
                <span className={s.markBox} aria-hidden="true">
                  {symbolUrl ? <img src={symbolUrl} alt="" width={512} height={512} /> : null}
                </span>
              }
              hasImage={symbolUrl !== null}
              pickLabel="팬마크 업로드"
              removeLabel="삭제"
              help={[]}
              crop={{ title: "팬마크 자르기", aspect: 1 }}
              upload={(f) => sendCreatorImage("symbol", f)}
              remove={() => deleteCreatorImage("symbol")}
              onSaved={(path) => setSymbolUrl(creatorSymbolUrl(p.photoBase, path))}
              onLogin={() => router.push(LOGIN)}
              savedText="팬마크가 등록되었습니다."
              removedText="팬마크가 삭제되었습니다."
            />
          </div>
          {/* 팬덤 이름 — 폭 320 상한, 글자 수는 라벨 줄 오른쪽. 이름이 있으면 팬 배지 모양 */}
          <div className={s.short}>
            <div className={s.lab}>
              <label htmlFor="fd-name">팬덤 이름</label>
              <span className={panel.count} aria-hidden="true">
                {charCount(name)}/{FAN_NAME_MAX}
              </span>
            </div>
            <input
              className="field"
              id="fd-name"
              type="text"
              value={fanName}
              placeholder="예: 냥냥단"
              autoComplete="off"
              aria-describedby="fd-name-h"
              onChange={(e) => setFanName(clipChars(oneLine(e.currentTarget.value), FAN_NAME_MAX))}
            />
            {/* 도움말은 입력하는 동안에만 보인다(58절 — 닉네임은 2026-12-07 부터 늘 보인다. 여기는 저장 줄이 화면 아래에 붙어 있어 줄이 사라져도 버튼이 움직이지 않는다). 보이지 않을 때도 칸의 설명으로 읽힌다 */}
            <p className={`${panel.hint} ${s.focusHint}`} id="fd-name-h">
              팬 배지에 표시되는 이름 · 최대 {FAN_NAME_MAX}자 · 사용할 수 없는 표현은 저장되지 않습니다.
            </p>
            {name ? (
              <p className={s.badgeRow}>
                팬 배지 <FandomBadge name={name} symbolUrl={symbolUrl} themeColor={theme} />
              </p>
            ) : null}
          </div>
        </div>
        <p className={`${panel.helpLine} ${s.hintLines}`} id="fd-sym-hint">
          {fanMarkHint}
        </p>
      </section>

      <section className={`${panel.card} ${s.form}`} aria-labelledby="lk-tags-t">
        <div className={panel.cardHead}>
          <h2 className={panel.cardTitle} id="lk-tags-t">
            태그와 공개
          </h2>
          <span className={panel.count}>
            {pickedNames.length}/{TAG_TOTAL_MAX}
          </span>
        </div>
        {/* 태그 — 고른 칩 · 「태그 편집」(없으면 문장 + 점선 「+ 태그 추가」) → 전체 태그 · 직접 입력, 「완료」로 닫힘 */}
        <div className={s.tags}>
          <FoldRow
            id="fd-tags"
            variant="inline"
            value={pickedNames.length > 0 ? pickedNames.map((n) => <CreatorTag key={n} name={n} />) : "고른 태그로 크리에이터 찾기에서 찾을 수 있습니다."}
            action={pickedNames.length > 0 ? "태그 편집" : "태그 추가"}
            empty={pickedNames.length === 0}
            open={tagsOpen}
            animate={animate}
            onToggle={() => {
              setAnimate(true);
              setTagsOpen(!tagsOpen);
            }}
          >
            <TagPicker
              idBase="lk-tags"
              labelledBy="lk-tags-t"
              options={p.tagOptions}
              picked={tagIds}
              custom={customTag}
              onPickedChange={(next) => {
                setTagIds(next);
                setTagError(null);
              }}
              onCustomChange={(next) => {
                setCustomTag(next);
                setTagError(null);
              }}
              invalid={tagError ? { describedBy: "lk-tags-err" } : null}
            />
            {/* 막힌 까닭은 고칠 칸 옆에 — 칸을 닫으면 저장 줄이 같은 문구를 이어 보인다 */}
            {tagError ? (
              <p className={`${panel.msg} ${panel.bad}`} role="alert" id="lk-tags-err">
                {tagError}
              </p>
            ) : null}
            <div>
              <button
                className="btn btn--line btn--sm"
                type="button"
                onClick={() => {
                  setTagsOpen(false);
                  // 「완료」는 닫히며 사라진다 — 초점을 칸을 연 「태그 편집」으로 돌린다(Esc 와 같다, 12)
                  document.querySelector<HTMLButtonElement>("[data-fold='fd-tags'] button[aria-expanded]")?.focus();
                }}
              >
                완료
              </button>
            </div>
          </FoldRow>
        </div>
        <hr className={panel.divider} />
        {/* 줄 전체가 누르는 칸(라벨이 스위치를 감싼다) */}
        <label className={s.swRow} htmlFor="pe-find">
          <strong className="t-strong">크리에이터 찾기에 보이기</strong>
          <input className={s.switch} type="checkbox" role="switch" id="pe-find" checked={visible} onChange={(e) => setVisible(e.currentTarget.checked)} />
        </label>
      </section>

      {/* 저장 줄 — 탭에 하나. 열린 태그 칸에서 고른 것은 닫힌 뒤에 뜬다(9-5의 4)) */}
      <SaveBar id="lk" show={dirty && !tagsOpen} saving={line.saving} error={barError} saved={line.saved} onRevert={revert} onSave={() => void save()} />
    </>
  );
}

/** 카드 미리보기 — 찾기 화면 카드 하나(팬덤 뱃지는 카드 안). 입력 판의 입력 중 값(팬덤 이름 · 테마 색 · 팬마크 · 배경 사진)을 그대로 그린다. 태그는 넘겨받은 저장된 값이다 */
export function FandomPreview(p: FandomPreviewProps) {
  const { fanName, theme, symbolUrl, backgroundUrl } = useFandomDraft();
  const name = fanName.trim();
  return (
    <aside className={s.pv} aria-labelledby="pv-t" data-fandom-preview="">
      <h2 className={s.pvT} id="pv-t">
        미리보기
      </h2>
      <CreatorCardPreview
        name={p.publicName}
        intro={p.card.intro}
        look={{ photoUrl: p.photoUrl, backgroundUrl, symbolUrl, fanName: name || null }}
        theme={theme}
        faceTone={p.card.faceTone}
        verified={p.card.verified ?? false}
        tags={p.card.tags}
      />
    </aside>
  );
}
