import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js'
import type {
  MCPServerConfig,
  MCPServerStatus,
  Tool,
  Prompt,
  Resource
} from './types'

interface ClientEntry {
  client: Client
  transport: Transport
  config: MCPServerConfig
  status: MCPServerStatus
}

// 타입 안전성을 위한 타입 가드
function isMCPClientManager(manager: unknown): manager is MCPClientManager {
  return manager !== null && 
         typeof manager === 'object' && 
         'getConnectedServerIds' in manager &&
         typeof (manager as { getConnectedServerIds?: unknown }).getConnectedServerIds === 'function'
}

/**
 * MCP Client Manager (싱글톤)
 * 서버별 MCP Client 인스턴스를 관리합니다.
 */
class MCPClientManager {
  private static instance: MCPClientManager
  private clients: Map<string, ClientEntry> = new Map()

  private constructor() {}

  static getInstance(): MCPClientManager {
    if (!MCPClientManager.instance) {
      MCPClientManager.instance = new MCPClientManager()
    }
    return MCPClientManager.instance
  }

  /** Transport 생성 */
  private createTransport(config: MCPServerConfig): Transport {
    if (config.transport === 'stdio') {
      if (!config.command) {
        throw new Error('STDIO transport에는 command가 필요합니다.')
      }
      return new StdioClientTransport({
        command: config.command,
        args: config.args ?? [],
        env: config.env
      })
    } else if (config.transport === 'streamable-http') {
      if (!config.url) {
        throw new Error('Streamable HTTP transport에는 url이 필요합니다.')
      }
      return new StreamableHTTPClientTransport(new URL(config.url))
    }
    throw new Error(`지원하지 않는 transport 타입: ${config.transport}`)
  }

  /** 서버 연결 */
  async connect(config: MCPServerConfig): Promise<MCPServerStatus> {
    // 이미 연결된 경우 기존 상태 반환
    const existing = this.clients.get(config.id)
    if (existing?.status.connected) {
      return existing.status
    }

    // 기존 연결이 있으면 정리
    if (existing) {
      await this.disconnect(config.id)
    }

    const client = new Client({
      name: `mcp-client-${config.id}`,
      version: '1.0.0'
    })

    const transport = this.createTransport(config)

    const status: MCPServerStatus = {
      id: config.id,
      name: config.name,
      connected: false,
      tools: [],
      prompts: [],
      resources: []
    }

    try {
      await client.connect(transport)
      status.connected = true

      // 서버 기능 목록 조회
      const [toolsRes, promptsRes, resourcesRes] = await Promise.allSettled([
        client.listTools(),
        client.listPrompts(),
        client.listResources()
      ])

      if (toolsRes.status === 'fulfilled') {
        status.tools = toolsRes.value.tools as Tool[]
      }
      if (promptsRes.status === 'fulfilled') {
        status.prompts = promptsRes.value.prompts as Prompt[]
      }
      if (resourcesRes.status === 'fulfilled') {
        status.resources = resourcesRes.value.resources as Resource[]
      }

      this.clients.set(config.id, {
        client,
        transport,
        config,
        status
      })

      return status
    } catch (error) {
      status.error =
        error instanceof Error ? error.message : '연결에 실패했습니다.'
      // 실패해도 status는 저장 (에러 표시용)
      this.clients.set(config.id, {
        client,
        transport,
        config,
        status
      })
      throw error
    }
  }

  /** 서버 연결 해제 */
  async disconnect(serverId: string): Promise<void> {
    const entry = this.clients.get(serverId)
    if (!entry) return

    try {
      await entry.client.close()
    } catch {
      // 연결 해제 에러 무시
    }

    this.clients.delete(serverId)
  }

  /** 모든 서버 연결 해제 */
  async disconnectAll(): Promise<void> {
    const ids = Array.from(this.clients.keys())
    await Promise.all(ids.map(id => this.disconnect(id)))
  }

  /** 서버 상태 조회 */
  getStatus(serverId: string): MCPServerStatus | undefined {
    return this.clients.get(serverId)?.status
  }

  /** 모든 서버 상태 조회 */
  getAllStatuses(): MCPServerStatus[] {
    return Array.from(this.clients.values()).map(entry => entry.status)
  }

  /** 연결된 서버 ID 목록 */
  getConnectedServerIds(): string[] {
    return Array.from(this.clients.entries())
      .filter(([, entry]) => entry.status.connected)
      .map(([id]) => id)
  }

  /** Tool 실행 */
  async callTool(
    serverId: string,
    toolName: string,
    args: Record<string, unknown>
  ): Promise<unknown> {
    const entry = this.clients.get(serverId)
    if (!entry || !entry.status.connected) {
      throw new Error(`서버 ${serverId}가 연결되어 있지 않습니다.`)
    }

    const result = await entry.client.callTool({
      name: toolName,
      arguments: args
    })
    return result
  }

  /** Prompt 조회 */
  async getPrompt(
    serverId: string,
    promptName: string,
    args?: Record<string, string>
  ): Promise<unknown> {
    const entry = this.clients.get(serverId)
    if (!entry || !entry.status.connected) {
      throw new Error(`서버 ${serverId}가 연결되어 있지 않습니다.`)
    }

    const result = await entry.client.getPrompt({
      name: promptName,
      arguments: args
    })
    return result
  }

  /** Resource 읽기 */
  async readResource(serverId: string, uri: string): Promise<unknown> {
    const entry = this.clients.get(serverId)
    if (!entry || !entry.status.connected) {
      throw new Error(`서버 ${serverId}가 연결되어 있지 않습니다.`)
    }

    const result = await entry.client.readResource({ uri })
    return result
  }

  /** 서버 기능 목록 새로고침 */
  async refreshCapabilities(serverId: string): Promise<MCPServerStatus> {
    const entry = this.clients.get(serverId)
    if (!entry || !entry.status.connected) {
      throw new Error(`서버 ${serverId}가 연결되어 있지 않습니다.`)
    }

    const [toolsRes, promptsRes, resourcesRes] = await Promise.allSettled([
      entry.client.listTools(),
      entry.client.listPrompts(),
      entry.client.listResources()
    ])

    if (toolsRes.status === 'fulfilled') {
      entry.status.tools = toolsRes.value.tools as Tool[]
    }
    if (promptsRes.status === 'fulfilled') {
      entry.status.prompts = promptsRes.value.prompts as Prompt[]
    }
    if (resourcesRes.status === 'fulfilled') {
      entry.status.resources = resourcesRes.value.resources as Resource[]
    }

    return entry.status
  }
}

// 싱글톤 인스턴스 내보내기 (전역 객체에 저장하여 Next.js 서버 인스턴스 간 공유)
declare global {
  // eslint-disable-next-line no-var
  var mcpClientManagerInstance: MCPClientManager | undefined
}

function getGlobalMCPManager(): MCPClientManager {
  if (typeof global !== 'undefined') {
    if (!global.mcpClientManagerInstance) {
      global.mcpClientManagerInstance = MCPClientManager.getInstance()
    }
    return global.mcpClientManagerInstance
  }
  // 클라이언트 사이드에서는 일반 싱글톤 사용
  return MCPClientManager.getInstance()
}

export const mcpClientManager = getGlobalMCPManager()

/** 연결된 모든 MCP Client 목록 가져오기 (Gemini 연동용) */
export function getConnectedClients(): Client[] {
  const manager = getGlobalMCPManager()
  if (!isMCPClientManager(manager)) {
    return []
  }
  
  const connectedIds = manager.getConnectedServerIds()
  const clients: Client[] = []
  
  // 리플렉션을 사용하여 private 필드 접근
  const managerAny = manager as unknown as { clients?: Map<string, ClientEntry> }
  const clientsMap = managerAny.clients
  
  if (!clientsMap) {
    return []
  }
  
  for (const id of connectedIds) {
    const entry = clientsMap.get(id)
    if (entry?.client) {
      clients.push(entry.client)
    }
  }
  
  return clients
}

