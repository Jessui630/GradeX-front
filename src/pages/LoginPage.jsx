import { useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Brand } from '../components/Brand'
import { Icon } from '../components/Icon'
import { PasswordField } from '../components/PasswordField'
import { TextField } from '../components/TextField'
import { ThemeToggle } from '../components/ThemeToggle'
import { useAuth } from '../features/auth/auth-context'
import { validarInicioSesion } from '../features/auth/validation'
import { erroresDeCampo, mensajeDeError } from '../lib/errors'

export function LoginPage() {
  const { usuario, cargando, iniciarSesion } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [formulario, setFormulario] = useState({
    correo: location.state?.correo ?? '',
    contrasena: '',
  })
  const [errores, setErrores] = useState({})
  const [errorGeneral, setErrorGeneral] = useState('')
  const [enviando, setEnviando] = useState(false)
  const loginEnCursoRef = useRef(false)

  const destino = location.state?.from?.pathname ?? '/app'
  const registroExitoso = Boolean(location.state?.registrado)
  const [contrasenaActualizada] = useState(
    () => window.sessionStorage.getItem('gradex-contrasena-actualizada') === '1',
  )

  if (cargando) {
    return (
      <div className="page-loader" role="status">
        <span className="spinner" />
        <span>Comprobando tu sesión…</span>
      </div>
    )
  }

  if (usuario) return <Navigate replace to={destino} />

  function cambiar(campo) {
    return (evento) => {
      setFormulario((actual) => ({ ...actual, [campo]: evento.target.value }))
      setErrores((actual) => ({ ...actual, [campo]: undefined }))
      setErrorGeneral('')
    }
  }

  async function enviar(evento) {
    evento.preventDefault()
    const validacion = validarInicioSesion(formulario)
    setErrores(validacion)
    setErrorGeneral('')
    if (Object.keys(validacion).length > 0) return

    if (loginEnCursoRef.current) return
    loginEnCursoRef.current = true
    setEnviando(true)
    let autenticado = false
    try {
      await iniciarSesion({
        correo: formulario.correo.trim(),
        contrasena: formulario.contrasena,
      })
      autenticado = true
      window.sessionStorage.removeItem('gradex-contrasena-actualizada')
      try {
        await navigate(destino, { replace: true })
      } catch {
        setErrorGeneral(
          'Tu sesión se inició correctamente, pero no pudimos completar la navegación. Recarga la página para continuar.',
        )
      }
    } catch (error) {
      const campos = erroresDeCampo(error)
      setErrores(campos)
      if (Object.keys(campos).length === 0) {
        setErrorGeneral(mensajeDeError(error))
      }
    } finally {
      if (!autenticado) loginEnCursoRef.current = false
      setEnviando(false)
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-theme"><ThemeToggle compact /></div>
      <aside className="auth-aside">
        <Brand light to="/" />
        <div className="auth-aside-copy">
          <p className="eyebrow eyebrow-light">Acceso</p>
          <h1>Tus evaluaciones, en un solo lugar.</h1>
          <p>Revisa tus solicitudes y resultados cuando quieras.</p>
        </div>
        <ul className="aside-points">
          <li>
            <Icon name="check" size={17} /> Acceso con tu cuenta
          </li>
          <li>
            <Icon name="check" size={17} /> Sesión protegida
          </li>
          <li>
            <Icon name="check" size={17} /> Tus datos, bajo control
          </li>
        </ul>
        <p className="aside-footnote">GradeX · Evaluación de originalidad</p>
      </aside>

      <main className="auth-main" id="contenido-principal">
        <div className="auth-card">
          <div className="auth-card-header">
            <span className="eyebrow">Tu cuenta</span>
            <h2>Inicia sesión</h2>
            <p>Ingresa con tu correo y contraseña.</p>
          </div>

          {registroExitoso ? (
            <div className="alert alert-success" role="status">
              <Icon name="check" size={18} />
              {location.state?.tipoCuenta === 'ESPECIALISTA'
                ? 'Cuenta de especialista creada. Inicia sesión y completa tu acreditación.'
                : 'Cuenta creada correctamente. Ya puedes iniciar sesión.'}
            </div>
          ) : null}

          {contrasenaActualizada ? (
            <div className="alert alert-success" role="status">
              <Icon name="check" size={18} />
              Contraseña actualizada. Inicia sesión nuevamente.
            </div>
          ) : null}

          {errorGeneral ? (
            <div className="alert alert-error" role="alert">
              <Icon name="alert" size={18} />
              {errorGeneral}
            </div>
          ) : null}

          <form className="auth-form" noValidate onSubmit={enviar}>
            <TextField
              autoComplete="email"
              error={errores.correo}
              id="correo"
              label="Correo electrónico"
              onChange={cambiar('correo')}
              placeholder="nombre@correo.com"
              type="email"
              value={formulario.correo}
            />
            <PasswordField
              autoComplete="current-password"
              error={errores.contrasena}
              id="contrasena"
              label="Contraseña"
              onChange={cambiar('contrasena')}
              placeholder="Tu contraseña"
              value={formulario.contrasena}
            />

            <div className="auth-inline-link">
              <Link to="/recuperar">¿Olvidaste tu contraseña?</Link>
            </div>

            <button className="button button-primary button-block" disabled={enviando} type="submit">
              {enviando ? (
                <>
                  <span className="spinner spinner-small" /> Iniciando sesión…
                </>
              ) : (
                <>
                  Entrar a GradeX <Icon name="arrow-right" size={18} />
                </>
              )}
            </button>
          </form>

          <p className="auth-switch">
            ¿Todavía no tienes cuenta?{' '}
            <Link to="/registro">Crear una cuenta</Link>
          </p>

          <Link className="back-link" to="/">
            <Icon name="arrow-left" size={16} /> Volver al inicio
          </Link>
        </div>
      </main>
    </div>
  )
}
