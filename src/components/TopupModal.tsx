import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Delete, X } from "lucide-react";
import { formatMoney, parseAmount, TOPUP_COMMENT_LIMIT } from "../utils";
import { useStore } from "../store";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "⌫"];

function applyKey(value: string, key: string): string {
  if (key === "⌫") return value.slice(0, -1);
  if (key === ",") return value.includes(",") ? value : (value || "0") + ",";
  if (!/^\d$/.test(key)) return value;
  const [whole, fraction] = value.split(",");
  if (fraction !== undefined ? fraction.length >= 2 : whole.length >= 12) return value;
  return value === "0" ? key : value + key;
}

export function TopupModal({ onClose }: { onClose: () => void }) {
  const { addTopup } = useStore();
  const [value, setValue] = useState("");
  const [comment, setComment] = useState("");
  const [editingComment, setEditingComment] = useState(false);
  const dialogRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const body = document.body;
    const background = document.getElementById("root");
    const previousInert = background?.inert;
    const previousFocus = document.activeElement;
    const savedScroll = window.scrollY;
    const previousBody = {
      position: body.style.position,
      top: body.style.top,
      width: body.style.width,
      overflow: body.style.overflow,
    };

    Object.assign(body.style, {
      position: "fixed", top: `-${savedScroll}px`, width: "100%", overflow: "hidden",
    });
    if (background) background.inert = true;
    // Focus the dialog for accessibility, not any editable field.
    dialogRef.current?.focus({ preventScroll: true });

    return () => {
      if (background) background.inert = previousInert ?? false;
      Object.assign(body.style, previousBody);
      if (previousFocus instanceof HTMLElement && background?.contains(previousFocus)) {
        previousFocus.focus({ preventScroll: true });
      }
      if (window.scrollY !== savedScroll) window.scrollTo(0, savedScroll);
    };
  }, []);

  const amount = parseAmount(value.replace(/,$/, ""));
  const display = (value || "0").replace(/\B(?=(\d{3})+(?:,|$))/g, "\u202f");

  const confirm = () => {
    if (!amount) return;
    addTopup(amount, comment);
    onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-[51] overflow-hidden bg-paper">
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="topup-title"
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.key === "Escape") { onClose(); return; }
          if (e.target instanceof HTMLInputElement || e.altKey || e.ctrlKey || e.metaKey) return;
          const key = e.key === "Backspace" ? "⌫" : e.key === "." ? "," : e.key;
          if (!KEYS.includes(key)) return;
          e.preventDefault();
          setValue((old) => applyKey(old, key));
        }}
        className="mx-auto h-full w-full max-w-[430px] touch-pan-y overflow-x-hidden overflow-y-auto overscroll-contain px-5 pb-[max(env(safe-area-inset-bottom),16px)] pt-[max(env(safe-area-inset-top),8px)] outline-none"
      >
        <div className="flex min-h-12 items-center justify-between gap-2">
          <h2 id="topup-title" className="font-display text-[20px] font-extrabold text-ink">Пополнить баланс</h2>
          <button type="button" aria-label="Закрыть" onClick={onClose} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted active:bg-tint">
            <X size={20} strokeWidth={2.4} />
          </button>
        </div>

        <div className="my-3 rounded-2xl border border-edge bg-card px-3 py-3 text-center">
          <span className="micro font-mono text-muted">Сумма в рублях</span>
          <output aria-label="Сумма пополнения" className="mt-1 block break-words font-mono text-[clamp(23px,7vw,34px)] font-bold leading-tight tracking-tight text-ink">
            {display} <span className="text-pine">₽</span>
          </output>
        </div>

        <label className="block">
          <span className="text-[13px] font-bold text-ink">Комментарий <span className="font-normal text-muted">(необязательно)</span></span>
          <input
            type="text"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            onFocus={() => setEditingComment(true)}
            onBlur={() => setEditingComment(false)}
            maxLength={TOPUP_COMMENT_LIMIT}
            placeholder="Например, деньги дал шеф"
            enterKeyHint="done"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) e.currentTarget.blur();
            }}
            className="mt-1 w-full rounded-xl border border-edge bg-card px-3 py-2.5 text-[16px] text-ink outline-none focus:border-pine/50"
          />
        </label>

        {!editingComment && (
          <div className="mt-3 grid grid-cols-3 gap-1.5" role="group" aria-label="Цифровая клавиатура">
            {KEYS.map((key) => (
              <button
                key={key}
                type="button"
                aria-label={key === "⌫" ? "Удалить последнюю цифру" : undefined}
                onClick={() => setValue((old) => applyKey(old, key))}
                className="flex min-h-11 items-center justify-center rounded-xl border border-edge bg-card font-mono text-[20px] font-bold text-ink active:bg-tint"
              >
                {key === "⌫" ? <Delete size={19} aria-hidden="true" /> : key}
              </button>
            ))}
          </div>
        )}

        {!editingComment && (
          <button
            type="button"
            onClick={confirm}
            disabled={!amount}
            className={`mt-3 w-full rounded-2xl py-3.5 font-display text-[16px] font-extrabold active:scale-[0.98] ${
              amount ? "pine-glow bg-pine text-card" : "bg-tint text-muted"
            }`}
          >
            Пополнить{amount ? ` на ${formatMoney(amount)}` : ""}
          </button>
        )}
      </section>
    </div>,
    document.body,
  );
}
