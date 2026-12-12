import type { BytedeskConfig } from "../types";

export function embedPolicyKey(config: BytedeskConfig): string | null {
  const chat = config.chatConfig;
  const type = String(chat?.t ?? "").trim().toUpperCase();
  const otherTypes = ["3", "4", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19", "20",
    "MEMBER", "GROUP", "FEEDBACK", "ASSISTANT", "CHANNEL", "LOCAL", "FRIEND", "TICKET_INTERNAL",
    "KBASE", "KBDOC", "LLM", "UNIFIED", "HISTORY", "WORKFLOW", "QUEUE", "CALLCENTER", "TICKET_EXTERNAL"];
  if (otherTypes.includes(type) || !chat?.sid) {
    return null;
  }
  return JSON.stringify([config.apiUrl || "https://api.weiyuai.cn", type, chat.sid,
    chat.debug === true, chat.draft === true, chat.settingsUid || ""]);
}

export function matchesEmbedDomain(hostname: string, domains: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return domains.split(/[\n,;]+/).some((entry) => {
    const raw = entry.trim().toLowerCase().replace(/\.$/, "");
    const wildcard = raw.startsWith("*.");
    const domain = wildcard ? raw.slice(2) : raw;
    if (!domain || domain.length > 253 ||
        !domain.split(".").every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) {
      return false;
    }
    return wildcard ? host.endsWith(`.${domain}`) && host.length > domain.length + 1 : host === domain;
  });
}

export async function checkEmbedPolicy(config: BytedeskConfig, hostname: string): Promise<boolean> {
  if (!embedPolicyKey(config)) return true;
  const chat = config.chatConfig!;
  const base = (config.apiUrl || "https://api.weiyuai.cn").replace(/\/+$/, "");
  const url = new URL(`${base}/visitor/api/v1/embed-settings`, window.location.href);
  url.searchParams.set("type", chat.t);
  url.searchParams.set("sid", chat.sid);
  if (chat.debug) url.searchParams.set("debug", "true");
  if (chat.draft) url.searchParams.set("draft", "true");
  if (chat.settingsUid) url.searchParams.set("settingsUid", chat.settingsUid);
  const response = await fetch(url.toString());
  if (!response.ok) throw new Error(`Embed settings request failed: ${response.status}`);
  const policy: unknown = await response.json();
  if (!policy || typeof policy !== "object" || !("enabled" in policy) ||
      typeof policy.enabled !== "boolean" || !("domains" in policy) ||
      (policy.domains !== null && typeof policy.domains !== "string")) {
    throw new Error("Invalid embed settings response");
  }
  return !policy.enabled || matchesEmbedDomain(hostname, policy.domains || "");
}
