export function verificationMail(from, to, code) {
  return {
    from,
    to,
    subject: "Your OpenHealth verification code",
    text: `Your OpenHealth verification code is ${code}. It expires in 10 minutes. Never share it.`,
  };
}
