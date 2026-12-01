import { test, expect } from '@playwright/test'
import {
  concederRol,
  limpiarSolicitudesE2E,
  prepararEspecialista,
  prepararNotificacion,
  retirarRol,
} from './helpers/sql.mjs'

test.setTimeout(180_000)

const sufijo = Date.now()
const contrasena = 'GradeX-Cierre-flujo-2026'
const solicitanteCorreo = `e2e-cierre-solicitante-${sufijo}@example.test`
const especialistaCorreo = `e2e-cierre-especialista-${sufijo}@example.test`
const adminCorreo = `e2e-cierre-admin-${sufijo}@example.test`
const productoBorrador = `Borrador E2E ${sufijo}`

async function registrar(request, nombreCompleto, correo) {
  const respuesta = await request.post('/api/cuentas', {
    data: { nombreCompleto, correo, contrasena },
  })
  expect(respuesta.status(), await respuesta.text()).toBe(201)
}

async function iniciarSesion(page, correo) {
  await page.goto('/login')
  await page.getByLabel('Correo electrónico').fill(correo)
  await page.getByLabel('Contraseña', { exact: true }).fill(contrasena)
  await page.getByRole('button', { name: 'Entrar a GradeX' }).click()
  await expect(page).toHaveURL(/\/app/)
}

async function cerrarSesion(page) {
  await page.getByRole('button', { name: 'Menú de cuenta' }).click()
  await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click()
  await expect(page).toHaveURL(/\/login$/)
}

test.beforeAll(async ({ request }) => {
  limpiarSolicitudesE2E()
  await registrar(request, 'Solicitante E2E Cierre', solicitanteCorreo)
  await registrar(request, 'Especialista E2E Cierre', especialistaCorreo)
  await registrar(request, 'Administrador E2E Cierre', adminCorreo)
  concederRol(especialistaCorreo, 'Especialista')
  prepararEspecialista(especialistaCorreo)
  retirarRol(especialistaCorreo, 'Solicitante')
  concederRol(adminCorreo, 'Administrador')
  retirarRol(adminCorreo, 'Solicitante')
  prepararNotificacion(
    solicitanteCorreo,
    'Cambio de estado E2E 1',
    'Tu solicitud cambió de estado.',
  )
  prepararNotificacion(
    solicitanteCorreo,
    'Cambio de estado E2E 2',
    'Tu solicitud tiene una actualización.',
  )
})

test.afterAll(async () => {
  limpiarSolicitudesE2E()
})

test('protege rutas, separa roles y muestra errores de acceso', async ({ page }) => {
  await page.goto('/app')
  await expect(page).toHaveURL(/\/login$/)
  await page.goto('/app/notificaciones')
  await expect(page).toHaveURL(/\/login$/)

  await page.goto('/ruta-inexistente-e2e')
  await expect(page.getByRole('heading', { name: 'No encontramos esta página' })).toBeVisible()

  await page.goto('/login')
  await page.getByLabel('Correo electrónico').fill(solicitanteCorreo)
  await page.getByLabel('Contraseña', { exact: true }).fill('Clave-incorrecta-2026')
  await page.getByRole('button', { name: 'Entrar a GradeX' }).click()
  await expect(page.getByRole('alert')).toContainText(
    'El correo o la contraseña no son correctos.',
  )

  const nav = page.getByRole('navigation', { name: 'Navegación principal' })

  await iniciarSesion(page, solicitanteCorreo)
  await expect(nav.getByRole('link', { name: 'Nueva evaluación' })).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Mis solicitudes' })).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Mis certificados' })).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Asignaciones' })).toHaveCount(0)
  await expect(nav.getByRole('link', { name: 'Administración' })).toHaveCount(0)
  await page.goto('/app/administracion')
  await expect(
    page.getByRole('heading', { name: 'Esta área no está disponible para tu rol' }),
  ).toBeVisible()
  await page.goto('/app/especialista')
  await expect(
    page.getByRole('heading', { name: 'Esta área no está disponible para tu rol' }),
  ).toBeVisible()
  await cerrarSesion(page)

  await iniciarSesion(page, especialistaCorreo)
  await expect(nav.getByRole('link', { name: 'Asignaciones' })).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Administración' })).toHaveCount(0)
  await expect(nav.getByRole('link', { name: 'Mis solicitudes' })).toHaveCount(0)
  await page.goto('/app/administracion')
  await expect(
    page.getByRole('heading', { name: 'Esta área no está disponible para tu rol' }),
  ).toBeVisible()
  await cerrarSesion(page)

  await iniciarSesion(page, adminCorreo)
  await expect(nav.getByRole('link', { name: 'Administración' })).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Asignaciones' })).toHaveCount(0)
  await expect(nav.getByRole('link', { name: 'Mis solicitudes' })).toHaveCount(0)
  await page.goto('/app/solicitudes')
  await expect(
    page.getByRole('heading', { name: 'Esta área no está disponible para tu rol' }),
  ).toBeVisible()
  await cerrarSesion(page)
})

test('gestiona notificaciones no leídas', async ({ page }) => {
  await iniciarSesion(page, solicitanteCorreo)
  await page.getByRole('link', { name: /Notificaciones/ }).click()
  await expect(page.getByRole('heading', { name: 'Notificaciones' })).toBeVisible()
  await expect(page.locator('.notification-item')).toHaveCount(2)
  await expect(page.locator('.notification-item.is-unread')).toHaveCount(2)
  await expect(
    page.getByRole('button', { name: /Marcar todas como leídas/ }),
  ).toBeEnabled()

  await page.getByRole('button', { name: 'Marcar leída' }).first().click()
  await expect(page.locator('.notification-item.is-unread')).toHaveCount(1)

  await page.getByRole('button', { name: /Marcar todas como leídas/ }).click()
  await expect(page.locator('.notification-item.is-unread')).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: /Marcar todas como leídas/ }),
  ).toBeDisabled()

  await page.getByRole('button', { name: 'No leídas' }).click()
  await expect(page.getByRole('heading', { name: 'Sin notificaciones' })).toBeVisible()
  await page.getByRole('button', { name: 'Todas', exact: true }).click()
  await expect(page.locator('.notification-item')).toHaveCount(2)
  await cerrarSesion(page)
})

test('guarda y reanuda un borrador del solicitante', async ({ page }) => {
  await iniciarSesion(page, solicitanteCorreo)
  await page.getByRole('link', { name: 'Nueva evaluación' }).first().click()
  await expect(page).toHaveURL(/\/app\/evaluaciones\/nueva$/)
  await page.getByRole('button', { name: /Sneakers/ }).click()
  await page.getByLabel(/Nombre del producto/).fill(productoBorrador)
  await page.getByLabel('Modelo', { exact: true }).fill('Modelo borrador')
  await page.getByLabel('Descripción', { exact: true }).fill('Borrador E2E para reanudar.')
  await page.getByRole('button', { name: /Continuar a evidencia/ }).click()
  await expect(page.getByRole('heading', { name: 'Adjunta la evidencia' })).toBeVisible()
  await expect(page.locator('.draft-note')).toContainText('Borrador')

  await page.getByRole('link', { name: 'Mis solicitudes' }).first().click()
  await expect(page.getByRole('heading', { name: 'Mis solicitudes' })).toBeVisible()
  await page.getByRole('button', { name: 'Borradores' }).click()
  const tarjeta = page.locator('.request-card').filter({ hasText: productoBorrador })
  await expect(tarjeta).toBeVisible()
  await tarjeta.click()
  await expect(page.getByRole('heading', { name: productoBorrador })).toBeVisible()
  await page.getByRole('link', { name: /Continuar borrador/ }).click()
  await expect(page).toHaveURL(/\/app\/evaluaciones\/nueva\?borrador=\d+$/)
  await expect(page.getByRole('heading', { name: 'Adjunta la evidencia' })).toBeVisible()
  await expect(page.locator('.draft-note')).toContainText('Borrador')
  await page.getByRole('button', { name: 'Producto', exact: true }).click()
  await expect(page.getByLabel(/Nombre del producto/)).toHaveValue(productoBorrador)
  await cerrarSesion(page)
})
