import "@ship/daily/theme.css";
import "./style.css";
import { addDays, config, configureApi, dayKey, ping, readJson, releaseUrl, writeJson, type Release } from "@ship/daily";
import releasesJson from "./releases.json";
import { render } from "./render";

/**
 * Unlisted releases (private stream tools, experiments) show in a "Private" section only in
 * browsers where the hub was opened once with ?private=1. ?private=0 hides them again.
 * This hides them from visitors; it is not access control.
 */
const PRIVATE_KEY = "ship:hub:private";
const params = new URLSearchParams(location.search);
if (params.has("private")) {
  writeJson(PRIVATE_KEY, params.get("private") === "1");
  // Drop the switch from the address bar so it doesn't end up in a shared link.
  params.delete("private");
  history.replaceState(null, "", `${location.pathname}${params.size ? `?${params}` : ""}${location.hash}`);
}

configureApi({ apiUrl: config.apiUrl, game: "hub" });
void ping("play");

// The list is already in the page (see render.ts). Draw it again with what only the browser knows:
// which releases are new today, and whether this visitor sees the private ones.
document.querySelector<HTMLElement>("#app")!.innerHTML = render({
  name: config.name,
  releases: releasesJson as Release[],
  link: (r) => r.url ?? releaseUrl(r.slug),
  isNew: (r) => r.launched >= addDays(dayKey(), -3),
  showPrivate: readJson<boolean>(PRIVATE_KEY, false),
});
