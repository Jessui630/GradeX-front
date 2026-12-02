import { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { contarNoLeidas } from '../features/notificaciones/notificaciones.api'
import { Icon } from './Icon'

export function MobileBottomNav({ enlaces }) {
  const [noLeidas, setNoLeidas] = useState(0)
  const tieneNotificaciones = enlaces.some((enlace) => enlace.to === '/app/notificaciones')

  useEffect(() => {
    if (!tieneNotificaciones) return undefined
    let activo = true

    function cargar() {
      contarNoLeidas()
        .then((resultado) => {
          if (activo) setNoLeidas(resultado.noLeidas ?? 0)
        })
        .catch(() => {
          // El contador no bloquea la navegación principal.
        })
    }

    cargar()
    const intervalo = window.setInterval(cargar, 60_000)
    return () => {
      activo = false
      window.clearInterval(intervalo)
    }
  }, [tieneNotificaciones])

  return (
    <nav aria-label="Navegación principal móvil" className="mobile-bottom-nav">
      <ul>
        {enlaces.map((enlace) => {
          const esNotificaciones = enlace.to === '/app/notificaciones'
          const etiqueta = esNotificaciones && noLeidas > 0
            ? `${enlace.label}, ${noLeidas} sin leer`
            : enlace.label
          return (
            <li key={enlace.to}>
              <NavLink
                aria-label={etiqueta}
                className={({ isActive }) => `mobile-nav-link${isActive ? ' is-active' : ''}`}
                end={enlace.end}
                title={enlace.label}
                to={enlace.to}
              >
                <Icon name={enlace.icon} size={22} />
                {esNotificaciones && noLeidas > 0 ? (
                  <span aria-hidden="true" className="mobile-nav-badge">
                    {noLeidas > 9 ? '9+' : noLeidas}
                  </span>
                ) : null}
              </NavLink>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
