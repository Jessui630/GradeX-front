import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { Brand } from '../components/Brand'
import { Icon } from '../components/Icon'
import { InstallPwaButton } from '../components/InstallPwa'
import { MobileBottomNav } from '../components/MobileBottomNav'
import { NotificationsLink } from '../components/NotificationsLink'
import { ThemeToggle } from '../components/ThemeToggle'
import { UserMenu } from '../components/UserMenu'
import { obtenerMiAcreditacion } from '../features/acreditaciones/acreditaciones.api'
import { useAuth } from '../features/auth/auth-context'
import { ROLE, tieneRol } from '../features/auth/roles'
import { enlacesEscritorio, enlacesMoviles } from '../features/navigation/workspaceNavigation'

export function AppShell() {
  const { usuario, cerrarSesion, errorSesion } = useAuth()
  const navigate = useNavigate()
  const [saliendo, setSaliendo] = useState(false)
  const [errorNavegacion, setErrorNavegacion] = useState('')
  const [estadoAcreditacion, setEstadoAcreditacion] = useState(null)
  const logoutEnCursoRef = useRef(false)

  useEffect(() => {
    let activo = true
    if (!tieneRol(usuario, ROLE.ESPECIALISTA)) {
      return undefined
    }

    obtenerMiAcreditacion()
      .then((datos) => {
        if (activo) setEstadoAcreditacion(datos?.estadoAcreditacion ?? null)
      })
      .catch(() => {
        if (activo) setEstadoAcreditacion(null)
      })

    return () => {
      activo = false
    }
  }, [usuario])

  const especialistaAcreditado = estadoAcreditacion === 'ACREDITADO'
  const enlaces = enlacesEscritorio(usuario, especialistaAcreditado)
  const enlacesMobile = enlacesMoviles(usuario, especialistaAcreditado)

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

        <nav aria-label="Navegación principal" className="workspace-nav" id="navegacion-principal">
          {enlaces.map((enlace) => (
            <NavLink
              className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`}
              end={enlace.end}
              key={enlace.to}
              to={enlace.to}
            >
              <Icon name={enlace.icon} size={18} />
              {enlace.label}
            </NavLink>
          ))}
          <NotificationsLink />
        </nav>

        <div className="workspace-header-actions">
          <div className="sidebar-control-row">
            <InstallPwaButton compact />
            <ThemeToggle />
          </div>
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

      <MobileBottomNav enlaces={enlacesMobile} />
    </div>
  )
}
