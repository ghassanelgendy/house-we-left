import type { CSSProperties } from "react";
import Link from "next/link";
import { LanguageSwitch } from "@/components/i18n/LocaleProvider";
import { PlanView } from "@/components/plan/PlanView";
import { bounds } from "@/lib/geometry/rect";
import { translate } from "@/lib/i18n";
import type { Locale, Room } from "@/lib/plan/types";
import { landingData, roomName } from "./data";
import { Motion } from "./Motion";
import { Stage } from "./Stage";
import styles from "./landing.module.css";

/** Marks the page as scripted before first paint, so nothing is hidden when script is off. */
const FLAG = "document.currentScript.parentElement.setAttribute('data-js','')";

/** Width over height of the drawing `PlanView` makes for these rooms. */
function aspect(rooms: Room[]): string {
  const box = bounds(rooms);
  return `${Math.max(box.w, 2) + 1.9} / ${Math.max(box.h, 2) + 1.9}`;
}

/** Square architectural house mark from the Stitch masthead. */
function BrandMark() {
  return (
    <span className={styles.brandMark} aria-hidden="true">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square">
        <path d="M3 10.5L12 3l9 7.5V21H3V10.5z" />
        <path d="M9 21v-7h6v7" />
        <path d="M12 3v4" />
      </svg>
    </span>
  );
}

/** Shallow teeth along the top and bottom of the menu sheet. */
function zigzag(teeth: number, depth: number): string {
  const top: string[] = [];
  const bottom: string[] = [];
  for (let i = 0; i <= teeth * 2; i++) {
    const x = `${((i / (teeth * 2)) * 100).toFixed(3)}%`;
    top.push(`${x} ${i % 2 === 0 ? `${depth}px` : "0px"}`);
    bottom.push(`${x} ${i % 2 === 0 ? `calc(100% - ${depth}px)` : "100%"}`);
  }
  return `polygon(${[...top, ...bottom.reverse()].join(", ")})`;
}

const order = (i: number) => ({ "--i": i }) as CSSProperties;

export function LandingPage({ locale }: { locale: Locale }) {
  const t = (key: string, vars?: Record<string, string | number>) => translate(locale, `landing.${key}`, vars);
  const data = landingData(locale);
  const { kitchen, door } = data;

  const steps = [
    { state: 1, title: t("step1"), body: t("step1Body") },
    { state: 2, title: t("step2"), body: t("step2Body") },
    { state: 3, title: t("step3"), body: t("step3Body") },
  ];
  const groups = [1, 2, 3].map((g) => ({
    name: t(`g${g}`),
    rows: [1, 2, 3].map((r) => ({
      name: t(`g${g}r${r}`),
      value: t(`g${g}r${r}v`),
      note: t(`g${g}r${r}d`),
    })),
  }));

  return (
    <div className={styles.page} data-landing suppressHydrationWarning>
      <script dangerouslySetInnerHTML={{ __html: FLAG }} />
      <Motion />

      <header className={styles.masthead}>
        <div className="tile-strip" aria-hidden="true" />
        <div className={styles.mastheadBar}>
          <Link href="/" className={styles.brand}>
            <BrandMark />
            <span className={styles.brandText}>
              <span className={styles.wordmark}>{t("wordmark")}</span>
              <span className={styles.wordmarkSub}>
                {locale === "ar" ? "أرشيف الذاكرة العائلية" : "MEMORY ARCHIVE · SHARED PLAN"}
              </span>
            </span>
          </Link>
          <div className={styles.mastheadActions}>
            <Link className={`action-ghost ${styles.mastheadBtn}`} href="/join">
              {t("footJoinCode")}
            </Link>
            <Link className={`action ${styles.mastheadBtn}`} href="/sign-in">
              {t("ctaLogin")}
            </Link>
            <LanguageSwitch />
          </div>
        </div>
        <div className={styles.scrollProgress} data-scroll-progress aria-hidden="true" />
      </header>

      <main className={styles.main}>
        <section className={styles.hero} data-stage-state="0" aria-labelledby="title">
          <span className={`${styles.corner} ${styles.cornerTL}`} aria-hidden="true" />
          <span className={`${styles.corner} ${styles.cornerTR}`} aria-hidden="true" />
          <span className={`${styles.corner} ${styles.cornerBL}`} aria-hidden="true" />
          <span className={`${styles.corner} ${styles.cornerBR}`} aria-hidden="true" />

          <div className={styles.heroText}>
            <div className={`stamp-badge ${styles.heroStamp} ${styles.load}`} data-hero-load style={order(0)}>
              <span className={styles.stampDot} aria-hidden="true" />
              <span>{locale === "ar" ? "دفتر ميداني · مخطط عائلي مشترك" : "FIELD JOURNAL · SHARED FLOOR PLAN"}</span>
            </div>
            <h1 id="title" className={styles.h1}>
              <span className={styles.line}>
                <span data-hero-line style={order(0)}>{t("h1a")}</span>
              </span>{" "}
              <span className={styles.line}>
                <span data-hero-line style={order(1)}>{t("h1b")}</span>
              </span>
            </h1>
            <p className={`${styles.lead} ${styles.load}`} data-hero-load style={order(3)}>
              {t("lead")}
            </p>
            <div className={`${styles.heroCtas} ${styles.load}`} data-hero-load style={order(4)}>
              <Link className={`action ${styles.ctaPrimary}`} href="/build">
                {t("ctaCreate")}
              </Link>
              <Link className={`action-secondary ${styles.ctaSecondary}`} href="/join">
                {t("ctaJoin")}
              </Link>
              <Link className={`action-ghost ${styles.ctaLogin}`} href="/sign-in">
                {t("ctaLogin")}
              </Link>
            </div>
            <p className={`${styles.demoRow} ${styles.load}`} data-hero-load style={order(5)}>
              <Link className={styles.demoLink} href="/demo">
                {t("action")} →
              </Link>
            </p>
          </div>
          <div className={`${styles.heroFoot} ${styles.load}`} data-hero-load style={order(6)}>
            <div className={styles.heroLegend} aria-hidden="true">
              <span className={styles.legendChip}>
                <i className={styles.swatchFern} />
                {locale === "ar" ? "غرفة متفق عليها" : "Consensus room"}
              </span>
              <span className={styles.legendChip}>
                <i className={styles.swatchTerracotta} />
                {locale === "ar" ? "جدار مختلف عليه" : "Contested wall"}
              </span>
              <span className={styles.legendChip}>
                <i className={styles.swatchAmber} />
                {locale === "ar" ? "دبوس صوت وصورة" : "Voice & photo pin"}
              </span>
            </div>
            <nav className={styles.heroNav} aria-label={t("navLabel")}>
              <a className={styles.link} href="#how">
                {t("navHow")}
              </a>
              <a className={styles.link} href="#keep">
                {t("navKeep")}
              </a>
              <Link className={styles.link} href="/demo">
                {t("footDemo")}
              </Link>
            </nav>
          </div>
        </section>

        <Stage data={data.stage} />

        <section id="how" className={styles.how} aria-labelledby="how-title">
          <h2 id="how-title" className={styles.howTitle} data-reveal>
            {t("howTitle")}
          </h2>
          <ol className={styles.steps}>
            {steps.map((step) => (
              <li key={step.state} className={styles.step} data-stage-state={step.state}>
                <h3 className={styles.statement} data-reveal style={order(0)}>
                  {step.title}
                </h3>
                <p className={styles.support} data-reveal style={order(1)}>
                  {step.body}
                </p>
                {step.state === 2 ? (
                  <div className={styles.agree}>
                    <p className={styles.agreeLine} data-reveal style={order(0)}>
                      <strong className={styles.figure}>{t("agreeFigure", { agree: kitchen.agree, total: kitchen.total })}</strong>{" "}
                      <span>{t("agreeRest")}</span>
                    </p>
                    <div className={styles.kitchens} data-reveal data-reveal-plan style={order(1)}>
                      <div className={styles.kitchenPlan} data-ui style={{ aspectRatio: aspect([...kitchen.plan.rooms, ...kitchen.ghosts.flatMap((g) => g.plan.rooms)]) }}>
                        <PlanView
                          plan={kitchen.plan}
                          ghost={kitchen.ghosts}
                          locale={locale}
                          roomLabel={(room) => roomName(locale, room)}
                        />
                      </div>
                      <div className={styles.sides}>
                        {[kitchen.left, kitchen.right].map((side, i) => (
                          <ul key={i} className={styles.people}>
                            {side.map((p) => (
                              <li key={p.name}>
                                <i style={{ background: p.color }} />
                                {p.name}
                              </li>
                            ))}
                          </ul>
                        ))}
                      </div>
                    </div>
                    <p className={styles.support} data-reveal style={order(2)}>
                      {t("agreeBody", { names: kitchen.others })}
                    </p>
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
        </section>

        <section className={styles.show} data-stage-state="3" data-parallax-show aria-labelledby="show-title">
          {/* First in reading order; the grid lays it across both halves. */}
          <h2 id="show-title" className={styles.showTitle}>
            <span className={styles.showA} data-parallax-split="a">{t("showA")}</span>{" "}
            <span className={styles.showB} data-parallax-split="b">{t("showB")}</span>
          </h2>
          <figure className={styles.said} aria-label={t("showInputLabel")}>
            <blockquote className={styles.saidAr} lang="ar" dir="rtl" data-reveal style={order(0)}>
              {data.description.ar}
            </blockquote>
            <p className={styles.saidEn} lang="en" dir="ltr" data-reveal style={order(1)}>
              {data.description.en}
            </p>
            <figcaption className={styles.saidBy} data-reveal style={order(2)}>
              {t("showCaption")}
            </figcaption>
          </figure>
          <div className={styles.drawn}>
            <div
              className={styles.drawnPlan}
              data-ui
              data-reveal
              data-reveal-plan
              style={{ aspectRatio: aspect(data.drawn.rooms) }}
              role="group"
              aria-label={t("showOutputLabel")}
            >
              <PlanView plan={data.drawn} locale={locale} roomLabel={(room) => data.drawnNames[room.key] ?? room.name} />
            </div>
            <p className={styles.note} data-reveal style={order(1)}>
              {t("showNote")}
            </p>
          </div>
        </section>

        <section id="keep" className={styles.keep} data-stage-state="3" aria-labelledby="keep-title">
          <div className={styles.sheet} data-parallax-sheet style={{ clipPath: zigzag(22, 9) }}>
            <h2 id="keep-title" className={styles.h2} data-reveal>
              {t("keepTitle")}
            </h2>
            {groups.map((group) => (
              <table key={group.name} className={styles.menu} role="table">
                <caption className={styles.group} data-reveal>
                  {group.name}
                </caption>
                <tbody role="rowgroup">
                  {group.rows.map((row, i) => (
                    <tr key={row.name} className={styles.row} role="row" data-reveal style={order(i)}>
                      <th scope="row" role="rowheader" className={styles.name}>
                        {row.name}
                      </th>
                      <td role="presentation" className={styles.leader} aria-hidden="true" />
                      <td role="cell" className={styles.value}>
                        {row.value}
                      </td>
                      <td role="cell" className={styles.rowNote}>
                        {row.note}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}
          </div>
        </section>

        <section className={styles.letter} data-stage-state="3" aria-labelledby="letter-title">
          <h2 id="letter-title" className={styles.hidden}>
            {t("letterTitle")}
          </h2>
          <p data-reveal style={order(0)}>
            {t("letter1")}
          </p>
          <p data-reveal style={order(1)}>
            {t("letter2a")}
            <mark className={styles.mark}>{t("letter2mark")}</mark>
          </p>
          <p data-reveal style={order(2)}>
            {t("letter3")}
          </p>
          <p className={styles.sign} data-reveal style={order(3)}>
            {t("letterSign")}
          </p>
          <p className={styles.small} data-reveal style={order(4)}>
            {t("letterNote")}
          </p>
        </section>

        <section className={styles.close} aria-labelledby="close-title">
          <div className={styles.closeText}>
            <h2 id="close-title" className={styles.closeTitle} data-reveal>
              <span>{t("closeA")}</span> <span>{t("closeB")}</span>
            </h2>
            <p className={styles.closeBody} data-reveal style={order(1)}>
              {t("closeBody")}
            </p>
            <p data-reveal style={order(1)}>
              <Link className="text-button" href="/build">
                {t("closeBuild")}
              </Link>
            </p>
          </div>
          <div className={styles.card} data-ui data-reveal data-reveal-card style={order(2)} aria-label={t("closeCardLabel")} role="group">
            <p className={styles.cardHead}>
              <strong>{t("closeCardTitle")}</strong>
              <span>{t("closeCardStep", { total: door.total })}</span>
            </p>
            <div className={styles.cardPlan}>
              <PlanView
                plan={door.plan}
                selectedKey={door.hallKey}
                marker={door.marker}
                locale={locale}
                roomLabel={(room) => roomName(locale, room)}
              />
            </div>
            <p className={styles.cardRoom}>{door.hallName}</p>
            {door.memory ? (
              <>
                <p className={styles.byline}>
                  <i style={{ background: door.memory.color }} />
                  {door.memory.author}
                </p>
                <p className={styles.cardCaption} lang={data.stage.textLang}>
                  {door.memory.text}
                </p>
              </>
            ) : null}
            <Link className={`action ${styles.cardAction}`} href="/demo">
              {t("closeAction")}
            </Link>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className="tile-strip" aria-hidden="true" />
        <div className={styles.footLine}>
          <p>{t("footWhat")}</p>
          <nav className={styles.footNav} aria-label={t("footLabel")}>
            <Link className={styles.link} href="/demo">
              {t("footDemo")}
            </Link>
            <Link className={styles.link} href="/build">
              {t("footBuild")}
            </Link>
            <Link className={styles.link} href="/join">
              {t("footJoinCode")}
            </Link>
            <Link className={styles.link} href="/sign-in">
              {t("footSignIn")}
            </Link>
            <Link className={styles.link} href="/privacy">
              {t("footPrivacy")}
            </Link>
            <LanguageSwitch />
          </nav>
          <p className={styles.footRight}>{t("footRight")}</p>
        </div>
      </footer>
    </div>
  );
}
