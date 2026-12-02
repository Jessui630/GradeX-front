import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Brand } from '../components/Brand'
import { Icon } from '../components/Icon'
import { PasswordField } from '../components/PasswordField'
import { ThemeToggle } from '../components/ThemeToggle'
import { restablecerContrasena } from '../features/auth/recuperacion.api'
import { LONGITUD_MINIMA_CONTRASENA } from '../features/auth/validation'
import { erroresDeCampo, mensajeDeError } from '../lib/errors'

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''
  const [contrasena, setContrasena] = useState('')
  const [confirmacion, setConfirmacion] = useState('')
  const [errores, setErrores] = useState({})
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [completado, setCompletado] = useState(false)

  async function enviar(evento) {
    evento.preventDefault()
    const nuevos = {}
    if ([...contrasena].length < LONGITUD_MINIMA_CONTRASENA) {
      nuevos.contrasena = `La contraseña debe tener al menos ${LONGITUD_MINIMA_CONTRASENA} caracteres.`
    }
    if (contrasena !== confirmacion) {
      nuevos.confirmacion = 'Las contraseñas no coinciden.'
    }
    setErrores(nuevos)
    setError('')
    if (Object.keys(nuevos).length > 0) return

    setEnviando(true)
    try {
      await restablecerContrasena(token, contrasena)
      setCompletado(true)
    } catch (fallo) {
      const campos = erroresDeCampo(fallo)
      setErrores(campos)
      if (!campos.contrasena) setError(mensajeDeError(fallo))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="auth-shell auth-shell-recovery">
      <div className="auth-theme"><ThemeToggle compact /></div>
      <aside className="auth-aside">
        <Brand light to="/" />
        <div className="auth-aside-copy">
          <p className="eyebrow eyebrow-light">Nueva contraseña</p>
          <h1>Tu cuenta, protegida con una nueva clave.</h1>
          <p>Al guardar, cerraremos las sesiones anteriores por seguridad.</p>
        </div>
        <p className="aside-footnote">GradeX · Evaluación de originalidad</p>
      </aside>

      <main className="auth-main" id="contenido-principal">
        <div className="auth-card">
          <div className="auth-card-header">
            <span className="eyebrow">Seguridad</span>
            <h2>Restablecer contraseña</h2>
            <p>Crea una contraseña nueva para tu cuenta.</p>
          </div>

          {error ? <div className="alert alert-error" role="alert"><Icon name="alert" size={18} />{error}</div> : null}

          {!token ? (
            <div className="alert alert-error">
              <Icon name="alert" size={18} />
              El enlace no es válido. Solicita uno nuevo desde “Olvidé mi contraseña”.
            </div>
          ) : completado ? (
            <div className="recovery-success" role="status">
              <span className="feature-icon"><Icon name="check" size={24} /></span>
              <h3>Contraseña actualizada</h3>
              <p>Ya puedes iniciar sesión con tu nueva contraseña. Las sesiones anteriores fueron cerradas.</p>
              <Link className="button button-primary button-block" to="/login">Iniciar sesión</Link>
            </div>
          ) : (
            <form className="auth-form" noValidate onSubmit={enviar}>
              <PasswordField
                autoComplete="new-password"
                describedBy="reset-password-hint"
                error={errores.contrasena}
                id="nuevaContrasena"
                label="Nueva contraseña"
                onChange={(evento) => {
                  setContrasena(evento.target.value)
                  setErrores((actual) => ({ ...actual, contrasena: undefined }))
                }}
                placeholder="Nueva contraseña"
                value={contrasena}
              />
              <PasswordField
                autoComplete="new-password"
                error={errores.confirmacion}
                id="confirmarContrasena"
                label="Confirmar contraseña"
                onChange={(evento) => {
                  setConfirmacion(evento.target.value)
                  setErrores((actual) => ({ ...actual, confirmacion: undefined }))
                }}
                placeholder="Repite la contraseña"
                value={confirmacion}
              />
              <p className="field-hint" id="reset-password-hint">
                Mínimo {LONGITUD_MINIMA_CONTRASENA} caracteres. Se cerrarán tus sesiones anteriores.
              </p>
              <button className="button button-primary button-block" disabled={enviando} type="submit">
                {enviando ? <><span className="spinner spinner-small" /> Guardando.</> : <>Guardar contraseña <Icon name="arrow-right" size={18} /></>}
              </button>
            </form>
          )}

          <Link className="back-link" to="/login">
            <Icon name="arrow-left" size={16} /> Volver al acceso
          </Link>
        </div>
      </main>
    </div>
  )
}
