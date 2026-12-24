import test from "node:test";
import assert from "node:assert/strict";
import { richAnswers } from "../../../../lib/answer-links.mjs";

test("blank references hide only the paragraph or bullet containing them", () => {
  const html =
    "<p>Keep</p><p>Remove <strong>{{a:one}}</strong></p><ul><li>Keep<ul><li>{{a:one}}</li></ul></li><li><p>{{b:two}}</p></li></ul>";
  assert.equal(
    richAnswers(html, () => "  "),
    "<p>Keep</p><ul><li>Keep</li></ul>",
  );
});

test("answer text stays literal, including markup, line breaks and apparent links", () => {
  const out = richAnswers("<p>{{a:one}} {{b:two}}</p>", (section, key) =>
    section === "a" && key === "one" ? '"<&>"\n\n{{a:one}}' : "word",
  );
  assert.match(out, /&quot;&lt;&amp;&gt;&quot;\n\n\{\{a:one\}\}/);
  assert.match(out, />word<\/span>/);
  assert.equal(
    richAnswers("<p>{{a:one}}</p>", () => undefined),
    "",
  );
});
