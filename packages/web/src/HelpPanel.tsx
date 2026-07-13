import { useEffect, useMemo, useState } from "react";
import { BookOpenText } from "@phosphor-icons/react";
import { getHelpSections } from "./helpContent";
import { useLocale, useT } from "./LocaleContext";

export function HelpPanel() {
  const t = useT();
  const { locale } = useLocale();
  const sections = useMemo(() => getHelpSections(locale), [locale]);
  const [activeId, setActiveId] = useState(sections[0]?.id ?? "overview");

  useEffect(() => {
    if (!sections.some((s) => s.id === activeId)) {
      setActiveId(sections[0]?.id ?? "overview");
    }
  }, [sections, activeId]);

  const active = sections.find((s) => s.id === activeId) ?? sections[0];

  return (
    <div className="help-panel">
      <div className="organize-header">
        <div>
          <h2>{t.helpTitle}</h2>
          <p className="muted">{t.helpSubtitle}</p>
        </div>
        <BookOpenText
          size={28}
          weight="regular"
          aria-hidden
          className="help-hero-icon"
        />
      </div>

      <div className="help-layout">
        <nav className="help-nav" aria-label={t.helpTitle}>
          {sections.map((section) => (
            <button
              key={section.id}
              type="button"
              className={
                section.id === active?.id
                  ? "help-nav-item active"
                  : "help-nav-item"
              }
              onClick={() => setActiveId(section.id)}
            >
              {section.title}
            </button>
          ))}
        </nav>

        {active && (
          <article
            className="help-content"
            aria-labelledby={`help-${active.id}`}
          >
            <h3 id={`help-${active.id}`}>{active.title}</h3>
            {active.paragraphs.map((p, i) => (
              <p key={`${active.id}-p-${i}`}>{p}</p>
            ))}
            {active.bullets && active.bullets.length > 0 && (
              <ul>
                {active.bullets.map((b, i) => (
                  <li key={`${active.id}-b-${i}`}>{b}</li>
                ))}
              </ul>
            )}
            {active.table && (
              <table className="help-table">
                <thead>
                  <tr>
                    <th>{active.table.headers[0]}</th>
                    <th>{active.table.headers[1]}</th>
                  </tr>
                </thead>
                <tbody>
                  {active.table.rows.map(([a, b], i) => (
                    <tr key={`${active.id}-r-${i}`}>
                      <td>{a}</td>
                      <td>{b}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </article>
        )}
      </div>
    </div>
  );
}
