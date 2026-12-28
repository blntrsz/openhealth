export function verificationMail(from, to, code, language) {
  return {
    from,
    to,
    subject: language === "hu" ? "OpenHealth ellenőrző kód" : "Your OpenHealth verification code",
    text: language === "hu"
      ? `Az OpenHealth ellenőrző kódod: ${code}. A kód 10 percig érvényes. Ne oszd meg senkivel.`
      : `Your OpenHealth verification code is ${code}. It expires in 10 minutes. Never share it.`,
  };
}
