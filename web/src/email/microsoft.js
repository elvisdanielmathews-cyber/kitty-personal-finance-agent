// Outlook.com, Hotmail, MSN, Live and Microsoft 365 mail through Microsoft Graph, read-only (Mail.Read).
// Sign-in happens in a Microsoft pop-up; tokens are kept by MSAL in this browser only.
import { PublicClientApplication } from "@azure/msal-browser";
import { config } from "../config.js";
import { SEARCH_TERMS, htmlToText } from "./parser.js";

const SCOPES = ["User.Read", "Mail.Read"];
let appPromise;
function msal() {
  appPromise ??= (async () => {
    const app = new PublicClientApplication({
      auth: { clientId: config.msClientId, authority: "https://login.microsoftonline.com/common", redirectUri: window.location.origin + "/auth-popup.html" },
      cache: { cacheLocation: "localStorage" },
    });
    await app.initialize();
    return app;
  })();
  return appPromise;
}

export async function connectMicrosoft() {
  const app = await msal();
  const r = await app.loginPopup({ scopes: SCOPES, prompt: "select_account" });
  return { provider: "microsoft", address: r.account.username, accountId: r.account.homeAccountId };
}

async function token(acct, silent) {
  const app = await msal();
  const account = app.getAllAccounts().find((a) => a.homeAccountId === acct.accountId || a.username === acct.address);
  try {
    if (!account) throw new Error("no account");
    return (await app.acquireTokenSilent({ scopes: SCOPES, account })).accessToken;
  } catch (e) {
    // Background checks never open a pop-up; the user can scan by hand instead.
    if (silent) throw new Error(`Sign in to ${acct.address} again to keep checking it.`);
    return (await app.acquireTokenPopup({ scopes: SCOPES, loginHint: acct.address })).accessToken;
  }
}

/** Bill-like messages from the last `days` days, across every folder (rules often file bills away from the inbox). */
export async function fetchMicrosoft(acct, days, onProgress, { silent = false } = {}) {
  const access = await token(acct, silent);
  const headers = { Authorization: `Bearer ${access}`, Prefer: 'outlook.body-content-type="text"' };
  // Junk and Deleted Items are skipped.
  const skipFolders = new Set();
  for (const name of ["junkemail", "deleteditems"]) {
    const r = await fetch(`https://graph.microsoft.com/v1.0/me/mailFolders/${name}?$select=id`, { headers }).catch(() => null);
    if (r?.ok) skipFolders.add((await r.json()).id);
  }
  const since = new Date(Date.now() - days * 86400000).toISOString();
  let url = "https://graph.microsoft.com/v1.0/me/messages?" + new URLSearchParams({
    $filter: `receivedDateTime ge ${since}`, $orderby: "receivedDateTime desc", $top: "100",
    $select: "id,subject,from,receivedDateTime,body,isDraft,parentFolderId,inferenceClassification",
  });
  const out = [];
  for (let page = 0; url && page < 12; page++) {
    onProgress?.(`Reading ${acct.address}… (${out.length} found so far)`);
    const r = await fetch(url, { headers });
    if (!r.ok) throw new Error(`Outlook said ${r.status}. Try reconnecting ${acct.address}.`);
    const j = await r.json();
    for (const m of j.value) {
      if (m.isDraft || skipFolders.has(m.parentFolderId)) continue;
      const text = m.body?.contentType === "html" ? htmlToText(m.body.content) : m.body?.content || "";
      const hay = `${m.subject} ${text.slice(0, 2500)}`.toLowerCase();
      if (!SEARCH_TERMS.some((t) => hay.includes(t.toLowerCase()))) continue;
      const f = m.from?.emailAddress;
      out.push({ id: "outlook:" + m.id, from: f ? `${f.name || ""} <${f.address || ""}>` : "", subject: m.subject || "", received: new Date(m.receivedDateTime), text,
        promo: m.inferenceClassification === "other" });
    }
    url = j["@odata.nextLink"];
  }
  return out;
}

export async function disconnectMicrosoft(acct) {
  const app = await msal();
  const account = app.getAllAccounts().find((a) => a.homeAccountId === acct.accountId);
  if (account) await app.clearCache({ account });
}
