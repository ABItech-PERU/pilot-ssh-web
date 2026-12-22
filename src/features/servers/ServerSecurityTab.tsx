import { useQuery } from '@tanstack/react-query'
import { FingerprintIcon, KeyRoundIcon, VideoIcon } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router'

import { SettingsRow, SettingsSection } from '@/components/settings-section'
import { Button } from '@/components/ui/button'
import * as credentialsApi from '@/features/credentials/api'
import * as organizationsApi from '@/features/organizations/api'
import { canManage, useCurrentOrganization } from '@/features/organizations/current'
import {
  describirLlaves,
  estadoDeLlave,
  isLlaveConAtencion,
  mensajeDeSeguridad,
} from '@/features/servers/key-security'
import { KeysSheet } from '@/features/servers/KeysSheet'
import { SecurityNotice } from '@/features/servers/SecurityNotice'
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
  const llavesConAtencion = lista.some((credencial) => isLlaveConAtencion(credencial))
  const resumenDeLlaves = describirLlaves(lista)
  const aviso = mensajeDeSeguridad(lista, server.has_host_key)
  const administra = canManage(
    organizations.find((una) => una.slug === server.organization_slug),
  )
  const graba = organizacion.data?.records_sessions

  return (
    <div className="max-w-3xl space-y-6">
      {aviso && (
        <SecurityNotice mensaje={aviso}>
          {llavesConAtencion && (
            <Button
              variant="outline"
              size="sm"
              className="max-sm:w-full"
              onClick={() => setLlavesAbiertas(true)}
            >
              Revisar llaves
            </Button>
          )}
        </SecurityNotice>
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
