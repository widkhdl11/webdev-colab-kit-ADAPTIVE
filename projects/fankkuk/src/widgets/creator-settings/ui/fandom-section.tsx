"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { HexColorPicker } from "react-colorful";
import { badgeInkOf, creatorColorOrNull, fitLight, THEME_COLORS, toThemeColor, toThemeColorLoose, type CreatorColors, type ThemeColor } from "@/entities/creator/model/creator-color";
import { resolveTagSelection, type TagOption } from "@/entities/creator/model/creator-tags";
import { creatorBackgroundMobileUrl, creatorBackgroundUrl, creatorSymbolUrl } from "@/entities/creator/model/link-images";
import { CardButtonLabel, CreatorCardActions, CreatorCardFoot, CreatorCardHead, CreatorCardLine, creatorCardClass } from "@/entities/creator/ui/creator-card-head";
import { CreatorTag } from "@/entities/creator/ui/creator-tag";
import { deleteCreatorImage, sendCreatorImage } from "@/features/creator-photo/api/send-creator-image";
import { ImageField, type ImageCrop } from "@/features/creator-photo/ui/image-field";
import { sendCreatorProfile, type SendSettingsOutcome } from "@/features/creator-settings-save/api/send-creator-settings";
import { clipChars, FAN_NAME_MAX, oneLine } from "@/features/creator-settings-save/model/creator-settings-input";
import { sendCreatorTags } from "@/features/creator-tags-edit/api/send-creator-tags";
import { TagPicker } from "@/features/creator-tags-edit/ui/tag-picker";
import { creatorProfileTabHref } from "@/entities/session/model/home-path";
import { BACKGROUND_SIZE_LABEL, IMAGE_RIGHTS_NOTICE } from "@/features/creator-photo/model/image-help";
import { photoSpecLines, SQUARE_SIZE_LABEL } from "@/shared/lib/image/photo-help";
import { useSaveLine } from "@/shared/lib/form-draft/use-save-line";
import { useHashOpen } from "@/shared/lib/navigation/use-hash-open";
import { charCount } from "@/shared/lib/validation/char-count";
import { FoldRow } from "@/shared/ui/fold-row";
import { SaveBar } from "@/shared/ui/save-bar";
import panel from "@/shared/ui/settings-panel.module.css";
import s from "./fandom-section.module.css";

// 프로필 수정 「꾸미기」 탭 — 2026-11-13 상세 설정에서 「채널」 탭으로 옮김, 2026-12-03 꾸미기 탭으로. 원래: 상세 설정 · 팬덤 (design-rules 12절 · 17절 · 27절, 시안 pilot-2026-10-22/settings.html).
// 2026-12-06 v3(UX 명세 creator-profile 「2026-12-05 바뀌는 것 — v3」, 시안 profile-edit-20261205-v3, 카드 fankkuk-20261205-11-d1) — 탭 하나가 한 판(LookForm):
// - 묶음 「카드 꾸미기」: 배경 사진(고르는 즉시 저장) · 팬덤 이름 — 늘 펼침. 팬마크 — 접힌 줄(펼치면 올리기 버튼 + 안내 목록, 즉시 저장).
//   테마 색 — 칩 · 이름 · 「변경」 → 견본 8색 · 「직접 고르기」 · 「선택 안 함」 칸(하나만 고르는 목록이라 견본을 고르면 닫힌다, Esc · 바깥 누르기로도 닫힌다 — design-prompt 9-5의 2)·12).
// - 묶음 「태그와 공개 설정」: 태그 — 고른 칩만, 「태그 편집」 → 전체 태그 · 직접 입력 · 개수(여럿 고르는 목록이라 「완료」로 닫는다). 찾기 노출 한 줄.
// - 링크 미리보기 이미지 구역은 없앴다(미리보기는 늘 프로필 사진 — creator-link INV-E10 S10b).
// - 저장 줄은 탭에 하나(9-5의 4)) — 바꾼 것이 있고 열린 칸(테마 색 · 태그)이 없을 때만 보인다. 저장하면 바뀐 칸만 지금 보내는 곳에 보낸다:
//   팬덤 이름 · 테마 색 · 찾기 노출 → /api/creator/profile 한 번(바뀐 칸만 — my-account INV-A9, 서버는 보낸 칸만 바꾼다, 크리에이터 ID 는 보내지 않는다),
//   태그 → /api/creator/tags(creator-tags INV-T3 — 화면에서 먼저 1~5개인지 본다). 저장 경로 · 서버 검사는 그대로다.
//   한쪽만 실패하면 성공한 쪽은 저장된 값이 되고, 실패한 쪽 이름과 서버 문구가 저장 줄에 남는다(다시 저장하면 남은 쪽만 보낸다).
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
const BACKGROUND_CROP: ImageCrop = {
  title: "배경 사진 자르기",
  frames: [
    { key: "pc", label: "PC", aspect: 2.8 },
    { key: "mobile", label: "모바일", aspect: 2 },
  ],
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

/** 줄 값에 보이는 테마 색 이름 — 견본이면 이름, 직접 고른 색이면 색 코드, 없으면 「선택 안 함」 */
function themeLabel(v: ThemeColor | null): string {
  if (v === null) return "선택 안 함";
  return PRESETS.has(v) ? THEME_NAMES[v as (typeof THEME_COLORS)[number]] : v;
}

/**
 * 테마 색 고르기 칸 — 원형 견본 8개 + 「직접 고르기」 + 「선택 안 함」(시안 settings-profile-20261113 #c-pick·#c-pick-raw·#c-pick-fit).
 * 한 무리의 라디오라 화살표로 옮겨 다닌다. 견본·「선택 안 함」을 누르면 칸이 닫힌다(onPicked). 「직접 고르기」를 고르면 아래에 고르개·색 코드 칸·「옅게 맞추기」가 펼쳐지고 칸은 열린 채다.
 * 저장될 색(value) = 「옅게 맞추기」가 켜졌으면 fitLight(고른 색), 아니면 고른 색 그대로.
 * 「되돌리기」는 부르는 쪽이 key 를 바꿔 이 칸을 새로 연다 — 안쪽 상태(고른 색·체크)를 저장된 값에서 다시 시작한다.
 */
function ThemeField({ value, onChange, onPicked }: { value: ThemeColor | null; onChange: (v: ThemeColor | null) => void; onPicked: () => void }) {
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
      <div className={s.sws} role="radiogroup" aria-labelledby="fd-theme-name" aria-describedby="fd-theme-h">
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
                onPicked();
              }}
            />
            <span style={{ "--sw": c } as CSSProperties} aria-hidden="true" />
            <span className="sr-only">테마 색 {THEME_NAMES[c]}</span>
          </label>
        ))}
        <label className={`${s.sw} ${s.swCustom}`}>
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
          <span style={(custom && value ? { "--sw": value, "--sw-ink": badgeInkOf(value) } : {}) as CSSProperties} data-on={custom ? "" : undefined} aria-hidden="true" />
          <span className="sr-only">직접 고르기</span>
        </label>
        <label className={s.swNone}>
          <input
            type="radio"
            name="fd-theme"
            value=""
            checked={!custom && value === null}
            onChange={() => {
              setCustom(false);
              onChange(null);
              onPicked();
            }}
          />
          <span>선택 안 함</span>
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
      <p className={panel.hint} id="fd-theme-h">
        배경 사진이 없을 때 카드 배경과 팬덤 배지에 적용됩니다. 사이트 버튼과 글자에는 적용되지 않습니다.
      </p>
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
  const [symOpen, setSymOpen] = useHashOpen(["fandom"]);
  const [themeOpen, setThemeOpen] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [animate, setAnimate] = useState(false);
  // 「되돌리기」마다 테마 색 칸을 새로 연다 — 칸 안의 고른 색·「옅게 맞추기」를 저장된 값에서 다시 시작한다
  const [themeKey, setThemeKey] = useState(0);
  const line = useSaveLine();

  useDismiss(themeOpen, "fd-theme", () => setThemeOpen(false), true);
  useDismiss(tagsOpen, "fd-tags", () => setTagsOpen(false), false);

  const name = fanName.trim();
  const profileDirty = name !== saved.fanName || theme !== saved.theme || visible !== saved.visible;
  const tagsDirty = !sameIds(tagIds, saved.tagIds) || customTag.trim() !== saved.customTag.trim();
  const dirty = profileDirty || tagsDirty;
  const snapshot = JSON.stringify([name, theme, visible, [...tagIds].sort(), customTag.trim()]);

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

  return (
    <>
      <section className={`${panel.panel} ${s.form}`} aria-labelledby="lk-card-t">
        <h2 className={panel.title} id="lk-card-t">
          카드 꾸미기
        </h2>
        {/* 배경 사진 — 고르는 즉시 저장, 올리기 안내 목록은 버튼 아래 늘(design-rules 55절) */}
        <div className={panel.sec}>
          <span className={panel.lab} id="pe-bg-t">
            배경 사진
          </span>
          <ImageField
            id="pe-bg"
            labelledBy="pe-bg-t"
            layout="side"
            view={<span className={s.bgThumb}>{bgUrl ? <img src={creatorBackgroundMobileUrl(bgUrl) ?? bgUrl} alt="" width={1200} height={600} /> : null}</span>}
            hasImage={bgPath !== null}
            pickLabel="배경 사진 변경"
            help={[...photoSpecLines(BACKGROUND_SIZE_LABEL), "업로드 시 위치 정보 등 사진에 포함된 부가 정보는 삭제됩니다.", "사진 미등록 시 테마 색이 표시됩니다."]}
            crop={BACKGROUND_CROP}
            upload={(pc, mobile) => sendCreatorImage("background", pc, mobile)}
            onSaved={(path) => {
              setBgPath(path);
              setBackgroundUrl(creatorBackgroundUrl(p.photoBase, path));
            }}
            onLogin={() => router.push(LOGIN)}
            savedText="배경 사진이 변경되었습니다."
          />
        </div>
        {/* 칸 폭은 값 길이(10자)에 맞춘 240 — 글자 수 세기가 칸 오른쪽 끝에 붙게 제목 줄도 같은 폭(s.short). id=fandom 은 옛 안내 링크(#fandom)가 오는 자리 */}
        <div className={`${panel.sec} ${s.short}`} id="fandom">
          <h3 className={panel.lab}>
            <label htmlFor="fd-name">팬덤 이름</label>
            <span className={panel.count} aria-hidden="true">
              {charCount(name)}/{FAN_NAME_MAX}
            </span>
          </h3>
          <input
            className="field"
            id="fd-name"
            type="text"
            value={fanName}
            autoComplete="off"
            aria-describedby="fd-name-h"
            onChange={(e) => setFanName(clipChars(oneLine(e.currentTarget.value), FAN_NAME_MAX))}
          />
          <p className={panel.hint} id="fd-name-h">
            팬 배지에 표시되는 이름 · 최대 {FAN_NAME_MAX}자
            <br />
            사용할 수 없는 표현은 저장되지 않습니다.
          </p>
        </div>
        {/* 팬마크 — 접힌 줄, 펼치면 올리기 버튼과 안내 목록(즉시 저장) */}
        <div className={panel.sec}>
          <FoldRow
            id="fd-sym"
            name="팬마크"
            value={
              symbolUrl ? (
                <span className={s.sumMark} data-sum-mark="">
                  <img src={symbolUrl} alt="" width={512} height={512} />
                  있음
                </span>
              ) : (
                "없음"
              )
            }
            action={symbolUrl ? "변경" : "업로드"}
            open={symOpen}
            animate={animate}
            onToggle={() => {
              setAnimate(true);
              setSymOpen(!symOpen);
            }}
          >
            <ImageField
              id="fd-sym"
              labelledBy="fd-sym-name"
              view={
                <span className={s.markBox} aria-hidden="true">
                  {symbolUrl ? <img src={symbolUrl} alt="" width={512} height={512} /> : null}
                </span>
              }
              hasImage={symbolUrl !== null}
              pickLabel="팬마크 업로드"
              removeLabel="삭제"
              help={[...photoSpecLines(SQUARE_SIZE_LABEL), IMAGE_RIGHTS_NOTICE]}
              crop={{ title: "팬마크 자르기", aspect: 1 }}
              upload={(f) => sendCreatorImage("symbol", f)}
              remove={() => deleteCreatorImage("symbol")}
              onSaved={(path) => setSymbolUrl(creatorSymbolUrl(p.photoBase, path))}
              onLogin={() => router.push(LOGIN)}
              savedText="팬마크가 등록되었습니다."
              removedText="팬마크가 삭제되었습니다."
            />
          </FoldRow>
        </div>
        {/* 테마 색 — 칩 · 이름 · 「변경」 → 견본 칸(고르면 닫힘) */}
        <div className={panel.sec}>
          <FoldRow
            id="fd-theme"
            name="테마 색"
            value={
              <>
                <i className={s.chip} style={(saved.theme ? { "--sw": saved.theme } : {}) as CSSProperties} data-empty={saved.theme ? undefined : ""} aria-hidden="true" />
                {themeLabel(saved.theme)}
              </>
            }
            action="변경"
            open={themeOpen}
            animate={animate}
            onToggle={() => {
              setAnimate(true);
              setThemeOpen(!themeOpen);
            }}
          >
            <ThemeField
              key={themeKey}
              value={theme}
              onChange={setTheme}
              onPicked={() => {
                setThemeOpen(false);
                // 칸을 연 버튼은 닫혀도 같은 자리에 남는다 — 초점을 그 버튼으로 돌린다(12)
                document.querySelector<HTMLButtonElement>("[data-fold='fd-theme'] button[aria-expanded]")?.focus();
              }}
            />
          </FoldRow>
        </div>
      </section>

      <section className={`${panel.panel} ${s.form}`} aria-labelledby="lk-tags-t">
        <h2 className={panel.title} id="lk-tags-t">
          태그와 공개 설정
        </h2>
        {/* 태그 — 고른 칩만, 「태그 편집」 → 전체 태그 · 직접 입력 · 개수, 「완료」로 닫힘 */}
        <div className={`${panel.sec} ${s.tags}`}>
          <FoldRow
            id="fd-tags"
            name="태그"
            value={pickedNames.length > 0 ? pickedNames.map((n) => <CreatorTag key={n} name={n} />) : "없음"}
            action="태그 편집"
            open={tagsOpen}
            animate={animate}
            onToggle={() => {
              setAnimate(true);
              setTagsOpen(!tagsOpen);
            }}
          >
            <TagPicker
              idBase="lk-tags"
              labelledBy="fd-tags-name"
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
              <button className="btn btn--line btn--sm" type="button" onClick={() => setTagsOpen(false)}>
                완료
              </button>
            </div>
          </FoldRow>
        </div>
        <div className={panel.sec}>
          {/* 줄 전체가 누르는 칸(라벨이 스위치를 감싼다) */}
          <label className={s.swRow} htmlFor="pe-find">
            <strong className="t-strong">크리에이터 찾기에 보이기</strong>
            <input className={s.switch} type="checkbox" role="switch" id="pe-find" checked={visible} onChange={(e) => setVisible(e.currentTarget.checked)} />
          </label>
        </div>
      </section>

      {/* 저장 줄 — 탭에 하나. 열린 칸(테마 색 · 태그)에서 고른 것은 닫힌 뒤에 뜬다(9-5의 4)) */}
      <SaveBar id="lk" show={dirty && !themeOpen && !tagsOpen} saving={line.saving} error={barError} saved={line.savedFor(snapshot)} onRevert={revert} onSave={() => void save()} />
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
      <div className={creatorCardClass} role="group" aria-label="크리에이터 카드 미리보기" data-card-preview="">
        <CreatorCardHead
          name={p.publicName}
          href={null}
          look={{ photoUrl: p.photoUrl, backgroundUrl, symbolUrl, fanName: name || null }}
          colors={{ personal: theme }}
          faceTone={p.card.faceTone}
          verified={p.card.verified ?? false}
        />
        <CreatorCardLine intro={p.card.intro} />
        <CreatorCardFoot tags={p.card.tags} />
        {/* 처음 보는 팬에게 보이는 모양 — 「팔로우」 하나(누를 수 없는 모양) */}
        <CreatorCardActions>
          <span className="btn btn--sm btn--line" aria-hidden="true" data-card-btn="main">
            <CardButtonLabel icon="heart-plus">팔로우</CardButtonLabel>
          </span>
        </CreatorCardActions>
      </div>
    </aside>
  );
}
