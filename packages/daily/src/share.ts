export interface ShareInput {
  /** Game title, e.g. "Closer". */
  title: string;
  /** Puzzle number, e.g. 12 gives "Closer #12". */
  number?: number;
  /** Short score, e.g. "4/6" or "1,240 km". */
  score?: string;
  /** Emoji grid or line, spoiler-free. */
  grid?: string;
  url?: string;
}

/** Spoiler-free share text: a title line, an optional grid, then the link. */
export function shareText({ title, number, score, grid, url }: ShareInput): string {
  const head = [title + (number !== undefined ? ` #${number}` : ""), score].filter(Boolean).join(" ");
  return [head, grid, url].filter((line) => line !== undefined && line !== "").join("\n");
}

/** Copy to the clipboard. Returns false when the browser refuses. Never throws. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers and some iframes: fall back to a hidden textarea.
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

export type ShareOutcome = "shared" | "copied" | "failed";

/**
 * On phones, open the native share sheet; everywhere else, copy to the clipboard.
 * If the share sheet is cancelled or fails, it falls back to copying.
 */
export async function share(text: string): Promise<ShareOutcome> {
  try {
    const touch = globalThis.matchMedia?.("(pointer: coarse)").matches ?? false;
    if (touch && typeof navigator.share === "function") {
      await navigator.share({ text });
      return "shared";
    }
  } catch {
    // Cancelled or blocked: copy instead.
  }
  return (await copyText(text)) ? "copied" : "failed";
}
