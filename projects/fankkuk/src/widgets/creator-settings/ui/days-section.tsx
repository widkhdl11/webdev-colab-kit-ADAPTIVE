"use client";

import { useRouter } from "next/navigation";
import { Fragment, useEffect, useRef, useState } from "react";
import {
  ANNIVERSARY_MARK_DAYS,
  ANNIVERSARY_MAX,
  ANNIVERSARY_NAME_MAX,
  DDAY_WINDOW_DAYS,
  daysInMonth,
  type Anniversary,
  type CalendarDate,
  type MyCreatorReceiving,
} from "@/entities/creator/model/receiving";
import { sendCreatorDays } from "@/features/creator-settings-save/api/send-creator-settings";
import { clipChars } from "@/features/creator-settings-save/model/creator-settings-input";
import { daysInputSchema, type DaysInput } from "@/features/creator-settings-save/model/receiving-input";
import { useSaveBaseline } from "@/shared/lib/form-draft/use-save-baseline";
import { useSaveLine } from "@/shared/lib/form-draft/use-save-line";
import { charCount } from "@/shared/lib/validation/char-count";
import { SaveBar } from "@/shared/ui/save-bar";
import panel from "@/shared/ui/settings-panel.module.css";
import s from "./profile-sections.module.css";

// 크리에이터 — 생일과 기념일 (creator-receiving INV-B1·B7·B8). 2026-11-14 계정 설정 「받기 설정」에서 「내 팬꾹 설정 > 프로필」 탭으로 옮겼다.
// 2026-12-07 배치 재작업(UX 명세 creator-profile 「2026-12-07 바뀌는 것 — 프로필 탭」, 카드 fankkuk-20261207-3-d1 「추천대로」, design-rules 58절):
// - 칸을 가로로 놓는다 — 첫 칸 생일, 그 뒤 기념일(ANNIVERSARY_MAX 까지). 칸 묶음 폭이 좁으면 두 칸씩·한 칸씩(컨테이너 기준).
// - 빈 칸은 점선 추가 자리(「+ 생일 정하기」 · 다음에 추가할 기념일 칸 하나 「+ 기념일 추가」), 값이 있는 칸은 실선 — 종류 이름 · 「변경」 · 이름 · 날짜.
//   칸 전체가 버튼이다(design-prompt 16-3의 6) — 점선은 누를 수 있는 추가 자리에만).
// - 칸을 누르면 칸 줄 아래 옅은 면에 그 칸 하나의 입력이 열린다(누른 칸은 선택 표시, 「변경」→「닫기」). 입력 중인 값이 칸에 바로 보인다.
//   다른 칸을 누르면 그 칸으로 바뀌고, 바꾼 값은 남는다. 같은 칸을 다시 누르면 닫힌다.
// - 저장 줄은 카드에 하나 — 바꾼 것이 있을 때만(9-5의 4)). 저장하면 입력이 닫히고 「저장되었습니다.」가 남는다
//   (저장 중에 값을 더 고쳤으면 닫지 않는다 — 치던 칸이 사라지지 않게, 2026-12-07 code-reviewer).
// - 기념일 이름이 검사에 걸리면 보내기 전에 그 칸을 열고 이름 칸에 초점 · 칸 아래와 저장 줄에 검사 문구(design-prompt 8-17, 2026-12-07 ux·ui-reviewer).
//   검사는 서버와 같은 daysInputSchema 하나다 — 화면은 어느 칸인지 찾는 데만 먼저 돌리고, 서버가 다시 검사한다. 서버·통신 실패는 저장 줄에만.
// 입력·검사·보내는 곳은 그대로다: 생일은 월·일(월 목록 첫 줄 「월」을 고르면 지우기), 기념일은 이름(최대 ANNIVERSARY_NAME_MAX 자)·월·일·「삭제」,
// /api/creator/days 에 생일과 기념일을 함께 보낸다(서버가 다시 검사한다). 저장은 로그인 세션으로만 — 크리에이터 ID 를 보내지 않는다.

type AnniversaryDraft = {
  key: number;
  name: string;
  month: number;
  day: number;
};

/** 열린 칸 — 생일 칸, 기념일 칸(초안의 key), 닫힘 */
type OpenSlot = "bday" | number | null;

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const daysOf = (month: number) => Array.from({ length: daysInMonth(month) }, (_, i) => i + 1);
const monthDay = (month: number, day: number) => `${month}월 ${day}일`;
/** 열린 입력 — 칸 줄 아래 한 곳. 누른 칸의 aria-controls 가 가리킨다 */
const EDITOR_ID = "days-ed";
/** 다음에 추가할 기념일 칸 — 기념일을 지운 뒤 초점이 돌아온다 */
const ADD_ID = "days-add";

function MonthDaySelect({
  idBase,
  label,
  labelledBy,
  month,
  day,
  allowEmpty,
  onChange,
}: {
  idBase: string;
  /** 화면 낭독용 월·일 칸 이름 앞부분 */
  label: string;
  /** 보이는 라벨의 id — 월·일 묶음의 이름 */
  labelledBy: string;
  month: number | null;
  day: number | null;
  allowEmpty: boolean;
  onChange: (month: number | null, day: number | null) => void;
}) {
  return (
    <div className={s.mdRow} role="group" aria-labelledby={labelledBy}>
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
        {/* 비어 있을 때 첫 줄은 칸 이름 「월」·「일」 — 가입 화면들이 생년월일 선택 칸에 흔히 쓰는 꼴(2026-12-07 사용자: 「정하지 않음」 대신). 「월」을 다시 고르면 지운다 */}
        {allowEmpty ? <option value="">월</option> : null}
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
        {month === null ? <option value="">일</option> : null}
        {daysOf(month ?? 1).map((d) => (
          <option key={d} value={d}>
            {d}일
          </option>
        ))}
      </select>
    </div>
  );
}

const draftsOf = (list: readonly Anniversary[]): AnniversaryDraft[] => list.map((a, i) => ({ key: i, ...a }));
const cleanAnniversaries = (list: readonly AnniversaryDraft[]): Anniversary[] => list.map(({ name, month, day }) => ({ name: name.trim(), month, day }));

export function DaysSection({ initial, today }: { initial: Pick<MyCreatorReceiving, "birthday" | "anniversaries">; today: CalendarDate }) {
  const router = useRouter();
  // 마지막으로 저장한 값 — 「되돌리기」가 돌아갈 곳
  const [savedDays, setSavedDays] = useState<DaysInput>({ birthday: initial.birthday ?? null, anniversaries: initial.anniversaries.map((a) => ({ ...a })) });
  const [bMonth, setBMonth] = useState<number | null>(initial.birthday?.month ?? null);
  const [bDay, setBDay] = useState<number | null>(initial.birthday?.day ?? null);
  const [anniversaries, setAnniversaries] = useState<AnniversaryDraft[]>(draftsOf(initial.anniversaries));
  const [nextKey, setNextKey] = useState(initial.anniversaries.length);
  const [open, setOpen] = useState<OpenSlot>(null);
  // 칸을 연 뒤 초점을 옮길 곳(새 기념일의 이름 칸 · 기념일을 지운 뒤의 추가 칸)
  const [focusId, setFocusId] = useState<string | null>(null);
  // 이름이 검사에 걸린 기념일(초안 key) — 그 칸 아래에 오류 한 줄
  const [nameErrKey, setNameErrKey] = useState<number | null>(null);
  useEffect(() => {
    if (focusId === null) return;
    document.getElementById(focusId)?.focus();
    setFocusId(null);
  }, [focusId]);

  const birthday: DaysInput["birthday"] = bMonth !== null && bDay !== null ? { month: bMonth, day: bDay } : null;
  const draft: DaysInput = { birthday, anniversaries: cleanAnniversaries(anniversaries) };
  const snapshot = JSON.stringify(draft);
  const line = useSaveLine(snapshot);
  const { dirty, markSaved } = useSaveBaseline(snapshot);
  // 지금 값 — 저장 요청이 끝났을 때 그사이 값을 더 고쳤는지 본다
  const latest = useRef(snapshot);
  useEffect(() => {
    latest.current = snapshot;
  }, [snapshot]);

  const toLogin = () => router.push("/login?next=/creator/profile");

  // 생일과 기념일을 함께 보낸다 — 저장 줄이 하나라 저장이 겹치지 않는다(저장 중에는 다시 누르지 않는다)
  const save = async () => {
    if (line.saving || !dirty) return;
    const sending = draft;
    // 기념일 이름이 걸리면 어느 칸인지 저장 줄만으로는 모른다 — 그 칸을 열고 이름 칸으로(보내지 않는다)
    const named = daysInputSchema.safeParse(sending);
    const nameIssue = named.success ? undefined : named.error.issues.find((i) => i.path[0] === "anniversaries" && i.path[2] === "name");
    const target = typeof nameIssue?.path[1] === "number" ? anniversaries[nameIssue.path[1]] : undefined;
    if (nameIssue && target) {
      setOpen(target.key);
      setNameErrKey(target.key);
      setFocusId(`ann-${target.key}-name`);
      return line.fail(nameIssue.message);
    }
    setNameErrKey(null); // 서버·통신 실패 문구는 저장 줄에만 — 앞서 이름이 걸렸던 칸 아래에 붙지 않게
    line.begin();
    const r = await sendCreatorDays(sending);
    if (r.kind === "login") {
      line.stop();
      return toLogin();
    }
    if (r.kind === "failed") return line.fail(r.message);
    setSavedDays(sending);
    markSaved(snapshot);
    line.succeed(snapshot);
    setNameErrKey(null);
    // 저장 중에 값을 더 고쳤으면 입력을 그대로 둔다 — 닫으면 치던 칸이 사라지고 초점이 화면 맨 앞으로 간다
    if (latest.current === snapshot) setOpen(null);
    router.refresh();
  };

  const revert = () => {
    setBMonth(savedDays.birthday?.month ?? null);
    setBDay(savedDays.birthday?.day ?? null);
    setAnniversaries(draftsOf(savedDays.anniversaries));
    setNextKey(savedDays.anniversaries.length);
    setOpen(null);
    setNameErrKey(null);
    line.clearError();
  };

  // 다음에 추가할 칸 — 초안 한 줄(오늘 날짜)을 더하고 그 칸을 열어 이름 칸으로 초점을 옮긴다
  const addAnniversary = () => {
    setAnniversaries((list) => [...list, { key: nextKey, name: "", month: today.month, day: today.day }]);
    setOpen(nextKey);
    setFocusId(`ann-${nextKey}-name`);
    setNextKey((k) => k + 1);
  };
  const removeAnniversary = (key: number) => {
    setAnniversaries((list) => list.filter((x) => x.key !== key));
    setOpen(null);
    // 지운 칸과 함께 누른 버튼이 사라진다 — 초점을 다음에 추가할 칸으로(지운 뒤에는 늘 하나 있다)
    setFocusId(ADD_ID);
  };
  const updateAnniversary = (key: number, patch: Partial<AnniversaryDraft>) => setAnniversaries((list) => list.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const toggle = (slot: Exclude<OpenSlot, null>) => setOpen((cur) => (cur === slot ? null : slot));

  const left = ANNIVERSARY_MAX - anniversaries.length;
  const bdayOpen = open === "bday";

  const bdayEditor = (
    <div className={s.ed} id={EDITOR_ID}>
      {/* 라벨은 「날짜」 — 바로 위 선택된 칸이 이미 「생일」이라 같은 말을 되풀이하지 않는다(9-4, 기념일 입력과 같은 자리 같은 말) */}
      <p className={s.edLab} id="bday-l">
        날짜
      </p>
      <MonthDaySelect
        idBase="bday"
        label="생일"
        labelledBy="bday-l"
        month={bMonth}
        day={bDay}
        allowEmpty
        onChange={(m, d) => {
          setBMonth(m);
          setBDay(d);
        }}
      />
    </div>
  );

  const annEditor = (x: AnniversaryDraft, i: number) => {
    // 이름이 검사에 걸린 칸 — 값을 하나라도 고치면 저장 줄 문구와 함께 사라진다(useSaveLine)
    const nameErr = nameErrKey === x.key && line.error !== null ? line.error : null;
    return (
      <div className={s.ed} id={EDITOR_ID}>
        <div className={`${s.edField} ${s.capped}`}>
          <div className={s.edHead}>
            <label className={s.edLab} htmlFor={`ann-${x.key}-name`}>
              기념일 이름
            </label>
            <span className={panel.count} aria-hidden="true">
              {charCount(x.name)}/{ANNIVERSARY_NAME_MAX}
            </span>
          </div>
          <input
            id={`ann-${x.key}-name`}
            className="field"
            placeholder="예: 활동 시작일"
            value={x.name}
            autoComplete="off"
            aria-invalid={nameErr ? true : undefined}
            aria-describedby={nameErr ? "ann-name-err ann-mark-h" : "ann-mark-h"}
            onChange={(e) => updateAnniversary(x.key, { name: clipChars(e.currentTarget.value, ANNIVERSARY_NAME_MAX) })}
          />
          {nameErr ? (
            <p className={`${panel.msg} ${panel.bad}`} id="ann-name-err">
              {nameErr}
            </p>
          ) : null}
        </div>
        <div className={s.edField}>
          <p className={s.edLab} id={`ann-${x.key}-l`}>
            날짜
          </p>
          <MonthDaySelect
            idBase={`ann-${x.key}`}
            label={`기념일 ${i + 1}`}
            labelledBy={`ann-${x.key}-l`}
            month={x.month}
            day={x.day}
            allowEmpty={false}
            onChange={(m, d) => updateAnniversary(x.key, { month: m ?? 1, day: d ?? 1 })}
          />
        </div>
        <p className={panel.hint} id="ann-mark-h">
          {`기념일 ${ANNIVERSARY_MARK_DAYS}일 전부터 팬이 ‘기념일 선물’ 표시를 고를\u00a0수\u00a0있어요.`}
        </p>
        <div>
          <button className={`btn btn--text btn--sm ${s.edDel}`} type="button" aria-label={`기념일 ${i + 1} 삭제`} onClick={() => removeAnniversary(x.key)}>
            삭제
          </button>
        </div>
      </div>
    );
  };

  return (
    <section id="days" className={panel.card} aria-labelledby="days-h">
      <div className={s.head}>
        <h2 className={panel.cardTitle} id="days-h">
          생일과 기념일
        </h2>
        <p className={s.dd}>{`${DDAY_WINDOW_DAYS}일 전부터 내 팬꾹에 D-day가 보여요`}</p>
      </div>
      <div className={s.slotsWrap}>
        <div className={s.slots}>
          {/* 생일 칸 — 비었으면 점선 「+ 생일 정하기」, 값이 있으면 날짜와 「변경」. 입력 중인 값을 보인다 */}
          <button
            className={birthday ? s.slot : `${s.slot} ${s.slotEmpty}`}
            type="button"
            aria-expanded={bdayOpen}
            aria-controls={bdayOpen ? EDITOR_ID : undefined}
            aria-label={birthday ? `생일 ${monthDay(birthday.month, birthday.day)} ${bdayOpen ? "닫기" : "변경"}` : "생일 정하기"}
            aria-describedby={birthday ? undefined : "bday-s"}
            onClick={() => toggle("bday")}
          >
            <span className={s.slotTop}>
              <span className={s.kind}>생일</span>
              {birthday || bdayOpen ? <span className={s.act}>{bdayOpen ? "닫기" : "변경"}</span> : null}
            </span>
            <span className={s.slotMain}>
              {birthday ? (
                <span className={s.big}>{monthDay(birthday.month, birthday.day)}</span>
              ) : (
                <>
                  <span className={s.big}>+ 생일 정하기</span>
                  <span className={s.small} id="bday-s">
                    월·일만 받아요
                  </span>
                </>
              )}
            </span>
          </button>
          {bdayOpen ? bdayEditor : null}
          {anniversaries.map((x, i) => {
            const isOpen = open === x.key;
            return (
              <Fragment key={x.key}>
                <button
                  className={s.slot}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={isOpen ? EDITOR_ID : undefined}
                  aria-label={`기념일 ${x.name.trim() ? `${x.name.trim()} ` : ""}${monthDay(x.month, x.day)} ${isOpen ? "닫기" : "변경"}`}
                  onClick={() => toggle(x.key)}
                >
                  <span className={s.slotTop}>
                    <span className={s.kind}>기념일</span>
                    <span className={s.act}>{isOpen ? "닫기" : "변경"}</span>
                  </span>
                  <span className={s.slotMain}>
                    {x.name.trim() ? <span className={s.big}>{x.name.trim()}</span> : null}
                    <span className={x.name.trim() ? s.date : s.big}>{monthDay(x.month, x.day)}</span>
                  </span>
                </button>
                {isOpen ? annEditor(x, i) : null}
              </Fragment>
            );
          })}
          {/* 다음에 추가할 기념일 칸 하나 — 남은 수를 작은 줄로(카드 d1 ① B) */}
          {left > 0 ? (
            <button className={`${s.slot} ${s.slotEmpty}`} type="button" id={ADD_ID} aria-label="기념일 추가" aria-describedby="ann-s" onClick={addAnniversary}>
              <span className={s.slotTop}>
                <span className={s.kind}>기념일</span>
              </span>
              <span className={s.slotMain}>
                <span className={s.big}>+ 기념일 추가</span>
                <span className={s.small} id="ann-s">{`${left}개 더 등록할\u00a0수\u00a0있어요`}</span>
              </span>
            </button>
          ) : null}
        </div>
      </div>
      <SaveBar id="days" show={dirty} saving={line.saving} error={line.error} saved={line.saved} onRevert={revert} onSave={() => void save()} />
    </section>
  );
}
