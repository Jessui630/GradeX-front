import assert from 'node:assert/strict'
import { it } from 'vitest'
import { ApiError } from './ApiError.js'
import { erroresDeCampo, mensajeDeError } from './errors.js'

it('un 409 conserva el detalle del servidor y no lo confunde con el correo', () => {
  const error = new ApiError('La solicitud ya fue enviada.', { status: 409 })

  assert.equal(mensajeDeError(error), 'La solicitud ya fue enviada.')
  assert.doesNotMatch(mensajeDeError(error), /correo/i)
})

it('un 409 sin detalle invita a recargar sin mencionar el registro', () => {
  const mensaje = mensajeDeError(new ApiError('', { status: 409 }))

  assert.match(mensaje, /Recarga/i)
  assert.doesNotMatch(mensaje, /correo/i)
})

it('un 503 conserva el detalle operativo del servidor', () => {
  const error = new ApiError(
    'No fue posible guardar la evidencia. Intenta nuevamente.',
    { status: 503 },
  )

  assert.equal(mensajeDeError(error), error.message)
})

it('un mensaje técnico de 500 no se expone al usuario', () => {
  const error = new ApiError('An error occurred while processing your request.', {
    status: 500,
  })

  assert.equal(mensajeDeError(error), 'Ocurrió un error inesperado. Intenta nuevamente.')
})

it('traduce red, 429, 503 técnico y 409 sin detalle', () => {
  assert.equal(
    mensajeDeError(new ApiError('Failed to fetch', { status: 0 })),
    'No fue posible conectar con el servidor. Revisa tu conexión.',
  )
  assert.equal(
    mensajeDeError(new ApiError('Demasiadas solicitudes', { status: 429, retryAfter: '7' })),
    'Demasiadas solicitudes. Intenta de nuevo en 7 segundos.',
  )
  assert.equal(
    mensajeDeError(new ApiError('Internal Server Error', { status: 503 })),
    'El servicio no está disponible en este momento. Intenta nuevamente en breve.',
  )
  assert.match(
    mensajeDeError(new ApiError('', { status: 409 })),
    /Recarga/,
  )
  assert.equal(
    mensajeDeError(new Error('inesperado')),
    'Ocurrió un error inesperado. Intenta nuevamente.',
  )
})

it('extrae errores de campo solo de ApiError', () => {
  const error = new ApiError('Conflicto', {
    status: 409,
    errors: { correo: ['Duplicado'], estado: 'Inválido' },
  })
  assert.deepEqual(erroresDeCampo(error), {
    correo: 'Duplicado',
    estado: 'Inválido',
  })
  assert.deepEqual(erroresDeCampo(new Error('otro')), {})
  assert.equal(
    mensajeDeError(new ApiError('No disponible', { status: 503 })),
    'No disponible',
  )
})
