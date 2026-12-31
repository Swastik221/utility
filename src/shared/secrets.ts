/** True for copied text that looks like a password, key or card, so the clipboard history can skip it. */
export const looksSecret = (text: string): boolean => {
  const s = text.trim()
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(s)) return true
  if (/\b(?:sk|pk|rk)[-_](?:live|test|ant|proj)?[-_]?[A-Za-z0-9_-]{16,}|\bgh[pousr]_[A-Za-z0-9]{20,}|\bgithub_pat_\w{20,}|\bAKIA[0-9A-Z]{16}\b|\bxox[abprs]-[\w-]{10,}|\bAIza[\w-]{30,}|\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{5,}/.test(s)) return true
  const digits = s.replace(/[ -]/g, '')
  if (/^\d{13,19}$/.test(digits) && luhn(digits)) return true
  // One unbroken word mixing cases, digits and symbols is far more often a password than prose.
  if (/^\S{10,64}$/.test(s) && !/^(?:https?:|www\.|[\w.+-]+@|[./~#])/.test(s)) {
    const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter(r => r.test(s)).length
    if (kinds === 4 && !/[(){}[\];]|=>|::|\.\w+$/.test(s)) return true
  }
  return false
}
const luhn = (d: string): boolean => {
  let sum = 0
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i])
    if (i % 2) { n *= 2; if (n > 9) n -= 9 }
    sum += n
  }
  return sum % 10 === 0
}
