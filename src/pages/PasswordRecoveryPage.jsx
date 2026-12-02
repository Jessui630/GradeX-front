import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Brand } from '../components/Brand'
import { Icon } from '../components/Icon'
import { TextField } from '../components/TextField'
import { ThemeToggle } from '../components/ThemeToggle'
import { solicitarRecuperacion } from '../features/auth/recuperacion.api'
import { erroresDeCampo, mensajeDeError } from '../lib/errors'

export function PasswordRecoveryPage() {
  const [correo, setCorreo] = useState('')
  const [enviado, setEnviado] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  const [errorCorreo, setErrorCorreo] = useState('')

  async function enviar(evento) {
    evento.preventDefault()
    setError('')
    setErrorCorreo('')
    const valor = correo.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor)) {
      setErrorCorreo('Escribe un correo electrónico válido.')
      return
    }
    setEnviando(true)
    try {
      await solicitarRecuperacion(valor)
      setEnviado(true)
    } catch (fallo) {
      const campos = erroresDeCampo(fallo)
      setErrorCorreo(campos.correo ?? '')
      if (!campos.correo) setError(mensajeDeError(fallo))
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
          <p className="eyebrow eyebrow-light">Recuperación</p>
          <h1>Vuelve a tu cuenta sin perder tu historial.</h1>
          <p>Te enviaremos un enlace seguro y temporal para crear una nueva contraseña.</p>
        </div>
        <p className="aside-footnote">GradeX · Evaluación de originalidad</p>
      </aside>

      <main className="auth-main" id="contenido-principal">
        <div className="auth-card">
          <div className="auth-card-header">
            <span className="eyebrow">Acceso seguro</span>
            <h2>Recuperar contraseña</h2>
            <p>Escribe el correo de tu cuenta GradeX.</p>
          </div>

          {error ? <div className="alert alert-error" role="alert"><Icon name="alert" size={18} />{error}</div> : null}

          {enviado ? (
            <div className="recovery-success" role="status">
              <span className="feature-icon"><Icon name="mail" size={24} /></span>
              <h3>Revisa tu correo</h3>
              <p>
                Si el correo está registrado, recibirás un enlace para restablecer tu
                contraseña. El enlace vence en 30 minutos y solo puede usarse una vez.
              </p>
              <p className="field-hint">
                Revisa también la carpeta de spam. Por seguridad no confirmamos si el correo existe.
              </p>
              <Link className="button button-primary button-block" to="/login">
                Volver a iniciar sesión
              </Link>
            </div>
          ) : (
            <form className="auth-form" noValidate onSubmit={enviar}>
              <TextField
                autoComplete="email"
                error={errorCorreo}
                id="correoRecuperacion"
                label="Correo electrónico"
                onChange={(evento) => {
                  setCorreo(evento.target.value)
                  setErrorCorreo('')
                }}
                placeholder="nombre@correo.com"
                type="email"
                value={correo}
              />
              <button className="button button-primary button-block" disabled={enviando} type="submit">
                {enviando ? <><span className="spinner spinner-small" /> Enviando.</> : <>Enviar enlace <Icon name="arrow-right" size={18} /></>}
              </button>
            </form>
          )}

          <p className="auth-switch">
            ¿Recordaste tu contraseña? <Link to="/login">Iniciar sesión</Link>
          </p>
          <Link className="back-link" to="/login">
            <Icon name="arrow-left" size={16} /> Volver al acceso
          </Link>
        </div>
      </main>
    </div>
  )
}
