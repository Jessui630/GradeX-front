import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Icon } from './Icon'

export function SearchableSelect({
  id,
  label,
  value,
  onChange,
  options,
  placeholder = 'Buscar y seleccionar',
  emptyMessage = 'Sin resultados',
  loading = false,
  disabled = false,
  required = false,
  error,
  hint,
  clearLabel = 'Limpiar selección',
}) {
  const listboxId = useId()
  const [abierto, setAbierto] = useState(false)
  const [consulta, setConsulta] = useState('')
  const [activo, setActivo] = useState(0)
  const contenedorRef = useRef(null)
  const inputRef = useRef(null)

  const seleccionada = options.find((opcion) => String(opcion.value) === String(value))
  const filtradas = useMemo(() => {
    const texto = consulta.trim().toLocaleLowerCase('es-MX')
    if (!texto) return options
    return options.filter((opcion) =>
      `${opcion.label} ${opcion.description ?? ''}`
        .toLocaleLowerCase('es-MX')
        .includes(texto),
    )
  }, [consulta, options])

  useEffect(() => {
    if (!abierto) return undefined
    function cerrar(evento) {
      if (!contenedorRef.current?.contains(evento.target)) setAbierto(false)
    }
    document.addEventListener('pointerdown', cerrar)
    return () => document.removeEventListener('pointerdown', cerrar)
  }, [abierto])

  function abrir() {
    if (disabled) return
    setAbierto(true)
    setConsulta('')
    setActivo(0)
    window.setTimeout(() => inputRef.current?.focus(), 0)
  }

  function elegir(opcion) {
    onChange(String(opcion.value))
    setAbierto(false)
    setConsulta('')
  }

  function limpiar(evento) {
    evento.stopPropagation()
    onChange('')
    setConsulta('')
    inputRef.current?.focus()
  }

  function teclado(evento) {
    if (!abierto && (evento.key === 'ArrowDown' || evento.key === 'Enter')) {
      evento.preventDefault()
      abrir()
      return
    }
    if (evento.key === 'Escape') {
      setAbierto(false)
      return
    }
    if (evento.key === 'ArrowDown') {
      evento.preventDefault()
      setActivo((actual) => Math.min(actual + 1, Math.max(0, filtradas.length - 1)))
    } else if (evento.key === 'ArrowUp') {
      evento.preventDefault()
      setActivo((actual) => Math.max(0, actual - 1))
    } else if (evento.key === 'Enter' && filtradas[activo]) {
      evento.preventDefault()
      elegir(filtradas[activo])
    }
  }

  const textoVisible = abierto ? consulta : seleccionada?.label ?? ''
  const descripcionVisible = !abierto ? seleccionada?.description : null

  return (
    <div className={`field searchable-select${abierto ? ' is-open' : ''}`} ref={contenedorRef}>
      <label htmlFor={id}>
        {label}{required ? ' *' : ''}
      </label>
      <select
        className="native-select-fallback"
        disabled={disabled}
        id={id}
        onChange={(evento) => onChange(evento.target.value)}
        tabIndex={-1}
        value={value}
      >
        <option value="">Sin selección</option>
        {options.map((opcion) => (
          <option key={opcion.value} value={opcion.value}>{opcion.label}</option>
        ))}
      </select>
      <div
        aria-controls={listboxId}
        aria-expanded={abierto}
        aria-haspopup="listbox"
        className={`searchable-select-control${error ? ' has-error' : ''}${disabled ? ' is-disabled' : ''}`}
        onClick={abrir}
        role="combobox"
      >
        <Icon name="search" size={16} />
        <input
          aria-autocomplete="list"
          aria-invalid={Boolean(error)}
          aria-label="Filtrar opciones"
          aria-required={required}
          autoComplete="off"
          disabled={disabled}
          id={`${id}-search`}
          onChange={(evento) => {
            setConsulta(evento.target.value)
            setActivo(0)
            setAbierto(true)
          }}
          onKeyDown={teclado}
          placeholder={placeholder}
          ref={inputRef}
          value={textoVisible}
        />
        {value && !disabled ? (
          <button
            aria-label={clearLabel}
            className="searchable-select-clear"
            onClick={limpiar}
            type="button"
          >
            <Icon name="close" size={14} />
          </button>
        ) : (
          <Icon name="chevron-down" size={15} />
        )}
      </div>
      {descripcionVisible ? <p className="field-hint">{descripcionVisible}</p> : null}
      {abierto ? (
        <div className="searchable-select-menu">
          {loading ? (
            <p className="searchable-select-state"><span className="spinner spinner-small" /> Cargando opciones.</p>
          ) : filtradas.length === 0 ? (
            <p className="searchable-select-state">{emptyMessage}</p>
          ) : (
            <ul aria-label={label} id={listboxId} role="listbox">
              {filtradas.map((opcion, indice) => (
                <li key={opcion.value}>
                  <button
                    aria-selected={String(opcion.value) === String(value)}
                    className={`searchable-select-option${indice === activo ? ' is-active' : ''}`}
                    onClick={(evento) => {
                      evento.stopPropagation()
                      elegir(opcion)
                    }}
                    onMouseEnter={() => setActivo(indice)}
                    role="option"
                    type="button"
                  >
                    <span>
                      <strong>{opcion.label}</strong>
                      {opcion.description ? <small>{opcion.description}</small> : null}
                    </span>
                    {String(opcion.value) === String(value) ? <Icon name="check" size={15} /> : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
      {error ? <p className="field-error" role="alert">{error}</p> : null}
      {!error && hint ? <p className="field-hint">{hint}</p> : null}
    </div>
  )
}
