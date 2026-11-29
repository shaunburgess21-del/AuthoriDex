/**
 * After a tour closes, the click that dismissed it can be followed by a
 * second click on whatever is now underneath. This catches that click
 * before it can land on a vote control.
 */

export const TOUR_CLICK_SHIELD_MS = 400;

export const TOUR_CLICK_SHIELD_EVENTS = [
  "pointerdown",
  "pointerup",
  "click",
  "auxclick",
  "dblclick",
] as const;

export interface TourClickShieldHost {
  addEventListener(type: string, listener: (event: Event) => void, capture: boolean): void;
  removeEventListener(type: string, listener: (event: Event) => void, capture: boolean): void;
  createShield(): { remove(): void };
  setTimeout(fn: () => void, ms: number): number;
  clearTimeout(id: number): void;
}

/** Install the guard and return a function that removes it early. */
export function armTourClickShieldOn(host: TourClickShieldHost, ms = TOUR_CLICK_SHIELD_MS): () => void {
  let removed = false;
  const shield = host.createShield();
  const stop = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  for (const type of TOUR_CLICK_SHIELD_EVENTS) {
    host.addEventListener(type, stop, true);
  }
  const timer = host.setTimeout(() => {
    disarm();
  }, ms);
  function disarm() {
    if (removed) return;
    removed = true;
    host.clearTimeout(timer);
    for (const type of TOUR_CLICK_SHIELD_EVENTS) {
      host.removeEventListener(type, stop, true);
    }
    shield.remove();
  }
  return disarm;
}

let disarmCurrent: (() => void) | null = null;

export function armTourClickShield(ms = TOUR_CLICK_SHIELD_MS): void {
  if (typeof document === "undefined") return;
  disarmCurrent?.();
  const host: TourClickShieldHost = {
    addEventListener: (type, listener, capture) => {
      document.addEventListener(type, listener, capture);
    },
    removeEventListener: (type, listener, capture) => {
      document.removeEventListener(type, listener, capture);
    },
    createShield: () => {
      const node = document.createElement("div");
      node.setAttribute("data-tour-click-shield", "");
      node.setAttribute("aria-hidden", "true");
      node.style.position = "fixed";
      node.style.inset = "0";
      node.style.zIndex = "200";
      node.style.background = "transparent";
      document.body.appendChild(node);
      return {
        remove: () => {
          node.remove();
        },
      };
    },
    setTimeout: (fn, delay) => window.setTimeout(fn, delay),
    clearTimeout: (id) => window.clearTimeout(id),
  };
  disarmCurrent = armTourClickShieldOn(host, ms);
}
