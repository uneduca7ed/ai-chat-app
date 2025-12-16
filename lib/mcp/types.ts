import type { Tool, Prompt, Resource } from '@modelcontextprotocol/sdk/types.js'

export type TransportType = 'stdio' | 'streamable-http'

/** MCP 서버 설정 (localStorage에 저장) */
export interface MCPServerConfig {
  id: string
  name: string
  transport: TransportType
  // STDIO transport
  command?: string
  args?: string[]
  env?: Record<string, string>
  // Streamable HTTP transport
  url?: string
}

/** MCP 서버 연결 상태 (런타임) */
export interface MCPServerStatus {
  id: string
  name: string
  connected: boolean
  error?: string
  tools: Tool[]
  prompts: Prompt[]
  resources: Resource[]
}

/** API 응답 타입 */
export interface MCPApiResponse<T = unknown> {
  success: boolean
  data?: T
  error?: string
}

/** Tool 실행 요청 */
export interface ExecuteToolRequest {
  serverId: string
  toolName: string
  args: Record<string, unknown>
}

/** Prompt 조회 요청 */
export interface GetPromptRequest {
  serverId: string
  promptName: string
  args?: Record<string, string>
}

/** Resource 읽기 요청 */
export interface ReadResourceRequest {
  serverId: string
  uri: string
}

/** 내보내기용 설정 형식 */
export interface MCPExportConfig {
  version: string
  servers: MCPServerConfig[]
  exportedAt: string
}

export type { Tool, Prompt, Resource }

