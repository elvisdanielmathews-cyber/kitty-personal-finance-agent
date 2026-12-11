// Corrections the user made ("TFPA is insurance, not an appointment"), remembered by sender so future scans
// sort that sender's emails the same way. Kept in this browser and on the Kitty account (no email content).
import { supabase } from "../supabase.js";
import { displayName } from "./parser.js";

const KEY = "kitty.senderRules";
export const senderKey = (s) => (s || "").toLowerCase().replace(/[^a-z0-9]/g, "");

export const loadRules = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };

export async function saveRule(name, rule) {
  const k = senderKey(name);
  if (!k) return;
  const rules = { ...loadRules(), [k]: rule };
  localStorage.setItem(KEY, JSON.stringify(rules));
  if (!supabase) return;
  const { data } = await supabase.auth.getSession();
  if (data.session) await supabase.auth.updateUser({ data: { sender_rules: rules } }).catch(() => {});
}

/** Picks up rules saved on the account (from another device, or before logging out). */
export function adoptRemoteRules(user) {
  const remote = user?.user_metadata?.sender_rules;
  if (remote && typeof remote === "object") localStorage.setItem(KEY, JSON.stringify({ ...loadRules(), ...remote }));
}

/** Applies remembered corrections to freshly found items. */
export function applyRules(items, rules = loadRules()) {
  return items.map((i) => {
    const rule = rules[senderKey(displayName(i.from || ""))] || rules[senderKey(i.name)];
    if (!rule) return i;
    if (rule.kind === "bill" && i.kind !== "bill") {
      return { ...i, kind: "bill", category: rule.category || i.category, startsAt: null, autopay: false, dateGuessed: true };
    }
    if (rule.kind === "bill" && rule.category) return { ...i, category: rule.category };
    return i;
  });
}
