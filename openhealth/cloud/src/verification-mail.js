import { labels } from "./labels.js";

export function verificationMail(from, to, code, language) {
  const text = labels[language === "hu" ? "hu" : "en"];
  return {
    from,
    to,
    subject: text.cloud_mail_subject,
    text: text.cloud_mail_text.replaceAll("{code}", String(code)),
  };
}
