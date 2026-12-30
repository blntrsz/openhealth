import test from "node:test";
import assert from "node:assert/strict";
import { verificationMail } from "../src/verification-mail.js";

test("verification mail keeps exact English and Hungarian templates", () => {
  const code = "012345";
  assert.deepEqual(verificationMail("codes@example.test", "user@example.test", code, "en"), {
    from: "codes@example.test",
    to: "user@example.test",
    subject: "Your OpenHealth verification code",
    text: `Your OpenHealth verification code is ${code}. It expires in 10 minutes. Never share it.`,
  });
  assert.deepEqual(verificationMail("codes@example.test", "user@example.test", code, "hu"), {
    from: "codes@example.test",
    to: "user@example.test",
    subject: "OpenHealth ellenőrző kód",
    text: `Az OpenHealth ellenőrző kódod: ${code}. A kód 10 percig érvényes. Ne oszd meg senkivel.`,
  });
  assert.deepEqual(verificationMail("codes@example.test", "user@example.test", code, "fr"), {
    from: "codes@example.test",
    to: "user@example.test",
    subject: "Your OpenHealth verification code",
    text: `Your OpenHealth verification code is ${code}. It expires in 10 minutes. Never share it.`,
  });
});
