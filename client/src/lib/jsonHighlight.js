/**
 * Splits JSON-like text into tokens for syntax highlighting. The tokens always join back to the
 * exact input, so highlighting never changes what is shown or copied. Text that is not valid JSON
 * (for example truncated evidence) is still tokenised on a best-effort basis.
 */
const TOKEN =
  /("(?:[^"\\\n]|\\.)*"?)(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b|([{}[\],])/g;

export function tokenizeJson(text) {
  const tokens = [];
  let last = 0;
  for (const match of text.matchAll(TOKEN)) {
    if (match.index > last) tokens.push({ type: "plain", text: text.slice(last, match.index) });
    const [whole, string, colon, number, literal, punct] = match;
    if (string !== undefined) {
      tokens.push({ type: colon ? "key" : "string", text: string });
      if (colon) tokens.push({ type: "punct", text: colon });
    } else if (number !== undefined) {
      tokens.push({ type: "number", text: number });
    } else if (literal !== undefined) {
      tokens.push({ type: "literal", text: literal });
    } else if (punct !== undefined) {
      tokens.push({ type: "punct", text: punct });
    } else {
      tokens.push({ type: "plain", text: whole });
    }
    last = match.index + whole.length;
  }
  if (last < text.length) tokens.push({ type: "plain", text: text.slice(last) });
  return tokens;
}

/** Pretty-prints JSON text. Returns the input unchanged when it does not parse. */
export function prettyJson(text) {
  try {
    const parsed = JSON.parse(text);
    return { text: JSON.stringify(parsed, null, 2), parsed, ok: true };
  } catch {
    return { text, parsed: undefined, ok: false };
  }
}
