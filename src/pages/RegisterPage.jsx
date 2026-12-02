import { useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Brand } from '../components/Brand'
import { Icon } from '../components/Icon'
import { PasswordField } from '../components/PasswordField'
import { TextField } from '../components/TextField'
import { ThemeToggle } from '../components/ThemeToggle'
import { useAuth } from '../features/auth/auth-context'
import {
  LONGITUD_MINIMA_CONTRASENA,
  validarRegistro,
} from '../features/auth/validation'
import { erroresDeCampo, mensajeDeError } from '../lib/errors'

const formularioInicial = {
  nombreCompleto: '',
  correo: '',
  contrasena: '',
  confirmacion: '',
}

const TIPOS_CUENTA = [
  {
    id: 'SOLICITANTE',
    titulo: 'Soy solicitante',
    descripcion: 'Quiero solicitar evaluaciones de productos y obtener certificados de calidad.',
    icon: 'box',
  },
  {
    id: 'ESPECIALISTA',
    titulo: 'Soy especialista',
    descripcion: 'Quiero evaluar productos y emitir dictámenes dentro de mis áreas de conocimiento.',
    icon: 'shield',
  },
]

export function RegisterPage() {
  const { usuario, cargando, registrar } = useAuth()
  const navigate = useNavigate()
  const [tipoCuenta, setTipoCuenta] = useState('SOLICITANTE')
  const [formulario, setFormulario] = useState(formularioInicial)
  const [errores, setErrores] = useState({})
  const [errorGeneral, setErrorGeneral] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [registroConfirmado, setRegistroConfirmado] = useState(false)
  const registroEnCursoRef = useRef(false)

  if (cargando) {
    return (
      <div className="page-loader" role="status">
        <span className="spinner" />
        <span>Comprobando tu sesión.</span>
      </div>
    )
  }

  if (usuario) return <Navigate replace to="/app" />

  function cambiar(campo) {
    return (evento) => {
      setFormulario((actual) => ({ ...actual, [campo]: evento.target.value }))
      setErrores((actual) => ({ ...actual, [campo]: undefined }))
      setErrorGeneral('')
    }
  }

  async function enviar(evento) {
    evento.preventDefault()
    const validacion = validarRegistro(formulario)
    setErrores(validacion)
    setErrorGeneral('')
    if (Object.keys(validacion).length > 0) return

    if (registroEnCursoRef.current) return
    registroEnCursoRef.current = true
    setEnviando(true)
    let registrado = false
    try {
      await registrar({
        nombreCompleto: formulario.nombreCompleto.trim(),
        correo: formulario.correo.trim(),
        contrasena: formulario.contrasena,
        tipoCuenta,
      })
      registrado = true
      setRegistroConfirmado(true)
      try {
        await navigate('/login', {
          replace: true,
          state: {
            registrado: true,
            correo: formulario.correo.trim(),
            tipoCuenta,
          },
        })
      } catch {
        setErrorGeneral(
          'La cuenta se creó correctamente, pero no pudimos completar la navegación. Recarga la página para iniciar sesión.',
        )
      }
    } catch (error) {
      const campos = erroresDeCampo(error)
      setErrores(campos)
      if (Object.keys(campos).length === 0) {
        setErrorGeneral(mensajeDeError(error))
      }
    } finally {
      if (!registrado) registroEnCursoRef.current = false
      setEnviando(false)
    }
  }

  const esEspecialista = tipoCuenta === 'ESPECIALISTA'

  return (
    <div className="auth-shell auth-shell-register">
      <div className="auth-theme"><ThemeToggle compact /></div>
      <aside className="auth-aside auth-aside-register">
        <Brand light to="/" />
        <div className="auth-aside-copy">
          <p className="eyebrow eyebrow-light">Únete a GradeX</p>
          <h1>{esEspecialista ? 'Comparte tu experiencia. Evalúa con criterio.' : 'Evalúa lo que importa. Certifica con confianza.'}</h1>
          <p>
            {esEspecialista
              ? 'Crea tu perfil profesional y solicita acreditación documental para evaluar productos.'
              : 'Registra tus productos, adjunta evidencia y recibe un certificado verificable.'}
          </p>
        </div>
        <ul className="auth-points">
          <li><Icon name="check" size={17} /> Proceso claro y trazable</li>
          <li><Icon name="shield" size={17} /> Documentos y datos protegidos</li>
          <li><Icon name="certificate" size={17} /> Certificados verificables</li>
        </ul>
        <p className="aside-footnote">GradeX · Evaluación de originalidad</p>
      </aside>

      <main className="auth-main" id="contenido-principal">
        <div className="auth-card auth-card-wide">
          <div className="auth-card-header">
            <span className="eyebrow">Cuenta</span>
            <h2>Crear cuenta</h2>
            <p>Elige cómo quieres usar GradeX. El registro público nunca crea administradores.</p>
          </div>

          {errorGeneral ? (
            <div className="alert alert-error" role="alert">
              <Icon name="alert" size={18} />
              {errorGeneral}
            </div>
          ) : null}

          <div aria-label="Tipo de cuenta" className="account-type-grid" role="radiogroup">
            {TIPOS_CUENTA.map((tipo) => (
              <button
                aria-checked={tipoCuenta === tipo.id}
                className={`account-type${tipoCuenta === tipo.id ? ' is-selected' : ''}`}
                key={tipo.id}
                onClick={() => {
                  setTipoCuenta(tipo.id)
                  setErrorGeneral('')
                }}
                role="radio"
                type="button"
              >
                <span className="feature-icon"><Icon name={tipo.icon} size={21} /></span>
                <span>
                  <strong>{tipo.titulo}</strong>
                  <small>{tipo.descripcion}</small>
                </span>
                {tipoCuenta === tipo.id ? <Icon name="check" size={18} /> : null}
              </button>
            ))}
          </div>

          {esEspecialista ? (
            <div className="alert alert-info">
              <Icon name="info" size={18} />
              Tu cuenta de especialista quedará pendiente de acreditación. Podrás completar tu perfil y adjuntar documentos; no recibirás evaluaciones hasta que un administrador apruebe tu solicitud.
            </div>
          ) : null}

          <form className="auth-form" noValidate onSubmit={enviar}>
            <TextField
              autoComplete="name"
              error={errores.nombreCompleto}
              id="nombreCompleto"
              label="Nombre completo"
              onChange={cambiar('nombreCompleto')}
              placeholder="Nombre y apellidos"
              value={formulario.nombreCompleto}
            />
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
            <div className="form-grid">
              <PasswordField
                autoComplete="new-password"
                describedBy="contrasena-hint"
                error={errores.contrasena}
                id="contrasena"
                label="Contraseña"
                onChange={cambiar('contrasena')}
                placeholder="Contraseña"
                value={formulario.contrasena}
              />
              <PasswordField
                autoComplete="new-password"
                describedBy="contrasena-hint"
                error={errores.confirmacion}
                id="confirmacion"
                label="Confirmar contraseña"
                onChange={cambiar('confirmacion')}
                placeholder="Confirmar contraseña"
                value={formulario.confirmacion}
              />
              <p className="field-hint password-hint" id="contrasena-hint">
                Mínimo {LONGITUD_MINIMA_CONTRASENA} caracteres. Los espacios cuentan.
              </p>
            </div>

            <button
              className="button button-primary button-block button-large"
              disabled={enviando || registroConfirmado}
              type="submit"
            >
              {enviando ? (
                <><span className="spinner spinner-small" /> Creando cuenta.</>
              ) : (
                <>Crear cuenta <Icon name="arrow-right" size={18} /></>
              )}
            </button>
          </form>

          <p className="auth-switch">
            ¿Ya tienes cuenta? <Link to="/login">Iniciar sesión</Link>
          </p>

          <Link className="back-link" to="/">
            <Icon name="arrow-left" size={16} /> Volver al inicio
          </Link>
        </div>
      </main>
    </div>
  )
}
