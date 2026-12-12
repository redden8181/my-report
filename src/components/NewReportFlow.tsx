import { useMemo, useState } from "react";
import { Check, FileUp, RotateCw } from "lucide-react";
import { useStore } from "../store";
import type { Report } from "../types";
import { fmtDayMonth, fmtTime, formatMoney, reportTitle, summarizePeriod } from "../utils";
import { Sheet } from "./ui";

export function NewReportFlow({
  open,
  onClose,
  report,
  onShare,
  sharing,
  onFinish,
}: {
  open: boolean;
  onClose: () => void;
  report: Report | null;
  onShare: () => Promise<boolean>;
  sharing: boolean;
  onFinish: () => void;
}) {
  const { updateTransaction } = useStore();
  const [shared, setShared] = useState(false);
  const { activity } = useMemo(() => summarizePeriod(report?.transactions ?? []), [report]);
  const missing = activity.filter((t) => t.type === "expense" && !t.hasReceipt);
  const missingCount = missing.length;

  if (!open || !report) return null;

  const share = async () => {
    if (await onShare()) setShared(true);
  };

  return (
    <Sheet open={open} onClose={onClose} title="Закрыть период">
      <div className="space-y-4 px-5 pb-2 pt-2">
        <div className="rounded-2xl border border-edge bg-tint p-4 text-[13px] leading-relaxed text-muted">
          <div className="font-bold text-ink">{reportTitle(report.startDate, report.endDate)}</div>
          <div>Операций: {activity.length}</div>
          {report.finalBalance !== 0 && (
            <div className="mt-1">
              {report.finalBalance < 0 ? "Долг" : "Остаток"}{" "}
              <strong className={report.finalBalance < 0 ? "text-burn" : "text-pine"}>
                {formatMoney(Math.abs(report.finalBalance))}
              </strong>{" "}
              перейдёт в новый период.
            </div>
          )}
        </div>

        <section aria-label="Расходы без чека">
          <p aria-live="polite" className="font-display text-[15px] font-extrabold text-ink">
            {missingCount ? `Без чека: ${missingCount}` : "Нет расходов без чека"}
          </p>
          {missingCount > 0 && (
            <>
              <p className="mb-2 mt-1 text-[13px] text-muted">
                Отметь найденные чеки. Остальные расходы можно оставить без чека.
              </p>
              <ul className="divide-y divide-edge rounded-2xl border border-edge">
                {missing.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-2 px-3 py-2">
                    <div className="min-w-0">
                      <div className="break-words text-[14px] font-bold text-ink">{t.category}</div>
                      <div className="text-[12px] text-muted">
                        {fmtDayMonth(t.date)} · {fmtTime(t.date)} · {formatMoney(t.amount)}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={`Чек есть: ${t.category}, ${formatMoney(t.amount)}`}
                      onClick={() => updateTransaction(t.id, { hasReceipt: true })}
                      className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-pine/8 px-3 text-[13px] font-bold text-pine active:bg-pine/15"
                    >
                      <Check size={16} strokeWidth={2.8} /> Чек есть
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <div className="space-y-2">
          <button
            type="button"
            onClick={share}
            disabled={sharing}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-pine/30 bg-card py-3.5 text-[15px] font-extrabold text-pine active:scale-[0.98] disabled:opacity-50"
          >
            <FileUp size={18} strokeWidth={2.6} />
            {sharing ? "Формирую файл…" : shared ? "Скачать Excel ещё раз" : "Скачать Excel"}
          </button>
          <button
            type="button"
            onClick={onFinish}
            disabled={sharing || activity.length === 0}
            className="pine-glow flex w-full items-center justify-center gap-2 rounded-2xl bg-pine py-4 font-display text-[15px] font-extrabold text-card active:scale-[0.98] disabled:opacity-50"
          >
            <RotateCw size={17} strokeWidth={2.6} /> Закрыть и начать новый
          </button>
          <p className="text-center text-[12px] text-muted">
            Закрытый отчёт можно скачать из архива.
          </p>
        </div>
      </div>
    </Sheet>
  );
}
