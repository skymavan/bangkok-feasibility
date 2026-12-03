/** Scrolls the panel to a section by id, opening it first if it is folded away. */
export function jumpTo(id: string): void {
  const target = document.getElementById(id);
  if (!target) return;
  const details = target.querySelector("details");
  if (details && !details.open) details.open = true;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
}

export const SECTION_ID = {
  road: "road",
  limits: "limits",
  concepts: "concepts",
  rules: "rules",
} as const;
