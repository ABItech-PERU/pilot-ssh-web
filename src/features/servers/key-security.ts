import type {
  KeyRotation,
  KeyRotationDays,
  KeyRotationStep,
  ServerUser,
} from '@/types/api'

export type EstadoDeLlave = 'contrasena' | 'rotando' | 'fallida' | 'vencida' | 'al-dia'

export type Tono = 'ok' | 'atencion' | 'neutro'

export const ESTADOS_DE_LLAVE: Record<EstadoDeLlave, { texto: string; tono: Tono }> = {
  contrasena: { texto: 'Con contraseña', tono: 'atencion' },
  rotando: { texto: 'Rotando', tono: 'neutro' },
  fallida: { texto: 'Falló la rotación', tono: 'atencion' },
  vencida: { texto: 'Rotación vencida', tono: 'atencion' },
  'al-dia': { texto: 'Al día', tono: 'ok' },
}

/** Lo que dice cada credencial en la pestaña Seguridad. */
export function estadoDeLlave(credencial: ServerUser, ahora = new Date()): EstadoDeLlave {
  const ultima = credencial.last_key_rotation
  if (ultima?.status === 'pendiente' || ultima?.status === 'en_curso') return 'rotando'
  if (credencial.auth_type === 'password') return 'contrasena'
  if (ultima?.status === 'fallida') return 'fallida'
  const vence = credencial.key_rotation_due_at
  if (vence && new Date(vence) <= ahora) return 'vencida'
  return 'al-dia'
}

export function isLlaveConAtencion(credencial: ServerUser, ahora = new Date()): boolean {
  return ESTADOS_DE_LLAVE[estadoDeLlave(credencial, ahora)].tono === 'atencion'
}

/** El verbo de la acción de una credencial, igual en menús y en el panel. */
export function accionDeLlave(credencial: ServerUser): string {
  return credencial.auth_type === 'password' ? 'Pasar a llave SSH' : 'Rotar llave'
}

/** La cifra de la pestaña. Dentro del servidor las credenciales no traen su
 *  última rotación, pero una automática fallida ya deja la fecha vencida. */
export function contarPendientes(
  credenciales: ServerUser[],
  tieneLlaveDeHost: boolean,
  ahora = new Date(),
): number {
  const llaves = credenciales.filter((credencial) =>
    isLlaveConAtencion(credencial, ahora),
  ).length
  return llaves + (tieneLlaveDeHost ? 0 : 1)
}

const ALGORITMOS: [string, string][] = [
  ['ssh-ed25519', 'Ed25519'],
  ['ssh-rsa', 'RSA'],
  ['ecdsa-', 'ECDSA'],
]

/** El tipo sale de la pública. Una llave importada no la guarda. */
export function tipoDeLlave(publica: string): string | null {
  if (!publica) return null
  const prefijo = publica.split(' ')[0] ?? ''
  return ALGORITMOS.find(([inicio]) => prefijo.startsWith(inicio))?.[1] ?? prefijo
}

export const DIAS_DE_ROTACION: { valor: KeyRotationDays | null; texto: string }[] = [
  { valor: null, texto: 'Nunca' },
  { valor: 30, texto: 'Cada 30 días' },
  { valor: 90, texto: 'Cada 90 días (recomendado)' },
  { valor: 180, texto: 'Cada 180 días' },
  { valor: 365, texto: 'Cada 365 días' },
]

const PASOS: { paso: KeyRotationStep; texto: string }[] = [
  { paso: 'generar', texto: 'Generando llave Ed25519' },
  { paso: 'instalar', texto: 'Instalando en authorized_keys' },
  { paso: 'verificar', texto: 'Verificando acceso con la llave nueva' },
  { paso: 'retirar', texto: 'Retirando la llave anterior' },
]

export type EstadoDePaso = 'hecho' | 'en-curso' | 'fallido' | 'pendiente'

export function pasosDeRotacion(
  rotacion: KeyRotation | null,
): { paso: KeyRotationStep; texto: string; estado: EstadoDePaso }[] {
  const actual = rotacion ? PASOS.findIndex(({ paso }) => paso === rotacion.step) : -1

  return PASOS.map(({ paso, texto }, indice) => {
    let estado: EstadoDePaso = 'pendiente'
    if (rotacion?.status === 'hecha' || indice < actual) estado = 'hecho'
    else if (indice === actual)
      estado = rotacion?.status === 'fallida' ? 'fallido' : 'en-curso'
    return { paso, texto, estado }
  })
}

export function isRotacionTerminada(rotacion: KeyRotation | undefined): boolean {
  return rotacion?.status === 'hecha' || rotacion?.status === 'fallida'
}

function plural(cantidad: number, singular: string, varias: string): string {
  return cantidad === 1 ? singular : varias.replace('{n}', String(cantidad))
}

/** Lo primero que pide atención, o cuántas llaves hay si todo está al día. */
export function describirLlaves(credenciales: ServerUser[], ahora = new Date()): string {
  if (credenciales.length === 0) return 'Este servidor aún no tiene credenciales.'

  const con = (estado: EstadoDeLlave) =>
    credenciales.filter((credencial) => estadoDeLlave(credencial, ahora) === estado)
  const [fallida, ...otrasFallidas] = con('fallida')
  const [vencida, ...otrasVencidas] = con('vencida')
  const [conContrasena, ...otrasConContrasena] = con('contrasena')

  if (fallida) {
    return plural(
      otrasFallidas.length + 1,
      `Falló la rotación de ${fallida.username}.`,
      'Falló la rotación de {n} llaves.',
    )
  }
  if (vencida) {
    return plural(
      otrasVencidas.length + 1,
      `La rotación de ${vencida.username} está vencida.`,
      '{n} llaves tienen la rotación vencida.',
    )
  }
  if (conContrasena) {
    return plural(
      otrasConContrasena.length + 1,
      `${conContrasena.username} entra con contraseña.`,
      '{n} credenciales entran con contraseña.',
    )
  }
  return plural(
    credenciales.length,
    '1 credencial con llave SSH.',
    '{n} credenciales con llave SSH.',
  )
}

/** El aviso de un servidor, o null si nada pide atención. */
export function mensajeDeSeguridad(
  credenciales: ServerUser[],
  tieneLlaveDeHost: boolean,
  ahora = new Date(),
): string | null {
  if (credenciales.some((credencial) => isLlaveConAtencion(credencial, ahora))) {
    return describirLlaves(credenciales, ahora)
  }
  return tieneLlaveDeHost
    ? null
    : 'Abra una terminal una vez para fijar la llave de host.'
}
