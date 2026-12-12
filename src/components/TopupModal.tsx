import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { CircleDollarSign, X } from "lucide-react";
import { formatMoney, parseAmount, TOPUP_COMMENT_LIMIT } from "../utils";
import { useStore } from "../store";

export function TopupModal({
  onClose,
  inputRef,
}: {
  onClose: () => void;
  /** Поле суммы. Родитель фокусирует его синхронно по тапу,
   *  иначе iOS не покажет клавиатуру сразу. */
  inputRef: RefObject<HTMLInputElement | null>;
}) {
  const { addTopup } = useStore();
  const [value, setValue] = useState("");
  const [comment, setComment] = useState("");

  const viewportRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const layer = viewportRef.current;
    const viewport = window.visualViewport;
    const body = document.body;
    const background = document.getElementById("root");
    const previousInert = background?.inert;
    const savedScroll = window.scrollY;
    const previousBody = {
      position: body.style.position,
      top: body.style.top,
      width: body.style.width,
      overflow: body.style.overflow,
    };

    // Сохраняем видимый участок главной и не даём iOS прокрутить её за формой.
    Object.assign(body.style, {
      position: "fixed", top: `-${savedScroll}px`, width: "100%", overflow: "hidden",
    });
    if (background) background.inert = true;

    const fit = () => {
      if (!layer || !viewport || viewport.height <= 0) return;
      layer.style.setProperty("--topup-viewport-height", `${viewport.height}px`);
      layer.style.setProperty("--topup-viewport-top", `${viewport.offsetTop}px`);
    };
    fit();
    viewport?.addEventListener("resize", fit);
    viewport?.addEventListener("scroll", fit);
    return () => {
      viewport?.removeEventListener("resize", fit);
      viewport?.removeEventListener("scroll", fit);
      if (background) background.inert = previousInert ?? false;
      Object.assign(body.style, previousBody);
      if (window.scrollY !== savedScroll) window.scrollTo(0, savedScroll);
    };
  }, []);

  const close = () => {
    if (document.activeElement instanceof HTMLElement &&
        viewportRef.current?.contains(document.activeElement)) {
      document.activeElement.blur();
    }
    onClose();
  };

  const amount = parseAmount(value);

  const confirm = () => {
    if (!amount) return;
    addTopup(amount, comment);
    close();
  };

  return createPortal(
    <>
      <div aria-hidden="true" onClick={close} className="fixed inset-0 z-50 touch-none bg-ink/40 backdrop-blur-[3px]" />
      <div
        ref={viewportRef}
        className="pointer-events-none fixed inset-x-0 z-[51] flex items-end justify-center"
        style={{ top: "var(--topup-viewport-top, 0px)", height: "var(--topup-viewport-height, 100dvh)" }}
      >
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="topup-title"
          onKeyDown={(e) => { if (e.key === "Escape") close(); }}
          className="pointer-events-auto max-h-full w-full max-w-[430px] touch-pan-y overflow-x-hidden overflow-y-auto overscroll-contain rounded-t-[30px] border-x border-t border-edge bg-card pb-[max(env(safe-area-inset-bottom),12px)]"
        >
          <div className="sticky top-0 z-10 flex min-h-12 items-center justify-between bg-card px-5 pt-1">
            <h2 id="topup-title" className="font-display text-[18px] font-extrabold text-ink">Пополнить баланс</h2>
            <button type="button" aria-label="Закрыть" onClick={close} className="flex h-11 w-11 items-center justify-center rounded-full text-muted active:bg-tint">
              <X size={18} strokeWidth={2.4} />
            </button>
          </div>
          <div className="px-5 pb-1 pt-1">
            <div className="flex justify-center">
              <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-pine/8 text-pine">
                <CircleDollarSign size={21} strokeWidth={1.8} />
              </div>
            </div>

            <div className="mt-2 text-center">
              <span className="micro font-mono text-muted">Сумма в рублях</span>
            </div>

            <div className="mt-1 flex items-baseline justify-center gap-2 py-2">
              <input
                ref={inputRef}
                value={value}
                onChange={(e) => setValue(e.target.value.replace(/[^\d.,]/g, ""))}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                enterKeyHint="done"
                inputMode="decimal"
                placeholder="0"
                aria-label="Сумма пополнения"
                className="w-full max-w-[230px] bg-transparent text-center font-mono text-[42px] font-bold leading-none tracking-tight text-ink outline-none"
              />
              <span className="font-mono text-[24px] font-bold text-pine">₽</span>
            </div>

            <label className="block">
              <span className="text-[13px] font-bold text-ink">Комментарий <span className="font-normal text-muted">(необязательно)</span></span>
              <input
                type="text"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                maxLength={TOPUP_COMMENT_LIMIT}
                placeholder="Например, деньги дал шеф"
                enterKeyHint="done"
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                className="mt-1.5 w-full rounded-xl border border-edge bg-tint px-3 py-3 text-[16px] text-ink outline-none focus:border-pine/50"
              />
            </label>

            <button
              type="button"
              onClick={confirm}
              disabled={!amount}
              className={`mt-4 w-full rounded-2xl py-4 font-display text-[16px] font-extrabold transition active:scale-[0.98] ${
                amount ? "pine-glow bg-pine text-card" : "bg-tint text-muted"
              }`}
            >
              Пополнить{amount ? ` на ${formatMoney(amount)}` : ""}
            </button>
          </div>
        </section>
      </div>
    </>,
    document.body,
  );
}
