import { tokenizeJson } from "../lib/jsonHighlight.js";

/** Renders JSON-like text with token colours. Plain text stays as bare text nodes. */
export function JsonText({ text }) {
  return tokenizeJson(text).map((token, index) =>
    token.type === "plain" ? (
      token.text
    ) : (
      <span key={index} className={`tok-${token.type}`}>
        {token.text}
      </span>
    ),
  );
}
