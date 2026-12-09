"use client";

import { driver, type DriveStep } from "driver.js";
import "driver.js/dist/driver.css";

/**
 * Tour guiado (09/12/2026, Driver.js): escurece a tela, destaca o elemento real e mostra um balão com Próximo/Voltar.
 * Passo sem `el` aparece no meio da tela. Passo cujo elemento não está visível (outra área, outro tamanho de tela)
 * é pulado sozinho, então o mesmo roteiro serve para computador e celular.
 */
export type TourStep = { el?: string | (() => Element | null | undefined); title: string; text: string };

const visible = (e: Element | null | undefined): e is HTMLElement => !!e && (e as HTMLElement).getClientRects().length > 0;

function pick(el: TourStep["el"]): HTMLElement | null {
  if (!el) return null;
  if (typeof el === "function") {
    const e = el();
    return visible(e) ? e : null;
  }
  return ([...document.querySelectorAll(el)].find(visible) as HTMLElement | undefined) ?? null;
}

const CSS = [
  ".driver-popover.intell-tour{border-radius:18px;padding:18px 18px 14px;max-width:340px;font-family:inherit;box-shadow:0 12px 40px rgba(0,0,0,.25)}",
  ".intell-tour .driver-popover-title{font-size:16px;font-weight:700;font-family:inherit}",
  ".intell-tour .driver-popover-description{font-size:14px;line-height:1.5;color:#3a3a3c;font-family:inherit}",
  ".intell-tour .driver-popover-description a{color:#1d4ed8;font-weight:600;text-decoration:underline}",
  ".intell-tour .driver-popover-footer button{border-radius:999px;padding:6px 14px;font-size:13px;text-shadow:none;border:1px solid #d2d2d7;font-family:inherit}",
  ".intell-tour .driver-popover-next-btn{background:#14161a;color:#fff;border-color:#14161a}",
  ".intell-tour .driver-popover-progress-text{font-size:12px;color:#8e8e93}",
].join("");

export function runTour(steps: TourStep[], onDone?: () => void) {
  if (!document.getElementById("intell-tour-css")) {
    const s = document.createElement("style");
    s.id = "intell-tour-css";
    s.textContent = CSS;
    document.head.appendChild(s);
  }
  const list: DriveStep[] = [];
  for (const s of steps) {
    const popover = { title: s.title, description: s.text };
    if (!s.el) {
      list.push({ popover });
      continue;
    }
    const e = pick(s.el);
    if (e) list.push({ element: e, popover });
  }
  if (!list.length) return;
  const d = driver({
    steps: list,
    showProgress: true,
    progressText: "{{current}} de {{total}}",
    nextBtnText: "Próximo →",
    prevBtnText: "← Voltar",
    doneBtnText: "Concluir",
    popoverClass: "intell-tour",
    overlayOpacity: 0.55,
    stagePadding: 6,
    stageRadius: 14,
    allowClose: true,
    smoothScroll: true,
    onDestroyed: () => onDone?.(),
  });
  d.drive();
}

/** Começa só quando não há janela aberta na frente (ex.: escolher a loja); desiste de esperar depois de ~25 s. */
export function whenNoDialog(cb: () => void, tries = 30) {
  const open = [...document.querySelectorAll('[role="dialog"], dialog[open]')].some(visible);
  if (!open || tries <= 0) return cb();
  window.setTimeout(() => whenNoDialog(cb, tries - 1), 800);
}
