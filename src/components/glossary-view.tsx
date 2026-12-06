"use client";

import { useMemo, useState } from "react";
import { t, type Lang } from "@/lib/i18n";
import { IconSearch } from "./icons";
import { RichText } from "./rich-text";

export interface GTerm {
  id: string;
  branch: string;
  term: string;
  alt: string;
  def: string;
  /** HTML формулы (рендер на сервере); def — для поиска */
  defHtml: string;
  confuse: string[];
}

const norm = (s: string) => s.toLowerCase().replace(/ё/g, "е");

export function GlossaryView({ terms, branches, lang }: { terms: GTerm[]; branches: { id: string; name: string }[]; lang: Lang }) {
  const [q, setQ] = useState("");
  const [branch, setBranch] = useState("all");
  const [highlight, setHighlight] = useState<string | null>(null);
  const byId = useMemo(() => new Map(terms.map((x) => [x.id, x])), [terms]);

  const list = useMemo(() => {
    const nq = norm(q.trim());
    return terms
      .filter((x) => branch === "all" || x.branch === branch)
      .filter((x) => !nq || norm(x.term).includes(nq) || norm(x.alt).includes(nq) || norm(x.def).includes(nq))
      .sort((a, b) => a.term.localeCompare(b.term, lang === "kz" ? "kk" : "ru"));
  }, [terms, branch, q, lang]);

  function jump(id: string) {
    setBranch("all");
    setQ("");
    setHighlight(id);
    requestAnimationFrame(() => document.getElementById(`term-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
    setTimeout(() => setHighlight(null), 1600);
  }

  return (
    <div className="mt-4">
      <label className="relative block">
        <span className="sr-only">{t(lang, "glossarySearch")}</span>
        <IconSearch className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t(lang, "glossarySearch")}
          className="h-12 w-full rounded-xl border border-rule bg-sheet pr-4 pl-11 text-base text-ink placeholder:text-muted"
        />
      </label>

      <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
        {[{ id: "all", name: t(lang, "glossaryAll") }, ...branches].map((b) => (
          <button
            key={b.id}
            onClick={() => setBranch(b.id)}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium ${
              branch === b.id ? "border-law bg-law-tint text-law" : "border-rule bg-sheet text-ink-soft"
            }`}
          >
            {b.name}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <p className="mt-6 text-ink-soft">{t(lang, "glossaryEmpty")}</p>
      ) : (
        <dl className="mt-4 space-y-3">
          {list.map((x) => (
            <div
              key={x.id}
              id={`term-${x.id}`}
              className={`card scroll-mt-24 p-4 transition-[box-shadow] duration-500 ${highlight === x.id ? "ring-2 ring-law" : ""}`}
            >
              <dt className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-serif text-lg font-semibold">{x.term}</span>
                {/* Второй язык — мельче и тусклее основного; цвет --muted держит контраст AA */}
                {x.alt !== x.term && <span className="text-xs font-normal text-muted">{x.alt}</span>}
              </dt>
              <dd>
                <RichText as="div" html={x.defHtml} className="mt-1.5 block leading-relaxed text-ink-soft" />
              </dd>
              {x.confuse.length > 0 && (
                <dd className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium text-bad">{t(lang, "confuseWith")}:</span>
                  {x.confuse.map((c) => (
                    <button
                      key={c}
                      onClick={() => jump(c)}
                      className="rounded-full bg-law-tint px-2.5 py-1 font-medium text-law hover:underline"
                    >
                      {byId.get(c)?.term}
                    </button>
                  ))}
                </dd>
              )}
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
