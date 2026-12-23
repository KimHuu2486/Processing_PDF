import { ArrowRight, ShieldCheck } from "lucide-react";

import { useI18n } from "../platform/i18n";
import { tools } from "../platform/registry";

export function HomePage() {
  const { t, localized } = useI18n();
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <section className="max-w-4xl">
        <div className="inline-flex min-h-9 items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-800">
          <ShieldCheck className="size-4" aria-hidden="true" />
          {t("core.home.badge")}
        </div>
        <h1 className="mt-5 text-balance text-4xl font-bold text-slate-950 sm:text-5xl">
          {t("core.home.title")}
        </h1>
        <p className="mt-4 max-w-3xl text-pretty text-lg leading-8 text-slate-600">
          {t("core.home.intro")}
        </p>
      </section>

      <section className="mt-10" aria-labelledby="tools-title">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2
              id="tools-title"
              className="text-balance text-2xl font-bold text-slate-950"
            >
              {t("core.home.tools")}
            </h2>
            <p className="mt-1 text-pretty text-sm text-slate-600">
              {t("core.home.tools-hint")}
            </p>
          </div>
          <span className="tabular-nums text-sm font-medium text-slate-500">
            {t("core.home.count", { count: tools.length })}
          </span>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {tools.map((tool) => (
            <a
              key={tool.id}
              href={`#/${tool.id}`}
              className="group flex min-h-56 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-brand-300 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
            >
              <span className="flex size-12 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                <tool.icon className="size-6" aria-hidden="true" />
              </span>
              <h3 className="mt-5 text-balance text-xl font-bold text-slate-950">
                {localized(tool.title)}
              </h3>
              <p className="mt-2 flex-1 text-pretty text-sm leading-6 text-slate-600">
                {localized(tool.description)}
              </p>
              <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-brand-700 group-hover:text-brand-800">
                {t("core.home.open")}
                <ArrowRight className="size-4" aria-hidden="true" />
              </span>
            </a>
          ))}
        </div>
      </section>

      <section className="mt-12 grid gap-4 rounded-2xl border border-slate-200 bg-white p-6 sm:grid-cols-3 sm:p-8">
        <div>
          <p className="font-bold text-slate-950">{t("core.home.no-upload")}</p>
          <p className="mt-1 text-pretty text-sm leading-6 text-slate-600">
            {t("core.home.no-upload-text")}
          </p>
        </div>
        <div>
          <p className="font-bold text-slate-950">{t("core.home.no-account")}</p>
          <p className="mt-1 text-pretty text-sm leading-6 text-slate-600">
            {t("core.home.no-account-text")}
          </p>
        </div>
        <div>
          <p className="font-bold text-slate-950">{t("core.home.no-cost")}</p>
          <p className="mt-1 text-pretty text-sm leading-6 text-slate-600">
            {t("core.home.no-cost-text")}
          </p>
        </div>
      </section>
    </div>
  );
}
