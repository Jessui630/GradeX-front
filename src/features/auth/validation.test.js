import { expect, it } from 'vitest'
import assert from 'node:assert/strict'
import {
  normalizarNfc,
  validarContrasena,
  validarCorreo,
  validarInicioSesion,
  validarNombre,
  validarRegistro,
} from './validation.js'

it('acepta un nombre con contenido', () => {
  assert.equal(validarNombre('  Nombre de prueba  '), null)
  assert.match(validarNombre('   '), /nombre/i)
})

it('rechaza correos inválidos y acepta uno ASCII', () => {
  assert.equal(validarCorreo('usuario@example.com'), null)
  assert.match(validarCorreo('usuario'), /válido/i)
  assert.match(validarCorreo('usuario@example'), /válido/i)
})

it('exige contraseña de al menos 15 puntos Unicode', () => {
  assert.match(validarContrasena('corta'), /15/)
  assert.equal(validarContrasena('Una frase de prueba larga'), null)
})

it('conserva espacios y normaliza NFC para contar', () => {
  const descompuesta = '  frase larga e\u0301 de prueba  '
  assert.equal(validarContrasena(descompuesta), null)
  assert.equal(normalizarNfc(descompuesta), '  frase larga é de prueba  ')
})

it('rechaza caracteres de control', () => {
  assert.match(validarContrasena('frase con control\u0007 larga'), /no permitidos/)
})

it('valida confirmación de contraseña', () => {
  const errores = validarRegistro({
    nombreCompleto: 'Nombre',
    correo: 'usuario@example.com',
    contrasena: 'Una frase de prueba larga',
    confirmacion: 'Otra frase distinta',
  })
  assert.match(errores.confirmacion, /no coinciden/)
})

it('login exige correo y contraseña', () => {
  const errores = validarInicioSesion({ correo: '', contrasena: '' })
  assert.ok(errores.correo)
  assert.ok(errores.contrasena)
})


it('cubre límites y errores de confirmación', () => {
  expect(validarNombre('x'.repeat(151))).toMatch(/hasta 150/)
  expect(validarCorreo('x'.repeat(255))).toBe('El correo es demasiado largo.')
  expect(validarCorreo('sin-arroba')).toMatch(/válido/)
  expect(validarContrasena('x'.repeat(129))).toMatch(/hasta 128/)
  expect(validarContrasena('x'.repeat(14))).toMatch(/al menos 15/)
  expect(validarContrasena('x'.repeat(15) + '\u0001')).toBe('La contraseña contiene caracteres no permitidos.')
  expect(validarRegistro({
    nombreCompleto: 'Nombre',
    correo: 'correo@example.com',
    contrasena: 'Contraseña de prueba 2026',
    confirmacion: 'Otra contraseña 2026',
  })).toEqual({ confirmacion: 'Las contraseñas no coinciden.' })
  expect(validarRegistro({
    nombreCompleto: '',
    correo: '',
    contrasena: '',
    confirmacion: '',
  })).toEqual({
    nombreCompleto: 'Escribe tu nombre completo.',
    correo: 'Escribe tu correo electrónico.',
    contrasena: 'Escribe una contraseña.',
    confirmacion: 'Confirma tu contraseña.',
  })
  expect(validarInicioSesion({ correo: '', contrasena: '' })).toEqual({
    correo: 'Escribe tu correo electrónico.',
    contrasena: 'Escribe tu contraseña.',
  })
})
