import { Link } from 'react-router-dom'
import { Brand } from '../components/Brand'
import { Icon } from '../components/Icon'

export function OfflinePage() {
  return (
    <div className="public-shell landing-shell offline-shell">
      <header className="public-header landing-header">
        <Brand />
      </header>
      <main className="landing-main" id="contenido-publico">
        <section className="verify-card offline-card">
          <span className="feature-icon"><Icon name="info" size={26} /></span>
          <p className="eyebrow">Sin conexión</p>
          <h1>No hay conexión a Internet.</h1>
          <p>
            GradeX necesita conexión para consultar solicitudes, cargar evidencias y
            actualizar el estado de tus evaluaciones. Los recursos básicos de la
            aplicación siguen disponibles, pero las operaciones no se enviarán hasta
            que vuelvas a conectarte.
          </p>
          <div className="hero-actions">
            <button className="button button-primary" onClick={() => window.location.reload()} type="button">
              <Icon name="arrow-right" size={17} /> Reintentar
            </button>
            <Link className="button button-secondary" to="/">Volver al inicio</Link>
          </div>
          <p className="field-hint">
            No mostramos como exitosas las operaciones que no llegaron al servidor.
          </p>
        </section>
      </main>
    </div>
  )
}
