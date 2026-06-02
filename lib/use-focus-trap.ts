"use client";

import { useEffect, useRef } from "react";

/**
 * Lightweight focus trap pro modály / overlay komponenty.
 *
 * Když je `open = true`:
 *   1. Zapamatuje si aktuálně focusovaný prvek (trigger).
 *   2. Přesune focus na `initialFocus` ref, nebo na první focusable prvek uvnitř `containerRef`.
 *   3. Chytá Tab / Shift+Tab, cykluje focus uvnitř kontejneru.
 *   4. Escape volá `onClose` (pokud je definováno).
 *
 * Když se `open` změní zpět na false:
 *   - Vrátí focus na původní trigger, pokud je ve stromu (inert/disabled se přeskočí).
 *
 * Vědomě nepřidáváme `inert` na zbytek stránky — modály používají `fixed inset-0`
 * overlay, která přebírá klikání. Focus trap řeší pouze klávesnici.
 */
export function useFocusTrap<T extends HTMLElement>(
  containerRef: React.RefObject<T | null>,
  open: boolean,
  onClose?: () => void,
  initialFocus?: React.RefObject<HTMLElement | null>,
) {
  // Pamatujeme si trigger element, abychom na něj vrátili focus po zavření.
  const triggerRef = useRef<HTMLElement | null>(null);

  // `onClose` drží volající typicky jako inline closure (`() => setOpen(false)`),
  // takže má NOVOU identitu každý render. Kdyby byl v deps efektu, efekt by se
  // cleanup+rerun při KAŽDÉM renderu — a jeho cleanup volá `trigger.focus()`,
  // čímž při psaní do inputu (každý keystroke = render) přesune focus z inputu
  // na trigger a o frame později zpět → ZTRÁTA ZNAKŮ (audit 2026-05-29: search
  // "rtx" → "r"). Držíme onClose v refu, z deps ho vyřadíme → efekt běží jen
  // na změnu open, ne na každý render.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;

    // Uložíme si trigger (aktuální activeElement) — pokud dokument focus nemá, zůstane null.
    const prev = document.activeElement as HTMLElement | null;
    triggerRef.current = prev && prev !== document.body ? prev : null;

    const container = containerRef.current;
    if (!container) return;

    // Umožní programový focus (když prvek nemá tabindex) — nevadí to a pomáhá to ARIA.
    if (!container.hasAttribute("tabindex")) {
      container.setAttribute("tabindex", "-1");
    }

    // Initial focus: explicitní ref > první focusable uvnitř > kontejner
    const focusables = () => getFocusableElements(container);
    const first = initialFocus?.current ?? focusables()[0] ?? container;
    // requestAnimationFrame — počkáme, až bude modál v DOMu viditelný (animace, mount)
    const raf = requestAnimationFrame(() => first.focus());

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && onCloseRef.current) {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab") return;

      const items = focusables();
      if (items.length === 0) {
        e.preventDefault();
        container!.focus();
        return;
      }

      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (e.shiftKey) {
        if (active === firstEl || !container!.contains(active)) {
          e.preventDefault();
          lastEl.focus();
        }
      } else {
        if (active === lastEl || !container!.contains(active)) {
          e.preventDefault();
          firstEl.focus();
        }
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKeyDown);
      // Vrátit focus triggru — jen pokud je stále v DOM a focusable
      const trigger = triggerRef.current;
      if (trigger && document.body.contains(trigger)) {
        try {
          trigger.focus();
        } catch {
          // ignore — některé elementy nemusí jít zafokusovat
        }
      }
      triggerRef.current = null;
    };
    // `onClose` ZÁMĚRNĚ není v deps (drženo v onCloseRef) — viz komentář výše.
    // containerRef/initialFocus jsou stabilní ref objekty, identita se nemění.
  }, [open, containerRef, initialFocus]);
}

/** Vrátí focusable prvky uvnitř kontejneru v pořadí tabulátoru. */
function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const selector = [
    "a[href]",
    "area[href]",
    "button:not([disabled])",
    "input:not([disabled]):not([type='hidden'])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "[tabindex]:not([tabindex='-1'])",
    "[contenteditable='true']",
  ].join(",");

  return Array.from(container.querySelectorAll<HTMLElement>(selector)).filter(
    (el) => !el.hasAttribute("disabled") && !el.getAttribute("aria-hidden") && isVisible(el),
  );
}

function isVisible(el: HTMLElement): boolean {
  // offsetParent je null pro display:none; rect.width/height = 0 pro visibility:hidden elementy
  if (el.offsetParent === null && getComputedStyle(el).position !== "fixed") return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}
