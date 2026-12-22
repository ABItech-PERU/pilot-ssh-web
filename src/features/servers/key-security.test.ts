import { describe, expect, it } from 'vitest'

import {
  accionDeLlave,
  contarPendientes,
  describirLlaves,
  estadoDeLlave,
  isLlaveConAtencion,
  mensajeDeSeguridad,
  pasosDeRotacion,
  tipoDeLlave,
} from '@/features/servers/key-security'
import type { KeyRotation, ServerUser } from '@/types/api'

const AHORA = new Date('2026-12-02T12:00:00Z')

function credencial(cambios: Partial<ServerUser> = {}): ServerUser {
  return {
    auth_type: 'key',
    public_key: 'ssh-ed25519 AAAAC3Nza pilotssh:1',
    key_rotation_due_at: null,
    last_key_rotation: null,
    ...cambios,
  } as ServerUser
}

function rotacion(cambios: Partial<KeyRotation>): KeyRotation {
  return {
    id: 'r1',
    status: 'en_curso',
    step: 'generar',
    error: '',
    old_fingerprint: '',
    new_fingerprint: '',
    created_at: AHORA.toISOString(),
    finished_at: null,
    ...cambios,
  }
}

describe('estadoDeLlave', () => {
  it('una credencial con contraseña pide pasar a llave', () => {
    expect(estadoDeLlave(credencial({ auth_type: 'password' }), AHORA)).toBe('contrasena')
  })

  it('una rotación en curso manda sobre lo demás', () => {
    const rotando = credencial({
      auth_type: 'password',
      last_key_rotation: { id: 'r1', status: 'pendiente', step: 'generar', error: '' },
    })

    expect(estadoDeLlave(rotando, AHORA)).toBe('rotando')
  })

  it('la última rotación fallida se dice', () => {
    const fallida = credencial({
      last_key_rotation: { id: 'r1', status: 'fallida', step: 'instalar', error: 'x' },
    })

    expect(estadoDeLlave(fallida, AHORA)).toBe('fallida')
  })

  it('una rotación automática que ya pasó su fecha está vencida', () => {
    const vencida = credencial({ key_rotation_due_at: '2026-12-01T08:00:00Z' })

    expect(estadoDeLlave(vencida, AHORA)).toBe('vencida')
  })

  it('una llave con su próxima rotación por delante está al día', () => {
    const programada = credencial({ key_rotation_due_at: '2027-03-01T08:00:00Z' })

    expect(estadoDeLlave(programada, AHORA)).toBe('al-dia')
  })
})

describe('contarPendientes', () => {
  it('cuenta las credenciales que piden atención y la llave de host sin fijar', () => {
    const credenciales = [
      credencial({ auth_type: 'password' }),
      credencial({ key_rotation_due_at: '2026-11-30T08:00:00Z' }),
      credencial(),
    ]

    expect(contarPendientes(credenciales, false, AHORA)).toBe(3)
    expect(contarPendientes(credenciales, true, AHORA)).toBe(2)
  })
})

describe('tipoDeLlave', () => {
  it('nombra el algoritmo como lo conoce la industria', () => {
    expect(tipoDeLlave('ssh-ed25519 AAAA pilotssh:1')).toBe('Ed25519')
    expect(tipoDeLlave('ssh-rsa AAAA')).toBe('RSA')
    expect(tipoDeLlave('ecdsa-sha2-nistp256 AAAA')).toBe('ECDSA')
  })

  it('una llave importada no guarda su pública', () => {
    expect(tipoDeLlave('')).toBeNull()
  })
})

describe('pasosDeRotacion', () => {
  it('marca hechos los pasos anteriores y en curso el actual', () => {
    const estados = pasosDeRotacion(rotacion({ step: 'verificar' })).map(
      (paso) => paso.estado,
    )

    expect(estados).toEqual(['hecho', 'hecho', 'en-curso', 'pendiente'])
  })

  it('una fallida marca el paso en que se detuvo', () => {
    const estados = pasosDeRotacion(
      rotacion({ status: 'fallida', step: 'instalar' }),
    ).map((paso) => paso.estado)

    expect(estados).toEqual(['hecho', 'fallido', 'pendiente', 'pendiente'])
  })

  it('una hecha deja los cuatro pasos hechos', () => {
    const estados = pasosDeRotacion(rotacion({ status: 'hecha', step: 'retirar' })).map(
      (paso) => paso.estado,
    )

    expect(estados).toEqual(['hecho', 'hecho', 'hecho', 'hecho'])
  })

  it('sin rotación todavía, los cuatro esperan', () => {
    expect(pasosDeRotacion(null).map((paso) => paso.estado)).toEqual([
      'pendiente',
      'pendiente',
      'pendiente',
      'pendiente',
    ])
  })
})

describe('describirLlaves', () => {
  it('dice primero la rotación fallida', () => {
    const credenciales = [
      credencial({ auth_type: 'password', username: 'root' }),
      credencial({
        username: 'deploy',
        last_key_rotation: { id: 'r1', status: 'fallida', step: 'instalar', error: 'x' },
      }),
    ]

    expect(describirLlaves(credenciales, AHORA)).toBe('Falló la rotación de deploy.')
  })

  it('cuenta las que entran con contraseña', () => {
    const credenciales = [
      credencial({ auth_type: 'password', username: 'root' }),
      credencial({ auth_type: 'password', username: 'deploy' }),
    ]

    expect(describirLlaves(credenciales, AHORA)).toBe(
      '2 credenciales entran con contraseña.',
    )
  })

  it('con todo al día, cuántas hay', () => {
    expect(describirLlaves([credencial()], AHORA)).toBe('1 credencial con llave SSH.')
  })

  it('sin credenciales lo dice', () => {
    expect(describirLlaves([], AHORA)).toBe('Este servidor aún no tiene credenciales.')
  })
})

describe('isLlaveConAtencion', () => {
  it('una contraseña pide atención y una llave al día no', () => {
    expect(isLlaveConAtencion(credencial({ auth_type: 'password' }), AHORA)).toBe(true)
    expect(isLlaveConAtencion(credencial(), AHORA)).toBe(false)
  })
})

describe('accionDeLlave', () => {
  it('con contraseña ofrece pasar a llave; con llave, rotarla', () => {
    expect(accionDeLlave(credencial({ auth_type: 'password' }))).toBe('Pasar a llave SSH')
    expect(accionDeLlave(credencial())).toBe('Rotar llave')
  })
})

describe('mensajeDeSeguridad', () => {
  it('sin pendientes no hay aviso', () => {
    expect(mensajeDeSeguridad([credencial()], true, AHORA)).toBeNull()
  })

  it('las llaves van antes que la llave de host', () => {
    const credenciales = [credencial({ auth_type: 'password', username: 'root' })]

    expect(mensajeDeSeguridad(credenciales, false, AHORA)).toBe(
      'root entra con contraseña.',
    )
  })

  it('sin llave de host fijada dice cómo fijarla', () => {
    expect(mensajeDeSeguridad([credencial()], false, AHORA)).toBe(
      'Abra una terminal una vez para fijar la llave de host.',
    )
  })
})
