import type { MCPServerConfig, MCPExportConfig } from './types'

const STORAGE_KEY = 'mcp:servers:v1'
const EXPORT_VERSION = '1.0.0'

/** localStorage에서 MCP 서버 설정 목록 불러오기 */
export function loadServerConfigs(): MCPServerConfig[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

/** localStorage에 MCP 서버 설정 목록 저장 */
export function saveServerConfigs(configs: MCPServerConfig[]): void {
  if (typeof window === 'undefined') return
  localStorage.setItem(STORAGE_KEY, JSON.stringify(configs))
}

/** 서버 설정 추가 */
export function addServerConfig(config: MCPServerConfig): MCPServerConfig[] {
  const configs = loadServerConfigs()
  const exists = configs.some(c => c.id === config.id)
  if (exists) {
    return updateServerConfig(config)
  }
  const updated = [...configs, config]
  saveServerConfigs(updated)
  return updated
}

/** 서버 설정 업데이트 */
export function updateServerConfig(config: MCPServerConfig): MCPServerConfig[] {
  const configs = loadServerConfigs()
  const updated = configs.map(c => (c.id === config.id ? config : c))
  saveServerConfigs(updated)
  return updated
}

/** 서버 설정 삭제 */
export function removeServerConfig(id: string): MCPServerConfig[] {
  const configs = loadServerConfigs()
  const updated = configs.filter(c => c.id !== id)
  saveServerConfigs(updated)
  return updated
}

/** ID로 서버 설정 조회 */
export function getServerConfig(id: string): MCPServerConfig | undefined {
  const configs = loadServerConfigs()
  return configs.find(c => c.id === id)
}

/** 설정 내보내기 (JSON 문자열) */
export function exportConfigs(): string {
  const configs = loadServerConfigs()
  const exportData: MCPExportConfig = {
    version: EXPORT_VERSION,
    servers: configs,
    exportedAt: new Date().toISOString()
  }
  return JSON.stringify(exportData, null, 2)
}

/** 설정 가져오기 (JSON 문자열에서) */
export function importConfigs(jsonStr: string): MCPServerConfig[] {
  try {
    const data = JSON.parse(jsonStr) as MCPExportConfig
    if (!data.version || !Array.isArray(data.servers)) {
      throw new Error('잘못된 설정 파일 형식입니다.')
    }
    // 버전 호환성 체크 (현재는 단순 저장)
    saveServerConfigs(data.servers)
    return data.servers
  } catch (e) {
    throw new Error(
      e instanceof Error ? e.message : '설정 파일 파싱에 실패했습니다.'
    )
  }
}

/** 파일 다운로드 헬퍼 */
export function downloadAsFile(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

