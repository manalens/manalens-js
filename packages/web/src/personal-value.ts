// Values that no URL field or campaign field may hold: secrets, emails and
// SteamIDs. A separate file, because attribution-contract.ts and url-privacy.ts
// both use it.

/**
 * An email address inside a text. For `test()` only: the local part is one
 * character, because a `+` there makes the search quadratic on a long text
 * without `@`.
 */
export const emailPattern = /[^\s@/?#&=]@[^\s@/?#&=]+\.[A-Za-z]{2,}/;

const decodeOnce = (value: string): string => { try { return decodeURIComponent(value.replace(/\+/g, ' ')); } catch { return value; } };
/** The value, decoded once and twice (a value can hold an encoded URL or encoded pairs). */
export const decodings = (value: string): string[] => { const once = decodeOnce(value); return [value, once, decodeOnce(once)]; };
export const decode = decodeOnce;

/** Full prefixes only: `sk_winter` is a possible campaign name, `sk_live_` is not. */
const campaignSecret = /^(?:(?:cs|sk|rk)_(?:live|test)_|whsec_|mana_sk_|mana_api_)/i;
/** An individual SteamID64. Not every 17-digit number: ad platforms use IDs of that length as campaign values. */
const steamId64 = /(?:^|\D)7656119\d{10}(?:\D|$)/;

/**
 * True when a campaign value (UTM or `ref`) is an email address, a SteamID or
 * a secret key. The rules are narrower than looksLikeSecret(), which also
 * refuses long random text and 17-digit numbers: real campaign names and ad IDs
 * have those forms.
 */
export function isPersonalCampaign(raw: string): boolean {
  return decodings(raw).some(form => {
    const value = form.trim();
    return campaignSecret.test(value) || emailPattern.test(value) || steamId64.test(value);
  });
}
