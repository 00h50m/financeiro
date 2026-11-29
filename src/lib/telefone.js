// Telefone de WhatsApp (Brasil): guarda só os dígitos, com o código do país (55). Aceita "(11) 91234-5678", "11912345678", "+55 11 91234-5678".
// Devolve null se não parecer um número brasileiro válido (DDD + 8 ou 9 dígitos).
export function normalizarTelefone(txt) {
  const bruto = String(txt ?? '').trim()
  let d = bruto.replace(/\D/g, '')
  if (!d) return null
  if (bruto.startsWith('+') && !d.startsWith('55')) return null // código de outro país
  if (d.startsWith('0055')) d = d.slice(4)
  else if (d.startsWith('00')) return null
  if (d.length === 10 || d.length === 11) d = `55${d}`
  if (!/^55\d{10,11}$/.test(d)) return null
  const ddd = Number(d.slice(2, 4))
  if (ddd < 11 || ddd > 99) return null
  return d
}

// "5511912345678" -> "(11) 91234-5678"
export function formatarTelefone(digitos) {
  const d = String(digitos ?? '').replace(/^55/, '')
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return String(digitos ?? '')
}
