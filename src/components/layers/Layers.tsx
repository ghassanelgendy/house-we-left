"use client";

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { isolate, listNames, useNames } from "@/components/house/names";
import type { Localize, PanelProps } from "@/components/house/names";
import { useT } from "@/components/i18n/LocaleProvider";
import { PlanView } from "@/components/plan/PlanView";
import type { LayerVisibility, RoomTone } from "@/components/plan/PlanView";
import { adoptChoices } from "@/lib/plan/adopt";
import { memberColor } from "@/lib/plan/colors";
import { agreement, alignedVersions, mostContested, roomSpatialSummary, stances } from "@/lib/plan/diff";
import type { House, Locale, Plan, Room } from "@/lib/plan/types";
import { LayerLegend } from "./LayerLegend";
import { Questions } from "./Questions";
import styles from "./Layers.module.css";

export interface LayersProps {
  house: House;
  locale: Locale;
  localize?: Localize;
  /** Rendered at the top of the reading column (title, tabs). */
  children?: ReactNode;
  panel?: PanelProps;
  /** The member this visitor acts as, if any; used to say "only you" when theirs is the only version. */
  memberId?: string | null;
  /** Saves my version with a room taken from someone else's; absent when this visitor cannot edit. */
  onAdopt?: (plan: Plan) => Promise<void>;
}

/** An outline sits this far inside its room, clear of the front plan's walls (grid units). */
const INSET = 0.14;
/** Each further outline of the very same rectangle steps in by this much, so all stay visible. */
const STEP = 0.17;

function sameRect(a: Room, b: Room): boolean {
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
}

function agreeKey(agree: number, total: number): string {
  if (agree <= 0) return "layers.agree0";
  if (agree === total && total > 1) return "layers.agreeAll";
  if (agree === 1) return "layers.agree1";
  if (agree === 2) return "layers.agree2";
  return agree <= 10 ? "layers.agreeFew" : "layers.agreeMany";
}

/** Every relative's version of the house, one over another, and where they agree. */
export function Layers({ house, locale, localize, children, panel, memberId, onAdopt }: LayersProps) {
  const t = useT();
  const names = useNames(house, locale, localize);
  const versions = useMemo(() => alignedVersions(house, true), [house]);
  const plans = useMemo(() => versions.map((v) => v.plan), [versions]);

  const [frontId, setFrontId] = useState<string | null>(() => {
    const owners = new Set(house.members.filter((m) => m.role === "owner").map((m) => m.id));
    return (versions.find((v) => owners.has(v.memberId)) ?? versions[0])?.memberId ?? null;
  });
  const [visibility, setVisibility] = useState<Record<string, LayerVisibility>>({});
  const visOf = (id: string): LayerVisibility => (id === frontId ? "full" : (visibility[id] ?? "full"));
  const [selectedKey, setSelectedKey] = useState<string | null>(() => mostContested(plans));

  const front = versions.find((v) => v.memberId === frontId) ?? null;

  /**
   * What goes on the stage besides the front plan. A room someone else drew
   * in the very same place adds nothing, so it is left out; a room drawn
   * elsewhere becomes an outline in that person's colour; a room the front
   * plan lacks is drawn dashed with its name, so it can still be tapped.
   */
  const { ghost, extraRooms, missing } = useMemo(() => {
    const ghost: { plan: Plan; color: string; label: string; visibility: "full" | "ghost" }[] = [];
    const extraRooms: { room: Room; color: string }[] = [];
    const missing: string[] = [];
    if (!front) return { ghost, extraRooms, missing };
    const frontRooms = new Map(front.plan.rooms.map((r) => [r.key, r]));
    for (const v of versions) {
      for (const r of v.plan.rooms) if (!frontRooms.has(r.key) && !missing.includes(r.key)) missing.push(r.key);
    }
    const drawn: Room[] = [];
    for (const v of versions) {
      const vis = visibility[v.memberId] ?? "full";
      if (v === front || vis === "hidden") continue;
      const color = memberColor(house, v.memberId);
      const rooms: Room[] = [];
      for (const room of v.plan.rooms) {
        const mine = frontRooms.get(room.key);
        if (mine && sameRect(mine, room)) continue;
        if (!mine && !extraRooms.some((e) => e.room.key === room.key)) {
          extraRooms.push({ room, color });
          drawn.push(room);
          continue;
        }
        const d = INSET + STEP * drawn.filter((other) => other.key === room.key && sameRect(other, room)).length;
        drawn.push(room);
        if (room.w - d * 2 <= 0 || room.h - d * 2 <= 0) continue;
        rooms.push({ ...room, x: room.x + d, y: room.y + d, w: room.w - d * 2, h: room.h - d * 2 });
      }
      ghost.push({
        plan: { rooms, openings: [] },
        color,
        label: t("layers.ghostLabel", { name: names.member(v.memberId) }),
        visibility: vis === "ghost" ? "ghost" : "full",
      });
    }
    return { ghost, extraRooms, missing };
  }, [front, versions, visibility, house, names, t]);

  const bringFront = (id: string) => {
    setFrontId(id);
    setVisibility((prev) => ({ ...prev, [id]: "full" }));
  };

  const toggle = (id: string) =>
    setVisibility((prev) => {
      const cur = prev[id] ?? "full";
      const next: LayerVisibility = cur === "full" ? "ghost" : cur === "ghost" ? "hidden" : "full";
      return { ...prev, [id]: next };
    });

  const shadeOthers = () => {
    const others = versions.filter((v) => v.memberId !== frontId);
    const allShaded = others.length > 0 && others.every((v) => (visibility[v.memberId] ?? "full") === "ghost");
    const next: Record<string, LayerVisibility> = {};
    for (const v of others) next[v.memberId] = allShaded ? "full" : "ghost";
    setVisibility(next);
  };

  const isolatePair = (otherId: string) => {
    if (!frontId) return;
    const alreadyIsolated =
      visOf(otherId) !== "hidden" &&
      versions.every((v) => v.memberId === frontId || v.memberId === otherId || visOf(v.memberId) === "hidden");
    if (alreadyIsolated) {
      setVisibility({});
    } else {
      const next: Record<string, LayerVisibility> = {};
      for (const v of versions) {
        if (v.memberId !== frontId && v.memberId !== otherId) next[v.memberId] = "hidden";
      }
      setVisibility(next);
    }
  };

  const visiblePlans = useMemo(
    () => versions.filter((v) => v.memberId === frontId || (visibility[v.memberId] ?? "full") !== "hidden").map((v) => v.plan),
    [versions, frontId, visibility],
  );
  const summary = useMemo(
    () => (selectedKey !== null ? roomSpatialSummary(visiblePlans, selectedKey) : null),
    [visiblePlans, selectedKey],
  );
  const roomTones = useMemo(() => {
    const map = new Map<string, RoomTone>();
    if (!front || visiblePlans.length < 2) return map;
    for (const room of front.plan.rooms) {
      const s = roomSpatialSummary(visiblePlans, room.key);
      if (s.drawnCount <= 1) map.set(room.key, "solo");
      else if (s.differCount === 0 && s.centreSpread === 0 && s.missingCount === 0) map.set(room.key, "agreed");
      else map.set(room.key, "contested");
    }
    return map;
  }, [front, visiblePlans]);

  const selected = selectedKey !== null ? agreement(plans, selectedKey) : null;
  const stand = selectedKey !== null ? stances(plans, selectedKey) : [];
  const who = (stance: (typeof stand)[number]) =>
    versions.filter((_, i) => stand[i] === stance).map((v) => names.member(v.memberId));
  const holders = [...who("agrees"), ...who("differs")];
  const frontName = front ? names.member(front.memberId) : "";

  /** What each relative who drew the chosen room offers my version of it. */
  const mine = memberId ? house.versions.find((v) => v.memberId === memberId) : undefined;
  const offers = useMemo(() => {
    if (!onAdopt || !mine || selectedKey === null) return [];
    return house.versions
      .filter((v) => v.memberId !== mine.memberId)
      .flatMap((v) => adoptChoices(mine.plan, v.plan, selectedKey).map((c) => ({ memberId: v.memberId, ...c })));
  }, [onAdopt, mine, selectedKey, house.versions]);
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState(false);
  const take = async (o: (typeof offers)[number]) => {
    if (!onAdopt || !o.result.ok) return;
    setBusy(true);
    try {
      await onAdopt(o.result.plan);
      setSaid(t(o.part === "furniture" ? "layers.takenFurniture" : "layers.taken", { room: names.roomByKey(o.into), name: names.member(o.memberId) }));
    } catch {
      setSaid(t("layers.takeFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="split">
      <div className="split-stage">
        {front ? (
          <PlanView
            plan={front.plan}
            ghost={ghost}
            ghostAbove
            extraRooms={extraRooms}
            outline={
              selected?.reference && holders.length > 1
                ? { rect: selected.reference, label: t("layers.outlineLabel") }
                : null
            }
            selectedKey={selectedKey}
            roomTone={(key) => roomTones.get(key)}
            onRoomTap={setSelectedKey}
            locale={locale}
            roomLabel={names.room}
          />
        ) : null}
      </div>

      <div className="split-column">
        {children}
        <div className={styles.panel} {...panel}>
          {!front ? (
            <p>{t("walk.noPlan")}</p>
          ) : versions.length === 1 ? (
            <section className={styles.block}>
              <h2 className={styles.heading}>{t("layers.title")}</h2>
              <p>
                {front.memberId === memberId
                  ? t("common.layersAlone")
                  : t("common.layersAloneOther", { name: isolate(frontName) })}
              </p>
            </section>
          ) : (
            <>
              <section className={styles.block}>
                <h2 className={styles.heading}>{t("layers.title")}</h2>
                <p>{t("layers.intro", { name: isolate(frontName) })}</p>
                <LayerLegend
                  house={house}
                  memberIds={versions.map((v) => v.memberId)}
                  frontId={frontId}
                  visibility={visibility}
                  onFront={bringFront}
                  onToggle={toggle}
                  onIsolatePair={isolatePair}
                  onShadeOthers={shadeOthers}
                  onShowAll={() => setVisibility({})}
                  memberName={names.member}
                />
                {visiblePlans.length >= 2 ? (
                  <p className={styles.toneLegend}>
                    <span className={styles.toneItem}>
                      <span className={`${styles.toneSwatch} ${styles.toneAgreed}`} aria-hidden="true" />
                      {t("layers.toneAgreed")}
                    </span>
                    <span className={styles.toneItem}>
                      <span className={`${styles.toneSwatch} ${styles.toneContested}`} aria-hidden="true" />
                      {t("layers.toneContested")}
                    </span>
                    <span className={styles.toneItem}>
                      <span className={`${styles.toneSwatch} ${styles.toneSolo}`} aria-hidden="true" />
                      {t("layers.toneSolo")}
                    </span>
                  </p>
                ) : null}
                {missing.length > 0 ? (
                  <p className={styles.missing}>
                    <span>{t("layers.notInFront", { name: isolate(frontName) })}</span>
                    {missing.map((key) => (
                      <button
                        key={key}
                        type="button"
                        className="text-button"
                        aria-pressed={key === selectedKey}
                        onClick={() => setSelectedKey(key)}
                      >
                        <bdi>{names.roomByKey(key)}</bdi>
                      </button>
                    ))}
                  </p>
                ) : null}
              </section>

              <section className={styles.room} aria-live="polite">
                {selectedKey === null || !selected ? (
                  <p>{t("layers.pickRoom")}</p>
                ) : (
                  <>
                    <h2 className={styles.heading} dir="auto">{names.roomByKey(selectedKey)}</h2>
                    {holders.length === 1 ? (
                      <p className={styles.count}>{t("layers.only", { name: isolate(holders[0] as string) })}</p>
                    ) : (
                      <>
                        <p className={styles.count}>
                          {t(agreeKey(selected.agree, selected.total), {
                            agree: selected.agree,
                            total: selected.total,
                            room: isolate(names.roomByKey(selectedKey)),
                          })}
                        </p>
                        {summary && summary.visibleCount >= 2 && summary.drawnCount >= 1 ? (
                          <p className={styles.summary}>
                            {summary.drawnCount < 2
                              ? t("layers.summarySingle", { visible: summary.visibleCount, drawn: summary.drawnCount })
                              : summary.centreSpread === 0 && summary.differCount === 0
                                ? t("layers.summaryAligned", { visible: summary.visibleCount })
                                : t("layers.summarySpread", {
                                    visible: summary.visibleCount,
                                    differ: summary.differCount,
                                    spread: summary.centreSpread,
                                  })}
                          </p>
                        ) : null}
                        {selected.reference ? <p className={styles.hint}>{t("layers.outlineHint")}</p> : null}
                        {(["agrees", "differs", "absent"] as const).map((stance) => {
                          const people = who(stance);
                          if (people.length === 0) return null;
                          const key = stance === "agrees" ? "layers.here" : stance === "differs" ? "layers.elsewhere" : "layers.absent";
                          return <p key={stance}>{t(key, { names: listNames(locale, people) })}</p>;
                        })}
                        {offers.length > 0 ? (
                          <div className={styles.take}>
                            {offers.map((o) => {
                              const blocked = o.result.ok ? null : t(`build.othersWhy_${o.result.why}`);
                              return (
                                <p key={`${o.memberId}-${o.part}`}>
                                  <button
                                    type="button" className="text-button" disabled={busy}
                                    aria-disabled={blocked ? true : undefined}
                                    onClick={() => (blocked ? setSaid(blocked) : void take(o))}
                                  >
                                    <bdi>
                                      {t(o.part === "furniture" ? "build.othersFurnitureItem" : o.add ? "build.othersAddItem" : "build.othersUseItem", {
                                        room: names.roomByKey(o.into), name: names.member(o.memberId),
                                      })}
                                    </bdi>
                                  </button>
                                </p>
                              );
                            })}
                          </div>
                        ) : null}
                        <p role="status" className={styles.hint}>{said}</p>
                      </>
                    )}
                  </>
                )}
              </section>

              <Questions
                house={house}
                locale={locale}
                names={names.overrides}
                onPick={setSelectedKey}
                roomName={names.roomByKey}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
