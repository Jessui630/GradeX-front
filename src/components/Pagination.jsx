import { Icon } from './Icon'

export function Pagination({
  ariaLabel,
  pagina,
  totalPaginas,
  total,
  sustantivo,
  onAnterior,
  onSiguiente,
  compact = false,
}) {
  const detalle = typeof total === 'number' && sustantivo
    ? ` · ${total} ${sustantivo}`
    : ''

  return (
    <nav
      aria-label={ariaLabel}
      className={`pagination${compact ? ' pagination-compact' : ''}`}
    >
      <button
        aria-label="Anterior"
        className="button button-secondary pagination-arrow"
        disabled={pagina <= 1}
        onClick={onAnterior}
        title="Anterior"
        type="button"
      >
        <Icon name="chevron-left" size={18} />
      </button>
      <span>
        Página {pagina} de {totalPaginas}
        {detalle}
      </span>
      <button
        aria-label="Siguiente"
        className="button button-secondary pagination-arrow"
        disabled={pagina >= totalPaginas}
        onClick={onSiguiente}
        title="Siguiente"
        type="button"
      >
        <Icon name="chevron-right" size={18} />
      </button>
    </nav>
  )
}
