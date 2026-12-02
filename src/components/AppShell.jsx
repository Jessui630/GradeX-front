import { useRef, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { Brand } from '../components/Brand'
import { Icon } from '../components/Icon'
import { InstallPwaButton } from '../components/InstallPwa'
import { NotificationsLink } from '../components/NotificationsLink'
import { ThemeToggle } from '../components/ThemeToggle'
import { UserMenu } from '../components/UserMenu'
import { useAuth } from '../features/auth/auth-context'
import { etiquetaRol, ROLE, tieneRol } from '../features/auth/roles'
import { iniciales } from '../lib/iniciales'

export function AppShell() {
  const { usuario, cerrarSesion, errorSesion } = useAuth()
  const navigate = useNavigate()
  const [menuAbierto, setMenuAbierto] = useState(false)
  const [saliendo, setSaliendo] = useState(false)
  const [errorNavegacion, setErrorNavegacion] = useState('')
  const logoutEnCursoRef = useRef(false)

  const enlaces = [{ to: '/app', label: 'Resumen', icon: 'layout-dashboard', end: true }]

  if (tieneRol(usuario, ROLE.SOLICITANTE)) {
    enlaces.push({
      to: '/app/evaluaciones/nueva',
      label: 'Nueva evaluación',
      icon: 'file-plus',
    })
    enlaces.push({ to: '/app/solicitudes', label: 'Mis solicitudes', icon: 'clipboard-list' })
    enlaces.push({ to: '/app/certificados', label: 'Mis certificados', icon: 'award' })
  }
  if (tieneRol(usuario, ROLE.ESPECIALISTA)) {
    enlaces.push({ to: '/app/especialista', label: 'Asignaciones', icon: 'clipboard-list' })
    enlaces.push({ to: '/app/especialista/acreditacion', label: 'Mi acreditación', icon: 'badge-check' })
  }
  if (tieneRol(usuario, ROLE.ADMINISTRADOR)) {
    enlaces.push({ to: '/app/administracion', label: 'Administración', icon: 'shield-check' })
  }
  enlaces.push({ to: '/app/perfil', label: 'Perfil', icon: 'user-round' })

  async function salir() {
    if (logoutEnCursoRef.current) return
    logoutEnCursoRef.current = true
    setSaliendo(true)
    setErrorNavegacion('')
    try {
      await cerrarSesion()
    } catch {
      // La sesión local se limpia aunque el servidor no responda; el usuario vuelve al acceso.
    }

    try {
      await navigate('/login', { replace: true })
    } catch {
      setErrorNavegacion(
        'La sesión se cerró, pero no pudimos completar la navegación. Recarga la página para continuar.',
      )
      setSaliendo(false)
    }
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#contenido-principal">
        Saltar al contenido
      </a>

      <header className="workspace-header">
        <Brand to="/app" />
        <button
          aria-controls="navegacion-principal"
          aria-expanded={menuAbierto}
          aria-label={menuAbierto ? 'Cerrar menú' : 'Abrir menú'}
          className="icon-button menu-toggle"
          onClick={() => setMenuAbierto((abierto) => !abierto)}
          type="button"
        >
          <Icon name={menuAbierto ? 'close' : 'menu'} />
        </button>

        <nav
          aria-label="Navegación principal"
          className={`workspace-nav${menuAbierto ? ' is-open' : ''}`}
          id="navegacion-principal"
        >
          {enlaces.map((enlace) => (
            <NavLink
              className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`}
              end={enlace.end}
              key={enlace.to}
              onClick={() => setMenuAbierto(false)}
              to={enlace.to}
            >
              <Icon name={enlace.icon} size={18} />
              {enlace.label}
            </NavLink>
          ))}
          <NotificationsLink onClick={() => setMenuAbierto(false)} />

          <div className="mobile-account">
            <div className="mobile-account-identity">
              <span aria-hidden="true" className="avatar">
                {iniciales(usuario?.nombreCompleto ?? '')}
              </span>
              <span>
                <strong>{usuario?.nombreCompleto}</strong>
                <small>{usuario?.roles?.map(etiquetaRol).join(' · ')}</small>
              </span>
            </div>
            <button
              className="nav-link nav-logout"
              disabled={saliendo}
              onClick={salir}
              type="button"
            >
              <Icon name="log-out" size={18} />
              {saliendo ? 'Saliendo…' : 'Cerrar sesión'}
            </button>
          </div>
        </nav>

        <div className="workspace-header-actions">
          <InstallPwaButton compact />
          <ThemeToggle />
          <UserMenu onLogout={salir} saliendo={saliendo} usuario={usuario} />
        </div>
      </header>

      {errorSesion ? (
        <div className="session-warning" role="status">
          <Icon name="alert" size={18} />
          {errorSesion}
        </div>
      ) : null}

      {errorNavegacion ? (
        <div className="session-warning" role="alert">
          <Icon name="alert" size={18} />
          {errorNavegacion}
        </div>
      ) : null}

      <main className="workspace-main" id="contenido-principal">
        <Outlet />
      </main>

      <footer className="workspace-footer">
        <span>GradeX · Evaluación de originalidad</span>
        <Link to="/">Inicio</Link>
      </footer>
    </div>
  )
}

