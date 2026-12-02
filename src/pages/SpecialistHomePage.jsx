import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { InlineError, PageLoader } from '../components/PageState'
import { obtenerMiAcreditacion } from '../features/acreditaciones/acreditaciones.api'
import { mensajeDeError } from '../lib/errors'
import { SpecialistAssignmentsPage } from './SpecialistAssignmentsPage'

const ESTADOS = {
  PERFIL_INCOMPLETO: ['Perfil incompleto', 'Completa tu perfil profesional y adjunta documentos.'],
  PENDIENTE_REVISION: ['Pendiente de revisión', 'Tu expediente está en cola de revisión administrativa.'],
  EN_REVISION: ['En revisión', 'El administrador está revisando tu documentación.'],
  REQUIERE_CORRECCIONES: ['Requiere correcciones', 'Revisa las observaciones y actualiza tu expediente.'],
  RECHAZADO: ['Rechazado', 'Puedes corregir tu expediente y enviarlo nuevamente.'],
  SUSPENDIDO: ['Suspendido', 'Tu acreditación está suspendida. Contacta al administrador.'],
}

export function SpecialistHomePage() {
  const [acreditacion, setAcreditacion] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let activo = true
    obtenerMiAcreditacion()
      .then((data) => {
        if (activo) setAcreditacion(data)
      })
      .catch((fallo) => {
        if (activo) setError(mensajeDeError(fallo))
      })
      .finally(() => {
        if (activo) setCargando(false)
      })
    return () => {
      activo = false
    }
  }, [])

  if (cargando) return <PageLoader label="Comprobando tu acreditación." />
  if (error) return <div className="workspace-page"><InlineError>{error}</InlineError></div>
  if (!acreditacion) return null
  if (acreditacion.estadoAcreditacion === 'ACREDITADO') return <SpecialistAssignmentsPage />

  const [titulo, descripcion] = ESTADOS[acreditacion.estadoAcreditacion]
    ?? ['Acreditación pendiente', 'Completa tu expediente para poder evaluar.']

  return (
    <div className="workspace-page specialist-pending-page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Especialista</p>
          <h1>{titulo}</h1>
          <p>{descripcion}</p>
        </div>
        <span className="badge badge-warn">Acceso de evaluación bloqueado</span>
      </header>

      <section className="pending-hero panel-card">
        <span className="feature-icon"><Icon name="shield" size={28} /></span>
        <div>
          <h2>Tu perfil está pendiente de acreditación</h2>
          <p>
            Podrás realizar evaluaciones una vez que el administrador apruebe tu solicitud.
            Mientras tanto puedes completar tu perfil, adjuntar documentos y consultar el estado.
          </p>
          <div className="hero-actions">
            <Link className="button button-primary" to="/app/especialista/acreditacion">
              <Icon name="user" size={17} /> Completar acreditación
            </Link>
            <Link className="button button-secondary" to="/app/notificaciones">
              <Icon name="bell" size={17} /> Ver notificaciones
            </Link>
          </div>
        </div>
      </section>

      <div className="pending-grid">
        <article className="panel-card">
          <p className="card-kicker">Expediente</p>
          <h3>{acreditacion.documentos.length} documentos adjuntos</h3>
          <p>{acreditacion.categorias.length} categorías solicitadas</p>
          {acreditacion.observacionesAdmin ? (
            <div className="alert alert-warn"><Icon name="alert" size={18} />{acreditacion.observacionesAdmin}</div>
          ) : null}
        </article>
        <article className="panel-card">
          <p className="card-kicker">Qué puedes hacer</p>
          <ul className="check-list">
            <li><Icon name="check" size={16} /> Completar tu perfil profesional</li>
            <li><Icon name="check" size={16} /> Adjuntar documentos privados</li>
            <li><Icon name="check" size={16} /> Consultar observaciones administrativas</li>
            <li><Icon name="check" size={16} /> Reenviar tu expediente cuando corresponda</li>
          </ul>
        </article>
      </div>
    </div>
  )
}
