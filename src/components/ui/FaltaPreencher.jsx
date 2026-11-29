// Aviso padrão dos formulários: diz O QUE falta para o botão Salvar liberar (em vez de deixar o botão apagado sem explicação).
// itens: [[o que falta, está ok?], …]. Some sozinho quando tudo está preenchido.
export default function FaltaPreencher({ itens }) {
  const faltam = itens.filter(([, ok]) => !ok).map(([rotulo]) => rotulo)
  if (!faltam.length) return <div className="falta-preencher" aria-live="polite" />
  return <div className="falta-preencher falta" role="status" aria-live="polite">Para salvar, falta: <b>{faltam.join(', ')}</b>.</div>
}
