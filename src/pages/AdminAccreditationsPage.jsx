import { useEffect, useState } from 'react'
import { Icon } from '../components/Icon'
import { EmptyState, PageLoader } from '../components/PageState'
import { listarCategoriasAdmin } from '../features/administracion/administracion.api'
import {
  descargarDocumentoAcreditacion,
  listarAcreditacionesAdmin,
  obtenerAcreditacionAdmin,
  resolverAcreditacionAdmin,
} from '../features/acreditaciones/acreditaciones.api'
import { formatearFecha } from '../features/solicitudes/solicitudFormato'
import { mensajeDeError } from '../lib/errors'

const ESTADOS = [
  ['', 'Todas'],
  ['PENDIENTE_REVISION', 'Pendientes'],
  ['EN_REVISION', 'En revisión'],
  ['REQUIERE_CORRECCIONES', 'Correcciones'],
  ['ACREDITADO', 'Acreditados'],
  ['RECHAZADO', 'Rechazados'],
  ['SUSPENDIDO', 'Suspendidos'],
]

const ESTADO_INFO = {
  PERFIL_INCOMPLETO: { etiqueta: 'Perfil incompleto', tono: 'neutral' },
  PENDIENTE_REVISION: { etiqueta: 'Pendiente de revisión', tono: 'warn' },
  EN_REVISION: { etiqueta: 'En revisión', tono: 'info' },
  REQUIERE_CORRECCIONES: { etiqueta: 'Requiere correcciones', tono: 'warn' },
  ACREDITADO: { etiqueta: 'Acreditado', tono: 'success' },
  RECHAZADO: { etiqueta: 'Rechazado', tono: 'danger' },
  SUSPENDIDO: { etiqueta: 'Suspendido', tono: 'danger' },
}

const TIPOS_DOCUMENTO = {
  TITULO: 'Título profesional',
  CEDULA: 'Cédula profesional',
  CONSTANCIA_ESTUDIOS: 'Constancia de estudios',
  CERTIFICADO_TECNICO: 'Certificado técnico',
  DIPLOMA: 'Diploma',
  CERTIFICACION: 'Certificación relacionada',
  EXPERIENCIA: 'Constancia de experiencia',
  OTRO: 'Otro documento',
}

function infoEstado(estado) {
  return ESTADO_INFO[estado] ?? { etiqueta: estado ?? 'Sin estado', tono: 'neutral' }
}

export function AdminAccreditationsPage() {
  const [estado, setEstado] = useState('PENDIENTE_REVISION')
  const [idCategoria, setIdCategoria] = useState('')
  const [buscar, setBuscar] = useState('')
  const [pagina, setPagina] = useState(1)
  const [datos, setDatos] = useState(null)
  const [categorias, setCategorias] = useState([])
  const [seleccionada, setSeleccionada] = useState(null)
  const [detalle, setDetalle] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [cargandoDetalle, setCargandoDetalle] = useState(false)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [observaciones, setObservaciones] = useState('')
  const [categoriasAprobar, setCategoriasAprobar] = useState([])
  const [accionando, setAccionando] = useState('')
  const [descargando, setDescargando] = useState(null)

  async function cargarLista() {
    setCargando(true)
    setError('')
    try {
      const resultado = await listarAcreditacionesAdmin({
        estado: estado || undefined,
        idCategoria: idCategoria || undefined,
        buscar: buscar.trim() || undefined,
        pagina,
        tamanoPagina: 15,
      })
      setDatos(resultado)
      if (!resultado.elementos.some((item) => item.idEspecialista === seleccionada)) {
        setSeleccionada(resultado.elementos[0]?.idEspecialista ?? null)
        setDetalle(null)
      }
    } catch (fallo) {
      setError(mensajeDeError(fallo))
    } finally {
      setCargando(false)
    }
  }

  useEffect(() => {
    listarCategoriasAdmin()
      .then((lista) => setCategorias(lista.filter((categoria) => categoria.activa)))
      .catch((fallo) => setError(mensajeDeError(fallo)))
  }, [])

  useEffect(() => {
    // La carga inicial y los cambios de filtro actualizan datos externos.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargarLista()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado, idCategoria, pagina])

  useEffect(() => {
    let activo = true
    if (!seleccionada) return undefined
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCargandoDetalle(true)
    setDetalle(null)
    obtenerAcreditacionAdmin(seleccionada)
      .then((data) => {
        if (!activo) return
        setDetalle(data)
        setObservaciones(data.acreditacion.observacionesAdmin ?? '')
        setCategoriasAprobar(
          data.acreditacion.categorias
            .filter((categoria) => categoria.estado === 'APROBADA')
            .map((categoria) => categoria.idCategoria),
        )
      })
      .catch((fallo) => {
        if (activo) setError(mensajeDeError(fallo))
      })
      .finally(() => {
        if (activo) setCargandoDetalle(false)
      })
    return () => {
      activo = false
    }
  }, [seleccionada])

  function buscarAhora(evento) {
    evento.preventDefault()
    setPagina(1)
    cargarLista()
  }

  async function accion(nombre) {
    if (!detalle) return
    setAccionando(nombre)
    setError('')
    setMensaje('')
    try {
      await resolverAcreditacionAdmin(
        detalle.idEspecialista,
        nombre,
        {
          categorias: nombre === 'aprobar' ? categoriasAprobar : null,
          observaciones: observaciones.trim() || null,
        },
      )
      setMensaje('Acreditación actualizada.')
      await cargarLista()
      const actualizado = await obtenerAcreditacionAdmin(detalle.idEspecialista)
      setDetalle(actualizado)
      setObservaciones(actualizado.acreditacion.observacionesAdmin ?? '')
    } catch (fallo) {
      setError(mensajeDeError(fallo))
    } finally {
      setAccionando('')
    }
  }

  async function descargar(documento) {
    if (!detalle) return
    setDescargando(documento.idDocumento)
    setError('')
    try {
      const blob = await descargarDocumentoAcreditacion(
        detalle.idEspecialista,
        documento.idDocumento,
        true,
      )
      const url = URL.createObjectURL(blob)
      const enlace = document.createElement('a')
      enlace.href = url
      enlace.download = documento.nombreOriginal
      enlace.click()
      URL.revokeObjectURL(url)
    } catch (fallo) {
      setError(mensajeDeError(fallo))
    } finally {
      setDescargando(null)
    }
  }

  function alternarCategoria(id) {
    setCategoriasAprobar((actual) =>
      actual.includes(id) ? actual.filter((item) => item !== id) : [...actual, id])
  }

  const totalPaginas = datos ? Math.max(1, Math.ceil(datos.total / datos.tamanoPagina)) : 1
  const info = detalle ? infoEstado(detalle.acreditacion.estadoAcreditacion) : null
  const estadoDetalle = detalle?.acreditacion.estadoAcreditacion
  const estados = (...validos) => validos.includes(estadoDetalle)

  return (
    <div className="admin-section">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Administración</p>
          <h1>Especialistas y acreditaciones</h1>
          <p>Revisa expedientes, documentos y categorías antes de habilitar a un especialista.</p>
        </div>
        <span className="badge badge-neutral">{datos?.total ?? 0} expedientes</span>
      </header>

      {error ? <div className="alert alert-error" role="alert"><Icon name="alert" size={18} />{error}</div> : null}
      {mensaje ? <div className="alert alert-success" role="status"><Icon name="check" size={18} />{mensaje}</div> : null}

      <div className="accreditation-filters">
        <div className="filter-bar" role="group" aria-label="Filtrar acreditaciones">
          {ESTADOS.map(([valor, etiqueta]) => (
            <button
              aria-pressed={estado === valor}
              className={`filter-chip${estado === valor ? ' is-active' : ''}`}
              key={valor}
              onClick={() => {
                setEstado(valor)
                setPagina(1)
              }}
              type="button"
            >
              {etiqueta}
            </button>
          ))}
        </div>
        <form className="accreditation-search" onSubmit={buscarAhora}>
          <div className="field">
            <label htmlFor="categoriaAcreditacion">Categoría</label>
            <select
              id="categoriaAcreditacion"
              onChange={(evento) => {
                setIdCategoria(evento.target.value)
                setPagina(1)
              }}
              value={idCategoria}
            >
              <option value="">Todas</option>
              {categorias.map((categoria) => (
                <option key={categoria.idCategoria} value={categoria.idCategoria}>{categoria.nombre}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="buscarAcreditacion">Buscar</label>
            <input
              id="buscarAcreditacion"
              onChange={(evento) => setBuscar(evento.target.value)}
              placeholder="Nombre, correo o profesión"
              value={buscar}
            />
          </div>
          <button className="button button-secondary" type="submit">
            <Icon name="search" size={16} /> Buscar
          </button>
        </form>
      </div>

      {cargando ? (
        <PageLoader compact label="Cargando acreditaciones." />
      ) : !datos?.elementos?.length ? (
        <EmptyState compact description="No hay expedientes con este filtro." icon="users" title="Sin acreditaciones" />
      ) : (
        <>
          <div className="admin-split accreditation-admin-split">
            <div className="accreditation-list">
              {datos.elementos.map((item) => {
                const estadoItem = infoEstado(item.estadoAcreditacion)
                return (
                  <button
                    className={`accreditation-list-item${seleccionada === item.idEspecialista ? ' is-selected' : ''}`}
                    key={item.idEspecialista}
                    onClick={() => setSeleccionada(item.idEspecialista)}
                    type="button"
                  >
                    <span className="avatar">{item.nombre.split(' ').map((parte) => parte[0]).slice(0, 2).join('')}</span>
                    <span className="accreditation-list-copy">
                      <strong>{item.nombre}</strong>
                      <small>{item.profesion ?? 'Perfil profesional sin completar'}</small>
                      <small>{item.correo}</small>
                    </span>
                    <span className="accreditation-list-meta">
                      <span className={`badge badge-${estadoItem.tono}`}>{estadoItem.etiqueta}</span>
                      <small>{item.categoriasAprobadas}/{item.categoriasSolicitadas} categorías</small>
                      {item.origenDemo ? <span className="badge badge-demo">Demostración</span> : null}
                    </span>
                  </button>
                )
              })}
            </div>

            <section className="panel-card accreditation-detail">
              {cargandoDetalle || !detalle ? (
                <PageLoader compact label="Cargando expediente." />
              ) : (
                <>
                  <div className="panel-card-heading">
                    <span className="feature-icon"><Icon name="shield" size={22} /></span>
                    <div>
                      <p className="card-kicker">Expediente de acreditación</p>
                      <h2>{detalle.nombre}</h2>
                      <p className="panel-note">{detalle.correo}</p>
                    </div>
                    <span className={`badge badge-${info.tono}`}>{info.etiqueta}</span>
                  </div>

                  {detalle.acreditacion.origenDemo ? (
                    <div className="alert alert-info">
                      <Icon name="info" size={18} />
                      Cuenta de demostración académica: no representa una acreditación profesional oficial.
                    </div>
                  ) : null}

                  <dl className="review-grid">
                    <div><dt>Profesión</dt><dd>{detalle.acreditacion.profesion ?? 'No indicada'}</dd></div>
                    <div><dt>Experiencia</dt><dd>{detalle.acreditacion.aniosExperiencia ?? 0} años</dd></div>
                    <div><dt>Institución</dt><dd>{detalle.acreditacion.institucion ?? 'No indicada'}</dd></div>
                    <div><dt>Solicitud</dt><dd>{detalle.acreditacion.fechaSolicitud ? formatearFecha(detalle.acreditacion.fechaSolicitud) : 'No enviada'}</dd></div>
                    <div className="review-wide"><dt>Formación</dt><dd>{detalle.acreditacion.formacionAcademica ?? 'No indicada'}</dd></div>
                    <div className="review-wide"><dt>Descripción</dt><dd>{detalle.acreditacion.descripcionProfesional ?? 'No indicada'}</dd></div>
                  </dl>

                  <h3>Categorías solicitadas</h3>
                  <div className="category-check-grid">
                    {detalle.acreditacion.categorias.map((categoria) => (
                      <label className="check-row" key={categoria.idCategoria}>
                        <input
                          checked={categoriasAprobar.includes(categoria.idCategoria)}
                          onChange={() => alternarCategoria(categoria.idCategoria)}
                          type="checkbox"
                        />
                        {categoria.categoria}
                        <span className={`badge badge-${categoria.estado === 'APROBADA' ? 'success' : categoria.estado === 'RECHAZADA' ? 'danger' : 'neutral'}`}>
                          {categoria.estado === 'APROBADA' ? 'Aprobada' : categoria.estado === 'RECHAZADA' ? 'Rechazada' : 'Solicitada'}
                        </span>
                      </label>
                    ))}
                  </div>

                  <h3>Documentos</h3>
                  {detalle.acreditacion.documentos.length === 0 ? (
                    <p className="field-hint">El especialista no ha adjuntado documentos.</p>
                  ) : (
                    <ul className="accreditation-documents">
                      {detalle.acreditacion.documentos.map((documento) => (
                        <li key={documento.idDocumento}>
                          <span className="feature-icon"><Icon name="certificate" size={18} /></span>
                          <div>
                            <strong>{documento.nombreOriginal}</strong>
                            <small>
                              {TIPOS_DOCUMENTO[documento.tipoDocumento] ?? documento.tipoDocumento}
                              {documento.categoria ? ` · ${documento.categoria}` : ''}
                              {' · '}{formatearFecha(documento.fechaCarga)}
                            </small>
                          </div>
                          <button className="icon-button" disabled={descargando === documento.idDocumento} onClick={() => descargar(documento)} type="button">
                            <Icon name="download" size={16} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="field">
                    <label htmlFor="observacionesAcreditacion">Observaciones administrativas</label>
                    <textarea
                      id="observacionesAcreditacion"
                      maxLength={1000}
                      onChange={(evento) => setObservaciones(evento.target.value)}
                      placeholder="Motivo de correcciones, rechazo, suspensión o notas de aprobación."
                      rows={3}
                      value={observaciones}
                    />
                  </div>

                  <div className="form-actions accreditation-actions">
                    {estados('PENDIENTE_REVISION', 'REQUIERE_CORRECCIONES') ? (
                      <button className="button button-secondary" disabled={Boolean(accionando)} onClick={() => accion('revision')} type="button">
                        Iniciar revisión
                      </button>
                    ) : null}
                    {estados('PENDIENTE_REVISION', 'EN_REVISION') ? (
                      <button className="button button-secondary" disabled={Boolean(accionando)} onClick={() => accion('correcciones')} type="button">
                        Solicitar correcciones
                      </button>
                    ) : null}
                    {estados('PENDIENTE_REVISION', 'EN_REVISION', 'REQUIERE_CORRECCIONES', 'ACREDITADO') ? (
                      <button className="button button-primary" disabled={Boolean(accionando) || categoriasAprobar.length === 0} onClick={() => accion('aprobar')} type="button">
                        <Icon name="check" size={17} /> Aprobar categorías
                      </button>
                    ) : null}
                    {estados('PENDIENTE_REVISION', 'EN_REVISION', 'REQUIERE_CORRECCIONES') ? (
                      <button className="button button-danger" disabled={Boolean(accionando)} onClick={() => accion('rechazar')} type="button">
                        Rechazar
                      </button>
                    ) : null}
                    {estados('ACREDITADO', 'EN_REVISION') ? (
                      <button className="button button-danger" disabled={Boolean(accionando)} onClick={() => accion('suspender')} type="button">
                        Suspender
                      </button>
                    ) : null}
                    {estados('SUSPENDIDO') ? (
                      <button className="button button-secondary" disabled={Boolean(accionando)} onClick={() => accion('reactivar')} type="button">
                        Reactivar
                      </button>
                    ) : null}
                  </div>

                  {detalle.acreditacion.historial.length > 0 ? (
                    <>
                      <h3>Historial</h3>
                      <ul className="timeline">
                        {detalle.acreditacion.historial.map((evento, indice) => (
                          <li key={`${evento.fecha}-${indice}`}>
                            <span className="timeline-dot" />
                            <div>
                              <strong>{infoEstado(evento.estadoNuevo).etiqueta}</strong>
                              <p>{evento.observaciones ?? 'Cambio de estado registrado.'}</p>
                              <small>{formatearFecha(evento.fecha)}{evento.administrador ? ` · ${evento.administrador}` : ''}</small>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : null}
                </>
              )}
            </section>
          </div>

          <nav aria-label="Paginación de acreditaciones" className="pagination">
            <button className="button button-secondary" disabled={pagina <= 1} onClick={() => setPagina((actual) => Math.max(1, actual - 1))} type="button">
              <Icon name="arrow-left" size={16} /> Anterior
            </button>
            <span>Página {datos.pagina} de {totalPaginas} · {datos.total} expedientes</span>
            <button className="button button-secondary" disabled={pagina >= totalPaginas} onClick={() => setPagina((actual) => actual + 1)} type="button">
              Siguiente <Icon name="arrow-right" size={16} />
            </button>
          </nav>
        </>
      )}
    </div>
  )
}
