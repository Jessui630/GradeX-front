import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { InlineError, PageLoader } from '../components/PageState'
import { listarCategorias } from '../features/catalog/catalog.api'
import {
  descargarDocumentoAcreditacion,
  eliminarDocumentoAcreditacion,
  enviarAcreditacion,
  guardarPerfilEspecialista,
  obtenerMiAcreditacion,
  subirDocumentoAcreditacion,
} from '../features/acreditaciones/acreditaciones.api'
import { formatearFecha } from '../features/solicitudes/solicitudFormato'
import { erroresDeCampo, mensajeDeError } from '../lib/errors'

const ESTADOS = {
  PERFIL_INCOMPLETO: { etiqueta: 'Perfil incompleto', tono: 'warn', descripcion: 'Completa tu perfil y adjunta documentos para enviar tu solicitud.' },
  PENDIENTE_REVISION: { etiqueta: 'Pendiente de revisión', tono: 'warn', descripcion: 'Tu expediente está en cola. El administrador lo revisará pronto.' },
  EN_REVISION: { etiqueta: 'En revisión', tono: 'info', descripcion: 'El administrador está revisando tu documentación.' },
  REQUIERE_CORRECCIONES: { etiqueta: 'Requiere correcciones', tono: 'warn', descripcion: 'Revisa las observaciones y actualiza tu expediente.' },
  ACREDITADO: { etiqueta: 'Acreditado', tono: 'success', descripcion: 'Tu perfil está acreditado para las categorías aprobadas.' },
  RECHAZADO: { etiqueta: 'Rechazado', tono: 'danger', descripcion: 'Puedes corregir tu expediente y enviarlo nuevamente.' },
  SUSPENDIDO: { etiqueta: 'Suspendido', tono: 'danger', descripcion: 'Tu acreditación está suspendida. Contacta al administrador.' },
}

const TIPOS_DOCUMENTO = [
  ['TITULO', 'Título profesional'],
  ['CEDULA', 'Cédula profesional'],
  ['CONSTANCIA_ESTUDIOS', 'Constancia de estudios'],
  ['CERTIFICADO_TECNICO', 'Certificado técnico'],
  ['DIPLOMA', 'Diploma'],
  ['CERTIFICACION', 'Certificación relacionada'],
  ['EXPERIENCIA', 'Constancia de experiencia'],
  ['OTRO', 'Otro documento'],
]

const FORMULARIO_INICIAL = {
  profesion: '',
  formacionAcademica: '',
  institucion: '',
  aniosExperiencia: '',
  descripcionProfesional: '',
  categorias: [],
}

function estadoInfo(estado) {
  return ESTADOS[estado] ?? { etiqueta: estado ?? 'Sin estado', tono: 'neutral', descripcion: '' }
}

export function SpecialistAccreditationPage() {
  const [acreditacion, setAcreditacion] = useState(null)
  const [categorias, setCategorias] = useState([])
  const [formulario, setFormulario] = useState(FORMULARIO_INICIAL)
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [errores, setErrores] = useState({})
  const [tipoDocumento, setTipoDocumento] = useState('TITULO')
  const [categoriaDocumento, setCategoriaDocumento] = useState('')
  const [archivo, setArchivo] = useState(null)
  const [subiendo, setSubiendo] = useState(false)
  const [descargando, setDescargando] = useState(null)

  async function cargar() {
    setCargando(true)
    setError('')
    try {
      const [datos, listaCategorias] = await Promise.all([
        obtenerMiAcreditacion(),
        listarCategorias(),
      ])
      setAcreditacion(datos)
      setCategorias(listaCategorias)
      setFormulario({
        profesion: datos.profesion ?? '',
        formacionAcademica: datos.formacionAcademica ?? '',
        institucion: datos.institucion ?? '',
        aniosExperiencia: datos.aniosExperiencia ?? '',
        descripcionProfesional: datos.descripcionProfesional ?? '',
        categorias: (datos.categorias ?? []).map((categoria) => categoria.idCategoria),
      })
    } catch (fallo) {
      setError(mensajeDeError(fallo))
    } finally {
      setCargando(false)
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargar()
  }, [])

  const info = estadoInfo(acreditacion?.estadoAcreditacion)
  const soloLectura = acreditacion?.estadoAcreditacion === 'PENDIENTE_REVISION' ||
    acreditacion?.estadoAcreditacion === 'EN_REVISION'
  const puedeEditar = Boolean(acreditacion) && !soloLectura
  const categoriasSeleccionadas = useMemo(
    () => new Set(formulario.categorias),
    [formulario.categorias],
  )

  function cambiar(campo, valor) {
    setFormulario((actual) => ({ ...actual, [campo]: valor }))
    setErrores((actual) => ({ ...actual, [campo]: undefined }))
    setError('')
    setMensaje('')
  }

  function alternarCategoria(idCategoria) {
    setFormulario((actual) => ({
      ...actual,
      categorias: actual.categorias.includes(idCategoria)
        ? actual.categorias.filter((id) => id !== idCategoria)
        : [...actual.categorias, idCategoria],
    }))
    setErrores((actual) => ({ ...actual, categorias: undefined }))
  }

  async function guardar(evento) {
    evento.preventDefault()
    setGuardando(true)
    setError('')
    setMensaje('')
    try {
      const actualizado = await guardarPerfilEspecialista({
        profesion: formulario.profesion.trim(),
        formacionAcademica: formulario.formacionAcademica.trim(),
        institucion: formulario.institucion.trim() || null,
        aniosExperiencia: formulario.aniosExperiencia === ''
          ? null
          : Number(formulario.aniosExperiencia),
        descripcionProfesional: formulario.descripcionProfesional.trim(),
        categorias: formulario.categorias,
      })
      setAcreditacion(actualizado)
      setMensaje('Perfil profesional guardado.')
    } catch (fallo) {
      const campos = erroresDeCampo(fallo)
      setErrores(campos)
      if (Object.keys(campos).length === 0) setError(mensajeDeError(fallo))
    } finally {
      setGuardando(false)
    }
  }

  async function subir(evento) {
    evento.preventDefault()
    if (!archivo) {
      setError('Selecciona un documento PDF, JPG o PNG.')
      return
    }
    setSubiendo(true)
    setError('')
    setMensaje('')
    try {
      const data = new FormData()
      if (categoriaDocumento) data.append('IdCategoria', categoriaDocumento)
      data.append('TipoDocumento', tipoDocumento)
      data.append('Archivo', archivo)
      const actualizado = await subirDocumentoAcreditacion(data)
      setAcreditacion(actualizado)
      setArchivo(null)
      setMensaje('Documento adjuntado correctamente.')
    } catch (fallo) {
      setError(mensajeDeError(fallo))
    } finally {
      setSubiendo(false)
    }
  }

  async function eliminar(idDocumento) {
    setError('')
    setMensaje('')
    try {
      const actualizado = await eliminarDocumentoAcreditacion(idDocumento)
      setAcreditacion(actualizado)
      setMensaje('Documento eliminado.')
    } catch (fallo) {
      setError(mensajeDeError(fallo))
    }
  }

  async function descargar(documento) {
    setDescargando(documento.idDocumento)
    setError('')
    try {
      const blob = await descargarDocumentoAcreditacion(
        acreditacion.idEspecialista,
        documento.idDocumento,
        false,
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

  async function enviar() {
    setEnviando(true)
    setError('')
    setMensaje('')
    try {
      const actualizado = await enviarAcreditacion()
      setAcreditacion(actualizado)
      setMensaje('Solicitud enviada. El administrador revisará tu expediente.')
    } catch (fallo) {
      setError(mensajeDeError(fallo))
    } finally {
      setEnviando(false)
    }
  }

  if (cargando) return <PageLoader label="Cargando tu acreditación." />
  if (error && !acreditacion) {
    return (
      <div className="workspace-page">
        <InlineError>{error}</InlineError>
        <Link className="button button-secondary" to="/app">Volver al resumen</Link>
      </div>
    )
  }
  if (!acreditacion) return null

  return (
    <div className="workspace-page accreditation-page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Especialista</p>
          <h1>Mi acreditación</h1>
          <p>Completa tu perfil profesional y adjunta documentos para la revisión administrativa.</p>
        </div>
        <span className={`badge badge-${info.tono}`}>{info.etiqueta}</span>
      </header>

      {acreditacion.origenDemo ? (
        <div className="alert alert-info">
          <Icon name="info" size={18} />
          Esta cuenta es de demostración académica. Sus dictámenes no representan una certificación profesional oficial.
        </div>
      ) : null}

      {error ? <div className="alert alert-error" role="alert"><Icon name="alert" size={18} />{error}</div> : null}
      {mensaje ? <div className="alert alert-success" role="status"><Icon name="check" size={18} />{mensaje}</div> : null}

      <section className="accreditation-status">
        <span className={`feature-icon feature-icon-${info.tono}`}><Icon name="shield" size={24} /></span>
        <div>
          <p className="card-kicker">Estado de acreditación</p>
          <h2>{info.etiqueta}</h2>
          <p>{info.descripcion}</p>
          {acreditacion.observacionesAdmin ? (
            <div className="accreditation-observation">
              <strong>Observaciones del administrador</strong>
              <p>{acreditacion.observacionesAdmin}</p>
            </div>
          ) : null}
        </div>
        <div className="accreditation-meta">
          <span>{acreditacion.documentos.length} documento{acreditacion.documentos.length === 1 ? '' : 's'}</span>
          <span>{acreditacion.categorias.length} categoría{acreditacion.categorias.length === 1 ? '' : 's'}</span>
          {acreditacion.fechaSolicitud ? <span>Enviada {formatearFecha(acreditacion.fechaSolicitud)}</span> : null}
          {acreditacion.fechaResolucion ? <span>Resuelta {formatearFecha(acreditacion.fechaResolucion)}</span> : null}
        </div>
      </section>

      {acreditacion.estadoAcreditacion === 'ACREDITADO' ? (
        <div className="alert alert-success">
          <Icon name="check" size={18} />
          Ya puedes recibir asignaciones de tus categorías aprobadas. Para ampliar tu alcance, selecciona nuevas categorías y guarda el perfil; el administrador deberá aprobarlas.
        </div>
      ) : null}

      <div className="accreditation-grid">
        <form className="panel-card" onSubmit={guardar}>
          <div className="panel-card-heading">
            <span className="feature-icon"><Icon name="user" size={22} /></span>
            <div>
              <p className="card-kicker">Perfil profesional</p>
              <h2>Datos de acreditación</h2>
            </div>
          </div>

          <div className="form-grid">
            <div className="field">
              <label htmlFor="profesion">Profesión u ocupación *</label>
              <input
                disabled={!puedeEditar}
                id="profesion"
                maxLength={150}
                onChange={(evento) => cambiar('profesion', evento.target.value)}
                placeholder="Ej. Especialista en calzado y materiales"
                value={formulario.profesion}
              />
              {errores.profesion ? <p className="field-error" role="alert">{errores.profesion}</p> : null}
            </div>
            <div className="field">
              <label htmlFor="institucion">Institución o empresa</label>
              <input
                disabled={!puedeEditar}
                id="institucion"
                maxLength={200}
                onChange={(evento) => cambiar('institucion', evento.target.value)}
                placeholder="Opcional"
                value={formulario.institucion}
              />
            </div>
            <div className="field field-wide">
              <label htmlFor="formacionAcademica">Formación académica *</label>
              <input
                disabled={!puedeEditar}
                id="formacionAcademica"
                maxLength={300}
                onChange={(evento) => cambiar('formacionAcademica', evento.target.value)}
                placeholder="Título, constancia o certificación que respalda tu formación"
                value={formulario.formacionAcademica}
              />
              {errores.formacionAcademica ? <p className="field-error" role="alert">{errores.formacionAcademica}</p> : null}
            </div>
            <div className="field">
              <label htmlFor="aniosExperiencia">Años de experiencia *</label>
              <input
                disabled={!puedeEditar}
                id="aniosExperiencia"
                max={80}
                min={0}
                onChange={(evento) => cambiar('aniosExperiencia', evento.target.value)}
                type="number"
                value={formulario.aniosExperiencia}
              />
              {errores.aniosExperiencia ? <p className="field-error" role="alert">{errores.aniosExperiencia}</p> : null}
            </div>
            <div className="field field-wide">
              <label htmlFor="descripcionProfesional">Descripción profesional *</label>
              <textarea
                disabled={!puedeEditar}
                id="descripcionProfesional"
                maxLength={1000}
                onChange={(evento) => cambiar('descripcionProfesional', evento.target.value)}
                placeholder="Describe tu experiencia y las categorías que puedes evaluar."
                rows={4}
                value={formulario.descripcionProfesional}
              />
              {errores.descripcionProfesional ? <p className="field-error" role="alert">{errores.descripcionProfesional}</p> : null}
            </div>
          </div>

          <fieldset className="category-check-grid" disabled={!puedeEditar}>
            <legend>Categorías solicitadas *</legend>
            {categorias.map((categoria) => (
              <label className="check-row" key={categoria.idCategoria}>
                <input
                  checked={categoriasSeleccionadas.has(categoria.idCategoria)}
                  onChange={() => alternarCategoria(categoria.idCategoria)}
                  type="checkbox"
                />
                {categoria.nombre}
              </label>
            ))}
          </fieldset>
          {errores.categorias ? <p className="field-error" role="alert">{errores.categorias}</p> : null}

          <div className="form-actions">
            <button className="button button-primary" disabled={!puedeEditar || guardando} type="submit">
              <Icon name="save" size={17} />
              {guardando ? 'Guardando.' : 'Guardar perfil'}
            </button>
          </div>
        </form>

        <section className="panel-card">
          <div className="panel-card-heading">
            <span className="feature-icon"><Icon name="certificate" size={22} /></span>
            <div>
              <p className="card-kicker">Documentación</p>
              <h2>Documentos probatorios</h2>
            </div>
          </div>
          <p className="panel-note">
            PDF, JPG o PNG, máximo 10 MB. Los documentos son privados: solo tú y los administradores autorizados pueden consultarlos.
          </p>

          {acreditacion.documentos.length === 0 ? (
            <p className="accreditation-empty">Aún no has adjuntado documentos.</p>
          ) : (
            <ul className="accreditation-documents">
              {acreditacion.documentos.map((documento) => (
                <li key={documento.idDocumento}>
                  <span className="feature-icon"><Icon name="certificate" size={18} /></span>
                  <div>
                    <strong className="file-name" title={documento.nombreOriginal}>
                      {documento.nombreOriginal}
                    </strong>
                    <small>
                      {TIPOS_DOCUMENTO.find(([tipo]) => tipo === documento.tipoDocumento)?.[1] ?? documento.tipoDocumento}
                      {documento.categoria ? ` · ${documento.categoria}` : ''}
                      {' · '}{formatearFecha(documento.fechaCarga)}
                    </small>
                  </div>
                  <button aria-label={`Descargar ${documento.nombreOriginal}`} className="icon-button" disabled={descargando === documento.idDocumento} onClick={() => descargar(documento)} type="button">
                    <Icon name="download" size={16} />
                  </button>
                  {puedeEditar ? (
                    <button className="icon-button" onClick={() => eliminar(documento.idDocumento)} type="button">
                      <Icon name="trash" size={16} />
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}

          <form className="compact-form" onSubmit={subir}>
            <h3>Adjuntar documento</h3>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="tipoDocumento">Tipo de documento</label>
                <select disabled={!puedeEditar} id="tipoDocumento" onChange={(evento) => setTipoDocumento(evento.target.value)} value={tipoDocumento}>
                  {TIPOS_DOCUMENTO.map(([valor, etiqueta]) => <option key={valor} value={valor}>{etiqueta}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="categoriaDocumento">Categoría relacionada</label>
                <select disabled={!puedeEditar} id="categoriaDocumento" onChange={(evento) => setCategoriaDocumento(evento.target.value)} value={categoriaDocumento}>
                  <option value="">General</option>
                  {categorias.filter((categoria) => categoriasSeleccionadas.has(categoria.idCategoria)).map((categoria) => (
                    <option key={categoria.idCategoria} value={categoria.idCategoria}>{categoria.nombre}</option>
                  ))}
                </select>
              </div>
              <div className="field field-wide">
                <label htmlFor="archivoDocumento">Archivo</label>
                <input
                  accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  disabled={!puedeEditar}
                  id="archivoDocumento"
                  onChange={(evento) => setArchivo(evento.target.files?.[0] ?? null)}
                  type="file"
                />
              </div>
            </div>
            <button className="button button-secondary" disabled={!puedeEditar || subiendo} type="submit">
              <Icon name="send" size={17} />
              {subiendo ? 'Subiendo.' : 'Adjuntar documento'}
            </button>
          </form>

          <p className="privacy-note">
            Aviso de privacidad: los documentos se usan exclusivamente para verificar tu perfil profesional. No se publican, no se comparten con terceros y no se incluyen en notificaciones.
          </p>
        </section>
      </div>

      {acreditacion.puedeEnviar ? (
        <section className="accreditation-submit">
          <div>
            <p className="card-kicker">Siguiente paso</p>
            <h2>Enviar solicitud de acreditación</h2>
            <p>El administrador revisará tus datos y documentos. Recibirás una notificación con la decisión.</p>
          </div>
          <button className="button button-primary button-large" disabled={enviando} onClick={enviar} type="button">
            <Icon name="send" size={18} />
            {enviando ? 'Enviando.' : 'Enviar a revisión'}
          </button>
        </section>
      ) : null}

      {acreditacion.historial.length > 0 ? (
        <section className="panel-card">
          <div className="panel-card-heading">
            <span className="feature-icon"><Icon name="clock" size={22} /></span>
            <div><p className="card-kicker">Trazabilidad</p><h2>Historial de acreditación</h2></div>
          </div>
          <ul className="timeline">
            {acreditacion.historial.map((evento, indice) => (
              <li key={`${evento.fecha}-${indice}`}>
                <span className="timeline-dot" />
                <div>
                  <strong>{estadoInfo(evento.estadoNuevo).etiqueta}</strong>
                  <p>{evento.observaciones ?? 'Cambio de estado registrado.'}</p>
                  <small>{formatearFecha(evento.fecha)}{evento.administrador ? ` · ${evento.administrador}` : ''}</small>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
