"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ANNIVERSARY_MAX, ANNIVERSARY_NAME_MAX, DDAY_WINDOW_DAYS, daysInMonth, type CalendarDate, type MyCreatorReceiving } from "@/entities/creator/model/receiving";
import { sendCreatorDays } from "@/features/creator-settings-save/api/send-creator-settings";
import { clipChars } from "@/features/creator-settings-save/model/creator-settings-input";
import { useSaveBaseline } from "@/shared/lib/form-draft/use-save-baseline";
import { useSaveLine } from "@/shared/lib/form-draft/use-save-line";
import { useHashOpen } from "@/shared/lib/navigation/use-hash-open";
import { FoldRow } from "@/shared/ui/fold-row";
import { SaveBar } from "@/shared/ui/save-bar";
import panel from "@/shared/ui/settings-panel.module.css";
import s from "./profile-sections.module.css";

// 크리에이터 — 생일과 기념일 (creator-receiving INV-B1·B7·B8). 2026-11-14 계정 설정 「받기 설정」에서 프로필 수정 「프로필」 탭으로 옮겼다
// (사용자 「받기 설정에 기념일과 생일이 있어야하는게 아니라, 프로필이나 채널 설정에 있어야하는거아닐까?」). 저장 주소·검사는 그대로다.
// 2026-12-06 v3(UX 명세 creator-profile 「2026-12-05 바뀌는 것 — v3」, 시안 profile-edit-20261205-v3): 가끔 쓰는 칸이라 생일·기념일을 접힌 줄 둘로 둔다
// (항목 이름 · 지금 값 · 변경/추가, design-prompt 9-5의 2)·9-8). 따로 여닫는 접는 칸이라 저장 줄도 칸마다 하나 — 바꾼 것이 있을 때만 보이고,
// 저장하면 칸이 닫히고 「저장되었습니다.」가 남는다(9-5의 4)). 주소가 #days 면 두 줄을 펼친 채 연다(옛 안내 링크).
// 2026-12-06 v4(UX 명세 「v4」, design-rules 58절): 카드 「생일과 기념일」 안 줄 둘 — 「이름 · 지금 값 또는 빈 칸 문장 · 버튼」.
// 비었으면 무엇을 하는 칸인지 한 문장(사실은 DDAY_WINDOW_DAYS · ANNIVERSARY_MAX) + 점선 「+ 생일 정하기」·「+ 기념일 추가」, 값이 있으면 날짜 칩 + 「변경」.
// 누르면 지금 입력칸이 그 줄 아래 붙어 열린다(지금과 같음).
// 보내는 곳·검사는 그대로(/api/creator/days 에 생일과 기념일을 함께) — 한 칸의 저장은 다른 칸의 저장된 값을 같이 실어 그 칸을 바꾸지 않는다.
// 저장은 로그인 세션으로만 — 크리에이터 ID 를 보내지 않는다.

type AnniversaryDraft = {
  key: number;
  name: string;
  month: number;
  day: number;
};

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const daysOf = (month: number) => Array.from({ length: daysInMonth(month) }, (_, i) => i + 1);

function MonthDaySelect({
  idBase,
  label,
  month,
  day,
  allowEmpty,
  onChange,
}: {
  idBase: string;
  label: string;
  month: number | null;
  day: number | null;
  allowEmpty: boolean;
  onChange: (month: number | null, day: number | null) => void;
}) {
  return (
    <div className={s.mdRow} role="group" aria-label={label}>
      <label className="sr-only" htmlFor={`${idBase}-m`}>
        {label} 월
      </label>
      <select
        id={`${idBase}-m`}
        className="field"
        value={month ?? ""}
        onChange={(e) => {
          const m = e.currentTarget.value === "" ? null : Number(e.currentTarget.value);
          onChange(m, m === null ? null : Math.min(day ?? 1, daysInMonth(m)));
        }}
      >
        {allowEmpty ? <option value="">정하지 않음</option> : null}
        {MONTHS.map((m) => (
          <option key={m} value={m}>
            {m}월
          </option>
        ))}
      </select>
      <label className="sr-only" htmlFor={`${idBase}-d`}>
        {label} 일
      </label>
      <select id={`${idBase}-d`} className="field" value={day ?? ""} disabled={month === null} onChange={(e) => onChange(month, Number(e.currentTarget.value))}>
        {month === null ? <option value="">—</option> : null}
        {daysOf(month ?? 1).map((d) => (
          <option key={d} value={d}>
            {d}일
          </option>
        ))}
      </select>
    </div>
  );
}

type Birthday = { month: number; day: number } | null;
type SavedAnniversary = { name: string; month: number; day: number };
type DaysSaved = { birthday: Birthday; anniversaries: SavedAnniversary[] };

const draftsOf = (list: readonly SavedAnniversary[]): AnniversaryDraft[] => list.map((a, i) => ({ key: i, ...a }));
const cleanAnniversaries = (list: readonly AnniversaryDraft[]): SavedAnniversary[] => list.map(({ name, month, day }) => ({ name: name.trim(), month, day }));

export function DaysSection({ initial, today }: { initial: Pick<MyCreatorReceiving, "birthday" | "anniversaries">; today: CalendarDate }) {
  const router = useRouter();
  // 저장된 값 — 한 칸을 저장할 때 다른 칸은 이 값을 실어 보낸다
  const [saved, setSaved] = useState<DaysSaved>({ birthday: initial.birthday ?? null, anniversaries: initial.anniversaries.map((a) => ({ ...a })) });
  const [bMonth, setBMonth] = useState<number | null>(initial.birthday?.month ?? null);
  const [bDay, setBDay] = useState<number | null>(initial.birthday?.day ?? null);
  const [anniversaries, setAnniversaries] = useState<AnniversaryDraft[]>(draftsOf(initial.anniversaries));
  const [nextKey, setNextKey] = useState(initial.anniversaries.length);
  const [bOpen, setBOpen] = useHashOpen(["days"]);
  const [aOpen, setAOpen] = useHashOpen(["days"]);
  const [animate, setAnimate] = useState(false);
  const bLine = useSaveLine();
  const aLine = useSaveLine();

  const birthday: Birthday = bMonth !== null && bDay !== null ? { month: bMonth, day: bDay } : null;
  const bSnap = JSON.stringify([bMonth, bDay]);
  const aSnap = JSON.stringify(cleanAnniversaries(anniversaries));
  const b = useSaveBaseline(bSnap);
  const a = useSaveBaseline(aSnap);

  const toLogin = () => router.push("/login?next=/creator/profile");

  // 두 줄은 같은 곳에 생일과 기념일을 함께 보낸다. 앞 저장이 끝나기 전에 다른 줄을 저장하면 옛 값이 실려 방금 저장한 칸을 되돌린다
  // (2026-12-06 code-reviewer). 그래서 저장을 차례로 세우고, 각 요청은 바로 앞 저장까지 반영된 값(savedRef)에 제 칸만 바꿔 보낸다 —
  // 앞 저장이 거부됐으면 저장된 옛 값 그대로다.
  const savedRef = useRef(saved);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const save = (part: "birthday" | "anniversaries") => {
    const line = part === "birthday" ? bLine : aLine;
    const base = part === "birthday" ? b : a;
    if (line.saving || !base.dirty) return;
    const mine: Partial<DaysSaved> = part === "birthday" ? { birthday } : { anniversaries: cleanAnniversaries(anniversaries) };
    const snap = part === "birthday" ? bSnap : aSnap;
    line.begin();
    queue.current = queue.current.then(async () => {
      const next: DaysSaved = { ...savedRef.current, ...mine };
      const r = await sendCreatorDays(next);
      if (r.kind === "login") {
        line.stop();
        return toLogin();
      }
      if (r.kind === "failed") return line.fail(r.message);
      savedRef.current = next;
      setSaved(next);
      base.markSaved(snap);
      line.succeed(snap);
      if (part === "birthday") setBOpen(false);
      else setAOpen(false);
      router.refresh();
    });
  };

  const revert = (part: "birthday" | "anniversaries") => {
    if (part === "birthday") {
      setBMonth(saved.birthday?.month ?? null);
      setBDay(saved.birthday?.day ?? null);
      bLine.clearError();
    } else {
      setAnniversaries(draftsOf(saved.anniversaries));
      setNextKey(saved.anniversaries.length);
      aLine.clearError();
    }
  };

  // 기념일 초안 한 줄을 더하고 그 이름 칸으로 초점을 옮긴다 — 비었을 때 「+ 기념일 추가」 한 번으로 바로 입력하게(2026-12-06 ux 리뷰)
  const [focusKey, setFocusKey] = useState<number | null>(null);
  useEffect(() => {
    if (focusKey === null) return;
    document.getElementById(`ann-${focusKey}-name`)?.focus();
    setFocusKey(null);
  }, [focusKey]);
  const addAnniversary = () => {
    setAnniversaries((list) => [...list, { key: nextKey, name: "", month: today.month, day: today.day }]);
    setFocusKey(nextKey);
    setNextKey((k) => k + 1);
  };

  const updateAnniversary = (key: number, patch: Partial<AnniversaryDraft>) => setAnniversaries((list) => list.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  return (
    <section id="days" className={panel.card} aria-labelledby="days-h">
      <h2 className={panel.cardTitle} id="days-h">
        생일과 기념일
      </h2>
      <div>
        <FoldRow
          id="bday"
          name="생일"
          variant="line"
          value={
            saved.birthday ? (
              <span className={panel.valChip}>{`${saved.birthday.month}월 ${saved.birthday.day}일`}</span>
            ) : (
              `등록하면 크리에이터 페이지에 ${DDAY_WINDOW_DAYS}일 전부터 D-day가 표시됩니다.`
            )
          }
          action={saved.birthday ? "변경" : "생일 정하기"}
          empty={saved.birthday === null}
          open={bOpen}
          animate={animate}
          onToggle={() => {
            setAnimate(true);
            setBOpen(!bOpen);
          }}
        >
          <MonthDaySelect
            idBase="bday"
            label="생일"
            month={bMonth}
            day={bDay}
            allowEmpty
            onChange={(m, d) => {
              setBMonth(m);
              setBDay(d);
            }}
          />
          {/* 비었을 때는 줄의 빈 칸 문장이 같은 사실을 이미 말한다 — 값이 있을 때만 칸 안에 둔다 */}
          {saved.birthday ? <p className={panel.hint}>{`크리에이터 페이지에 ${DDAY_WINDOW_DAYS}일 전부터 D-day 표시 · 월·일만 입력`}</p> : null}
        </FoldRow>
        <SaveBar id="days-bday" show={b.dirty} saving={bLine.saving} error={bLine.error} saved={bLine.savedFor(bSnap)} onRevert={() => revert("birthday")} onSave={() => save("birthday")} />
        <FoldRow
          id="ann"
          name="기념일"
          variant="line"
          value={
            saved.anniversaries.length > 0
              ? saved.anniversaries.map((x, i) => (
                  <span key={i} className={panel.valChip}>
                    {x.name ? `${x.name} · ${x.month}월 ${x.day}일` : `${x.month}월 ${x.day}일`}
                  </span>
                ))
              : `등록된 기념일이 없습니다. ${ANNIVERSARY_MAX}개까지 등록할 수 있습니다.`
          }
          action={saved.anniversaries.length === 0 ? "기념일 추가" : "변경"}
          empty={saved.anniversaries.length === 0}
          open={aOpen}
          animate={animate}
          onToggle={() => {
            setAnimate(true);
            // 비었을 때 「+ 기념일 추가」는 열면서 초안 한 줄을 바로 넣는다
            if (!aOpen && anniversaries.length === 0) addAnniversary();
            setAOpen(!aOpen);
          }}
        >
          {anniversaries.length > 0 ? (
            <ul className={s.annList}>
              {anniversaries.map((x, i) => (
                <li key={x.key} className={s.annRow}>
                  <label className="sr-only" htmlFor={`ann-${x.key}-name`}>
                    기념일 {i + 1} 이름
                  </label>
                  <input
                    id={`ann-${x.key}-name`}
                    className="field"
                    placeholder="예: 활동 시작일"
                    value={x.name}
                    onChange={(e) =>
                      updateAnniversary(x.key, {
                        name: clipChars(e.currentTarget.value, ANNIVERSARY_NAME_MAX),
                      })
                    }
                  />
                  <MonthDaySelect
                    idBase={`ann-${x.key}`}
                    label={`기념일 ${i + 1}`}
                    month={x.month}
                    day={x.day}
                    allowEmpty={false}
                    onChange={(m, d) => updateAnniversary(x.key, { month: m ?? 1, day: d ?? 1 })}
                  />
                  <button
                    className="btn btn--text btn--sm"
                    type="button"
                    aria-label={`기념일 ${i + 1} 삭제`}
                    onClick={() => setAnniversaries((list) => list.filter((y) => y.key !== x.key))}
                  >
                    삭제
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {anniversaries.length < ANNIVERSARY_MAX ? (
            <div>
              <button
                className="btn btn--line btn--sm"
                type="button"
                onClick={addAnniversary}
              >
                기념일 추가
              </button>
            </div>
          ) : null}
          <p className={panel.hint}>
            {`최대 ${ANNIVERSARY_MAX}개 · 기념일 이름: 최대 ${ANNIVERSARY_NAME_MAX}자`}
            <br />
            기념일 7일 전부터 팬이 ‘기념일 선물’ 표시를 선택할 수 있습니다.
          </p>
        </FoldRow>
        <SaveBar id="days-ann" show={a.dirty} saving={aLine.saving} error={aLine.error} saved={aLine.savedFor(aSnap)} onRevert={() => revert("anniversaries")} onSave={() => save("anniversaries")} />
      </div>
    </section>
  );
}
