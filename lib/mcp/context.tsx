'use client'

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode
} from 'react'
import type {
  MCPServerConfig,
  MCPServerStatus,
  MCPApiResponse
} from './types'
import {
  loadServerConfigs,
  addServerConfig,
  removeServerConfig,
  saveServerConfigs
} from './storage'

interface MCPContextValue {
  /** localStorage에 저장된 서버 설정 목록 */
  configs: MCPServerConfig[]
  /** 런타임 서버 연결 상태 목록 */
  statuses: MCPServerStatus[]
  /** 로딩 상태 */
  loading: boolean
  /** 에러 메시지 */
  error: string | null
  /** 서버 설정 추가 */
  addServer: (config: MCPServerConfig) => void
  /** 서버 설정 삭제 */
  removeServer: (id: string) => Promise<void>
  /** 서버 연결 */
  connectServer: (config: MCPServerConfig) => Promise<MCPServerStatus | null>
  /** 서버 연결 해제 */
  disconnectServer: (serverId: string) => Promise<void>
  /** 상태 새로고침 */
  refreshStatuses: () => Promise<void>
  /** 설정 가져오기 (JSON 문자열) */
  importConfigs: (jsonStr: string) => void
  /** 설정 내보내기 (JSON 문자열 반환) */
  exportConfigs: () => string
  /** Tool 실행 */
  executeTool: (
    serverId: string,
    toolName: string,
    args: Record<string, unknown>
  ) => Promise<unknown>
  /** Prompt 조회 */
  getPrompt: (
    serverId: string,
    promptName: string,
    args?: Record<string, string>
  ) => Promise<unknown>
  /** Resource 읽기 */
  readResource: (serverId: string, uri: string) => Promise<unknown>
}

const MCPContext = createContext<MCPContextValue | null>(null)

export function MCPProvider({ children }: { children: ReactNode }) {
  const [configs, setConfigs] = useState<MCPServerConfig[]>([])
  const [statuses, setStatuses] = useState<MCPServerStatus[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // 초기 설정 로드
  useEffect(() => {
    const loaded = loadServerConfigs()
    setConfigs(loaded)
  }, [])

  // 서버 상태 조회
  const refreshStatuses = useCallback(async () => {
    try {
      const res = await fetch('/api/mcp/servers')
      const json: MCPApiResponse<MCPServerStatus[]> = await res.json()
      if (json.success && json.data) {
        setStatuses(json.data)
      }
    } catch (e) {
      console.error('Failed to refresh MCP statuses:', e)
    }
  }, [])

  // 주기적 상태 새로고침
  useEffect(() => {
    refreshStatuses()
    const interval = setInterval(refreshStatuses, 10000) // 10초마다
    return () => clearInterval(interval)
  }, [refreshStatuses])

  // 서버 설정 추가
  const addServer = useCallback((config: MCPServerConfig) => {
    const updated = addServerConfig(config)
    setConfigs(updated)
  }, [])

  // 서버 설정 삭제 (연결도 해제)
  const removeServer = useCallback(
    async (id: string) => {
      // 연결 해제 먼저
      try {
        await fetch('/api/mcp/disconnect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ serverId: id })
        })
      } catch {
        // 에러 무시
      }

      const updated = removeServerConfig(id)
      setConfigs(updated)
      await refreshStatuses()
    },
    [refreshStatuses]
  )

  // 서버 연결
  const connectServer = useCallback(
    async (config: MCPServerConfig): Promise<MCPServerStatus | null> => {
      setLoading(true)
      setError(null)

      try {
        const res = await fetch('/api/mcp/connect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(config)
        })

        const json: MCPApiResponse<MCPServerStatus> = await res.json()

        if (!json.success) {
          setError(json.error || '연결에 실패했습니다.')
          return null
        }

        await refreshStatuses()
        return json.data || null
      } catch (e) {
        const msg = e instanceof Error ? e.message : '연결에 실패했습니다.'
        setError(msg)
        return null
      } finally {
        setLoading(false)
      }
    },
    [refreshStatuses]
  )

  // 서버 연결 해제
  const disconnectServer = useCallback(
    async (serverId: string) => {
      setLoading(true)
      setError(null)

      try {
        const res = await fetch('/api/mcp/disconnect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ serverId })
        })

        const json: MCPApiResponse = await res.json()

        if (!json.success) {
          setError(json.error || '연결 해제에 실패했습니다.')
        }

        await refreshStatuses()
      } catch (e) {
        const msg = e instanceof Error ? e.message : '연결 해제에 실패했습니다.'
        setError(msg)
      } finally {
        setLoading(false)
      }
    },
    [refreshStatuses]
  )

  // 설정 가져오기
  const handleImportConfigs = useCallback((jsonStr: string) => {
    try {
      const data = JSON.parse(jsonStr)
      if (!data.version || !Array.isArray(data.servers)) {
        throw new Error('잘못된 설정 파일 형식입니다.')
      }
      saveServerConfigs(data.servers)
      setConfigs(data.servers)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : '설정 가져오기에 실패했습니다.')
    }
  }, [])

  // 설정 내보내기
  const handleExportConfigs = useCallback((): string => {
    const exportData = {
      version: '1.0.0',
      servers: configs,
      exportedAt: new Date().toISOString()
    }
    return JSON.stringify(exportData, null, 2)
  }, [configs])

  // Tool 실행
  const executeTool = useCallback(
    async (
      serverId: string,
      toolName: string,
      args: Record<string, unknown>
    ): Promise<unknown> => {
      const res = await fetch('/api/mcp/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'tool',
          payload: { serverId, toolName, args }
        })
      })

      const json: MCPApiResponse = await res.json()
      if (!json.success) {
        throw new Error(json.error || 'Tool 실행에 실패했습니다.')
      }
      return json.data
    },
    []
  )

  // Prompt 조회
  const getPrompt = useCallback(
    async (
      serverId: string,
      promptName: string,
      args?: Record<string, string>
    ): Promise<unknown> => {
      const res = await fetch('/api/mcp/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'prompt',
          payload: { serverId, promptName, args }
        })
      })

      const json: MCPApiResponse = await res.json()
      if (!json.success) {
        throw new Error(json.error || 'Prompt 조회에 실패했습니다.')
      }
      return json.data
    },
    []
  )

  // Resource 읽기
  const readResource = useCallback(
    async (serverId: string, uri: string): Promise<unknown> => {
      const res = await fetch('/api/mcp/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'resource',
          payload: { serverId, uri }
        })
      })

      const json: MCPApiResponse = await res.json()
      if (!json.success) {
        throw new Error(json.error || 'Resource 읽기에 실패했습니다.')
      }
      return json.data
    },
    []
  )

  const value: MCPContextValue = {
    configs,
    statuses,
    loading,
    error,
    addServer,
    removeServer,
    connectServer,
    disconnectServer,
    refreshStatuses,
    importConfigs: handleImportConfigs,
    exportConfigs: handleExportConfigs,
    executeTool,
    getPrompt,
    readResource
  }

  return <MCPContext.Provider value={value}>{children}</MCPContext.Provider>
}

export function useMCP(): MCPContextValue {
  const context = useContext(MCPContext)
  if (!context) {
    throw new Error('useMCP must be used within MCPProvider')
  }
  return context
}

