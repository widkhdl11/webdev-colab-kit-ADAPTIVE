"use client";

import { useId, useState } from "react";
import type { NotificationAudience, NotificationCategory } from "@/entities/notification/model/delivery-policy";
import {
  itemsFor,
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_CHANNELS,
  type NotificationChannelChoice,
  type NotificationSettingItem,
  type NotificationSettings,
} from "@/entities/notification/model/notification-settings";
import { useSaveBaseline } from "@/shared/lib/form-draft/use-save-baseline";
import { useSaveLine } from "@/shared/lib/form-draft/use-save-line";
import { SaveBar } from "@/shared/ui/save-bar";
import { sendNotifySettings } from "../api/send-notify-settings";
import {
  ALWAYS_LINE,
  categorySummary,
  CATEGORY_NAME,
  CHANNEL_LABEL,
  draftOf,
  draftSnapshot,
  itemCopy,
  noneNotice,
  noTemplateNotice,
  rowBlocked,
  rowReceives,
  SAVE_FAILED_TEXT,
  savePayload,
  type NotifyDraft,
} from "../model/notify-draft";
import s from "./notify-settings.module.css";

// 알림 수신 방법 — 팬 /me 「알림」 · 크리에이터 /creator/account 가 같이 쓴다(UX 명세 docs/ux/pages/notify-settings.md, 시안 C3).
// 상태: 기본(묶음 세 줄, 접힘) · 펼침(그 묶음의 알림 스위치) · 바꾼 뒤(저장 줄) · 받지 않기 안내 · 이메일로 가는 알림 안내 · 저장됨 · 저장 실패.
// 끌 수 있는지·카카오 템플릿 유무는 DB 값(notification-preferences INV-NP4)만 쓴다. 끌 수 없는 알림을 끄는 요청은 서버가 거부한다(INV-NP1) —
// 화면은 그 스위치를 켜진 채 누를 수 없게(aria-disabled — 키보드로 닿아 「끌 수 없음」을 읽을 수 있다) 둘 뿐이다.
// 바꾼 뒤 「저장」으로 한 번에 보낸다(크리에이터의 예전 「누르는 즉시 저장」은 없앴다 — 명세 「바뀌는 것」).

type Props = {
  settings: NotificationSettings;
  audience: NotificationAudience;
  onLoginExpired: () => void;
};

const CHEVRON = (
  <svg data-icon="line" className={s.chev} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="m9 6 6 6-6 6" />
  </svg>
);

function SwitchRow({ id, item, audience, draft, onToggle }: { id: string; item: NotificationSettingItem; audience: NotificationAudience; draft: NotifyDraft; onToggle: (key: string) => void }) {
  const copy = itemCopy(item.key, audience);
  const locked = !item.offable;
  const blocked = rowBlocked(item, draft);
  // 이름은 알림 이름만, 설명과 「끌 수 없음」은 설명(aria-describedby)으로 읽힌다
  const describedBy = [copy.desc ? `${id}-d` : null, locked ? `${id}-t` : null].filter(Boolean).join(" ") || undefined;
  return (
    <li>
      <button
        className={s.swBtn}
        type="button"
        role="switch"
        aria-checked={rowReceives(item, draft)}
        aria-disabled={blocked || undefined}
        aria-labelledby={`${id}-l`}
        aria-describedby={describedBy}
        data-notify-item={item.key}
        onClick={blocked ? undefined : () => onToggle(item.key)}
      >
        {/* .txt 는 넓은 칸에서 자리를 갖지 않는다(display: contents) — 좁은 칸에서 「끌 수 없음」이 이름 아래로 내려온다 */}
        <span className={s.txt}>
          <span className={s.k} id={`${id}-l`}>
            {copy.name}
          </span>
          {locked ? (
            <span className={s.lockTag} id={`${id}-t`}>
              끌 수 없음
            </span>
          ) : null}
          {copy.desc ? (
            <span className={s.sub} id={`${id}-d`}>
              {copy.desc}
            </span>
          ) : null}
        </span>
        <span className={s.trk} aria-hidden="true" />
      </button>
    </li>
  );
}

export function NotifySettingsPanel({ settings, audience, onLoginExpired }: Props) {
  const id = useId();
  const f = (name: string) => `${id}-${name}`;
  const [items, setItems] = useState(() => itemsFor(settings, audience));
  const [draft, setDraft] = useState<NotifyDraft>(() => draftOf(settings, audience));
  // 마지막으로 저장된 값 — 되돌리기가 돌아갈 곳
  const [saved, setSaved] = useState<NotifyDraft>(draft);
  const [open, setOpen] = useState<Record<NotificationCategory, boolean>>({ progress: false, request: false, trouble: false });
  const snapshot = draftSnapshot(draft);
  const line = useSaveLine(snapshot);
  const { dirty, markSaved } = useSaveBaseline(snapshot);

  const setChannel = (category: NotificationCategory, channel: NotificationChannelChoice) =>
    setDraft((d) => ({ ...d, channels: { ...d.channels, [category]: channel } }));
  const toggle = (key: string) => setDraft((d) => ({ ...d, items: { ...d.items, [key]: !d.items[key] } }));

  const save = async () => {
    if (line.saving || !dirty) return;
    line.begin();
    const outcome = await sendNotifySettings(savePayload(draft));
    if (outcome.kind === "login") {
      line.stop();
      onLoginExpired();
      return;
    }
    if (outcome.kind === "failed") return line.fail(SAVE_FAILED_TEXT);
    // 서버가 돌려준 저장 뒤의 값이 새 기준이다
    const next = draftOf(outcome.settings, audience);
    const nextSnap = draftSnapshot(next);
    setItems(itemsFor(outcome.settings, audience));
    setDraft(next);
    setSaved(next);
    markSaved(nextSnap);
    line.succeed(nextSnap);
  };

  const revert = () => {
    line.clearError();
    setDraft(saved);
  };

  return (
    <section className={s.sec} aria-labelledby={f("h")} data-notify-settings={audience}>
      <h2 className={s.secT} id={f("h")}>
        알림 수신 방법
      </h2>
      <div className={s.card}>
        {NOTIFICATION_CATEGORIES.map((category) => {
          const list = items.filter((i) => i.category === category);
          if (list.length === 0) return null;
          const name = CATEGORY_NAME[category];
          // 고르기 칸 아래 한 줄 — 「알림 받지 않기」 안내와 「카카오톡 준비 중」 안내는 받는 방법이 달라 같이 뜨지 않는다
          const notice = noneNotice(category, list, draft) ?? noTemplateNotice(list, draft);
          const noticeKind = draft.channels[category] === "none" ? "none" : "no-template";
          return (
            <div className={s.grp} key={category} data-notify-group={category}>
              <div className={s.row}>
                <button className={s.tog} type="button" aria-expanded={open[category]} aria-controls={f(`list-${category}`)} onClick={() => setOpen((o) => ({ ...o, [category]: !o[category] }))}>
                  {CHEVRON}
                  <span className={s.name}>
                    <b>{name}</b>
                    <span data-notify-summary="">{categorySummary(list, draft)}</span>
                  </span>
                </button>
                <select
                  className="field"
                  aria-label={`${name} 받는 방법`}
                  aria-describedby={notice ? f(`notice-${category}`) : undefined}
                  value={draft.channels[category]}
                  onChange={(e) => setChannel(category, e.target.value as NotificationChannelChoice)}
                >
                  {NOTIFICATION_CHANNELS.map((c) => (
                    <option key={c} value={c}>
                      {CHANNEL_LABEL[c]}
                    </option>
                  ))}
                </select>
              </div>
              {notice ? (
                <p className={s.notice} id={f(`notice-${category}`)} data-notify-notice={noticeKind}>
                  {notice}
                </p>
              ) : null}
              <ul className={s.list} id={f(`list-${category}`)} hidden={!open[category]}>
                {list.map((item) => (
                  <SwitchRow key={item.key} id={f(`i-${item.key}`)} item={item} audience={audience} draft={draft} onToggle={toggle} />
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <p className={s.note}>{ALWAYS_LINE[audience]}</p>
      <SaveBar id={f("save")} show={dirty} saving={line.saving} error={line.error} saved={line.saved} onRevert={revert} onSave={() => void save()} />
    </section>
  );
}
