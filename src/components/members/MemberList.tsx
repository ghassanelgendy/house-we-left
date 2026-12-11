"use client";

import { useRef, useState } from "react";
import { useNames } from "@/components/house/names";
import { useT } from "@/components/i18n/LocaleProvider";
import { errorText } from "@/lib/i18n";
import type { House, Locale, Member } from "@/lib/plan/types";
import { errorReason, removeMember } from "@/lib/store/cloudStore";
import styles from "./MemberList.module.css";

export interface MemberListProps {
  house: House;
  locale: Locale;
  /** The member the visitor acts as. */
  memberId: string | null;
  /** The owner may remove relatives; everyone else only sees the list. */
  canRemove: boolean;
  /** Reads the house again after a change. */
  onChanged: () => Promise<void>;
}

type Removal =
  | { state: "idle" }
  | { state: "asking"; member: Member }
  | { state: "removing"; member: Member }
  | { state: "failed"; member: Member; reason: string };

/**
 * Everyone in a house kept in an account, with their role, whether they have
 * drawn a version and how many memories they added. The owner can remove a
 * relative after an inline "are you sure".
 */
export function MemberList({ house, locale, memberId, canRemove, onChanged }: MemberListProps) {
  const t = useT();
  const names = useNames(house, locale);
  const [removal, setRemoval] = useState<Removal>({ state: "idle" });
  const [said, setSaid] = useState("");
  const list = useRef<HTMLUListElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);

  const ask = (member: Member) => {
    setSaid("");
    setRemoval({ state: "asking", member });
    window.setTimeout(() => confirmButton.current?.focus(), 0);
  };
  const cancel = (member: Member) => {
    setRemoval({ state: "idle" });
    window.setTimeout(() => list.current?.querySelector<HTMLButtonElement>(`[data-member="${member.id}"]`)?.focus(), 0);
  };
  const remove = async (member: Member) => {
    setRemoval({ state: "removing", member });
    try {
      await removeMember(house.id, member.id);
      setRemoval({ state: "idle" });
      setSaid(t("share.removed", { name: names.member(member.id) }));
      await onChanged();
      // The removed person's row is gone; focus goes back to the list's heading.
      window.setTimeout(() => document.getElementById("members-title")?.focus(), 0);
    } catch (e) {
      setRemoval({ state: "failed", member, reason: errorText(locale, errorReason(e)) });
    }
  };

  const owners = house.members.filter((m) => m.role === "owner");
  const relatives = house.members.filter((m) => m.role !== "owner");

  return (
    <section className={styles.members} aria-labelledby="members-title">
      <h2 id="members-title" className={styles.heading} tabIndex={-1}>{t("share.membersTitle")}</h2>
      <p>{t("share.membersIntro")}</p>
      <ul ref={list} className={styles.list}>
        {[...owners, ...relatives].map((m) => {
          const name = names.member(m.id);
          const drew = house.versions.some((v) => v.memberId === m.id);
          const memories = house.pins.filter((p) => p.memberId === m.id).length;
          const open = removal.state !== "idle" && removal.member.id === m.id;
          return (
            <li key={m.id} className={styles.item}>
              <span className={styles.name}>
                <bdi>{name}</bdi>
                {m.id === memberId ? <span className={styles.meta}> ({t("share.you")})</span> : null}
              </span>
              <span className={styles.meta}>
                {t(m.role === "owner" ? "share.roleOwner" : "share.roleRelative")}
                {" · "}
                {t(drew ? "share.hasVersion" : "share.noVersion")}
                {" · "}
                {t("share.memories", { n: memories })}
              </span>
              {canRemove && m.role !== "owner" && !open ? (
                <div>
                  <button
                    type="button" className="text-button" data-member={m.id}
                    aria-label={t("share.removeLabel", { name })}
                    disabled={removal.state === "removing"}
                    onClick={() => ask(m)}
                  >
                    {t("share.remove")}
                  </button>
                </div>
              ) : null}
              {open ? (
                <div
                  className={styles.confirm}
                  onKeyDown={(e) => {
                    if (e.key === "Escape" && removal.state !== "removing") cancel(m);
                  }}
                >
                  <p><bdi>{t("share.removeAsk", { name })}</bdi></p>
                  <div className={styles.buttons}>
                    <button
                      ref={confirmButton} type="button" className="action"
                      disabled={removal.state === "removing"} onClick={() => void remove(m)}
                    >
                      {removal.state === "removing" ? t("share.removing") : <bdi>{t("share.removeYes", { name })}</bdi>}
                    </button>
                    <button
                      type="button" className="text-button"
                      disabled={removal.state === "removing"} onClick={() => cancel(m)}
                    >
                      {t("share.removeNo")}
                    </button>
                  </div>
                  {removal.state === "failed" ? (
                    <p role="alert" className={styles.error}>
                      <bdi>{t("share.removeFailed", { name, reason: removal.reason })}</bdi>
                    </p>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {relatives.length === 0 ? <p>{t("share.onlyYou")}</p> : null}
      <p role="status" className={styles.meta}>{said}</p>
    </section>
  );
}
