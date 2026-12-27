// Run with: npm test (builds first). Nothing here touches Chrome, ffmpeg or the speech model: timedWords takes the
// word timings as an argument, so the whole "did the user correct the words?" decision can be checked on its own.
import assert from "node:assert/strict";
import test from "node:test";

import { timedWords } from "../dist/captions.js";

// The words as the speech model heard them, with their timings. The video path is never read when `words` are given.
const heard = (...pairs) => pairs.map(([text, start, end]) => ({ text, start, end }));

const correct = async (words, text, language = "en") =>
  timedWords("unused.mp4", { style: "boxed", position: "bottom", size: "medium", language, words, text });

test("a correction that only changes a capital is kept", async () => {
  const { words, correction } = await correct(heard(["virou", 0, 0.5], ["tudo", 0.5, 1]), "Virou tudo");
  assert.deepEqual(
    words.map((w) => w.text),
    ["Virou", "tudo"],
  );
  assert.equal(correction, "applied");
  // The timing of the word it replaces is kept, that is the whole point of aligning.
  assert.equal(words[0].start, 0);
  assert.equal(words[0].end, 0.5);
});

test("a correction that only changes punctuation inside a word is kept", async () => {
  // The real case: the spoken "Comenta Casa 10" came back as "Comenta. C.A.S.A. 10."
  const { words, correction } = await correct(heard(["Comenta.", 1, 1.4], ["C.A.S.A.", 1.4, 2.2], ["10.", 2.2, 2.6]), "Comenta Casa 10");
  assert.deepEqual(
    words.map((w) => w.text),
    ["Comenta", "Casa", "10"],
  );
  assert.equal(correction, "applied");
  assert.equal(words[1].start, 1.4);
});

test("a correction that splits a run-together word is kept", async () => {
  // Already fixed once: comparing with every space removed made "your iced" equal the misheard "youriced".
  const { words, correction } = await correct(heard(["Try", 0, 0.4], ["youriced", 0.4, 1.2], ["matcha", 1.2, 1.8]), "Try your iced matcha");
  assert.deepEqual(
    words.map((w) => w.text),
    ["Try", "your", "iced", "matcha"],
  );
  assert.equal(correction, "applied");
});

test("text that matches the transcript word for word changes nothing, and says so", async () => {
  const words0 = heard(["Comenta", 1, 1.4], ["Casa", 1.4, 2.2]);
  // Spacing is still ignored: a stray double space or a trailing one is not a correction.
  const { words, correction } = await correct(words0, " Comenta  Casa ");
  assert.deepEqual(words, words0);
  assert.equal(correction, "no_change");
});

test("a line break alone is a correction: it forces a new caption", async () => {
  const { words, correction } = await correct(heard(["Comenta", 1, 1.4], ["Casa", 1.4, 2.2]), "Comenta\nCasa");
  assert.equal(correction, "applied");
  assert.equal(words[1].br, true);
});

test("with no text passed there is nothing to correct", async () => {
  const words0 = heard(["Comenta", 1, 1.4], ["Casa", 1.4, 2.2]);
  const { words, correction } = await timedWords("unused.mp4", { style: "boxed", position: "bottom", size: "medium", language: "en", words: words0 });
  assert.deepEqual(words, words0);
  assert.equal(correction, undefined);
});

test("a language written without spaces ignores spacing but not the words", async () => {
  const jp = heard(["人", 0, 0.3], ["工", 0.3, 0.6], ["知", 0.6, 0.9], ["能", 0.9, 1.2]);
  assert.equal((await correct(jp, " 人工 知能 ", "ja")).correction, "no_change");
  assert.equal((await correct(jp, "人工知性", "ja")).correction, "applied");
});
