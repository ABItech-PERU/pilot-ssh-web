import { useQuery } from '@tanstack/react-query'
import { FingerprintIcon, KeyRoundIcon, TriangleAlertIcon, VideoIcon } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router'

import { SettingsRow, SettingsSection } from '@/components/settings-section'
import { Button } from '@/components/ui/button'
import * as credentialsApi from '@/features/credentials/api'
import * as organizationsApi from '@/features/organizations/api'
import { canManage, useCurrentOrganization } from '@/features/organizations/current'
import {
  describirLlaves,
  ESTADOS_DE_LLAVE,
  estadoDeLlave,
} from '@/features/servers/key-security'
import { KeysSheet } from '@/features/servers/KeysSheet'
import { SecurityStatus } from '@/features/servers/SecurityStatus'
import type { Server } from '@/types/api'

/** Los controles de seguridad del servidor. Cada uno abre su detalle, y uno
 *  nuevo es una fila más. */
export function ServerSecurityTab() {
  const server = useOutletContext<Server>()
  const navegar = useNavigate()
  const { organizations, setOrganization } = useCurrentOrganization()
  const [llavesAbiertas, setLlavesAbiertas] = useState(false)

  const filtros = { server_id: server.id, page_size: 100 }
  const credenciales = useQuery({
    queryKey: credentialsApi.clavesCredencial.todas(filtros),
    queryFn: () => credentialsApi.fetchCredentials(filtros),
    // Mientras una rota, la fila sigue su avance.
    refetchInterval: (consulta) =>
      consulta.state.data?.results.some(
        (credencial) => estadoDeLlave(credencial) === 'rotando',
      )
        ? 2000
        : false,
  })
  const organizacion = useQuery({
    queryKey: organizationsApi.clavesOrganizacion.detalle(server.organization_slug),
    queryFn: () => organizationsApi.fetchOrganization(server.organization_slug),
  })

  const lista = credenciales.data?.results ?? server.users
  const llavesConAtencion = lista.some(
    (credencial) => ESTADOS_DE_LLAVE[estadoDeLlave(credencial)].tono === 'atencion',
  )
  const resumenDeLlaves = describirLlaves(lista)
  const administra = canManage(
    organizations.find((una) => una.slug === server.organization_slug),
  )
  const graba = organizacion.data?.records_sessions

  return (
    <div className="max-w-3xl space-y-6">
      {(llavesConAtencion || !server.has_host_key) && (
        <div className="border-warning/40 bg-warning/10 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4">
          <p className="flex min-w-0 items-start gap-2 text-sm">
            <TriangleAlertIcon
              className="text-warning mt-0.5 size-4 shrink-0"
              aria-hidden
            />
            {llavesConAtencion
              ? resumenDeLlaves
              : 'Abra una terminal una vez para fijar la llave de host.'}
          </p>
          {llavesConAtencion && (
            <Button
              size="sm"
              className="max-sm:w-full"
              onClick={() => setLlavesAbiertas(true)}
            >
              Revisar llaves
            </Button>
          )}
        </div>
      )}

      <SettingsSection titulo="Controles de seguridad">
        <SettingsRow
          icono={KeyRoundIcon}
          etiqueta="Llaves SSH"
          pista={resumenDeLlaves}
          accion="Revisar"
          onEditar={() => setLlavesAbiertas(true)}
        >
          <SecurityStatus
            className="text-foreground"
            tono={llavesConAtencion ? 'atencion' : lista.length > 0 ? 'ok' : 'neutro'}
            texto={
              llavesConAtencion ? 'Atención' : lista.length > 0 ? 'Al día' : 'Sin llaves'
            }
          />
        </SettingsRow>
        <SettingsRow
          icono={FingerprintIcon}
          etiqueta="Llave de host"
          pista={
            server.has_host_key
              ? 'Pilot verifica la identidad del servidor en cada conexión.'
              : 'Se fija al abrir la primera terminal.'
          }
        >
          <SecurityStatus
            className="text-foreground"
            tono={server.has_host_key ? 'ok' : 'atencion'}
            texto={server.has_host_key ? 'Fijada' : 'Sin fijar'}
          />
        </SettingsRow>
        <SettingsRow
          icono={VideoIcon}
          etiqueta="Grabación de las terminales"
          pista="Se configura en la organización."
          accion="Configurar"
          onEditar={
            administra
              ? () => {
                  setOrganization(server.organization_slug)
                  navegar('/app/organization')
                }
              : undefined
          }
        >
          {graba === undefined ? (
            <span className="text-muted-foreground">…</span>
          ) : (
            <SecurityStatus
              className="text-foreground"
              tono={graba ? 'ok' : 'neutro'}
              texto={graba ? 'Activada' : 'Desactivada'}
            />
          )}
        </SettingsRow>
      </SettingsSection>

      <KeysSheet
        credenciales={lista}
        servidor={server.name}
        open={llavesAbiertas}
        onOpenChange={setLlavesAbiertas}
      />
    </div>
  )
}
