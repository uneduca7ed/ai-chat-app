'use client'

import { useState, useRef, useEffect } from 'react'
import { useMCP } from '@/lib/mcp/context'
import { downloadAsFile } from '@/lib/mcp/storage'
import type { MCPServerConfig, Tool, Prompt, Resource } from '@/lib/mcp/types'
import { v4 as uuidv4 } from 'uuid'
import Link from 'next/link'
import {
  Plus,
  Trash2,
  Power,
  PowerOff,
  RefreshCw,
  Download,
  Upload,
  ArrowLeft,
  Wrench,
  MessageSquare,
  FileText,
  Play,
  ChevronDown,
  ChevronRight,
  Server,
  Loader2,
  X
} from 'lucide-react'

type TransportType = 'stdio' | 'streamable-http'

export default function MCPManagePage() {
  const {
    configs,
    statuses,
    loading,
    error,
    addServer,
    removeServer,
    connectServer,
    disconnectServer,
    refreshStatuses,
    importConfigs,
    exportConfigs
  } = useMCP()

  // 서버 등록 폼 상태
  const [showForm, setShowForm] = useState(false)
  const [formTransport, setFormTransport] = useState<TransportType>('stdio')
  const [formName, setFormName] = useState('')
  const [formCommand, setFormCommand] = useState('')
  const [formArgs, setFormArgs] = useState('')
  const [formUrl, setFormUrl] = useState('')
  const [formEnv, setFormEnv] = useState('') // 환경 변수 (key=value 형식, 여러 줄)

  // 테스트 실행 상태
  const [selectedServer, setSelectedServer] = useState<string | null>(null)
  const [testResult, setTestResult] = useState<string | null>(null)
  const [testLoading, setTestLoading] = useState(false)
  
  // 인자 입력 모달 상태
  const [showArgsModal, setShowArgsModal] = useState(false)
  const [argsModalTitle, setArgsModalTitle] = useState('')
  const [argsModalValue, setArgsModalValue] = useState('{}')
  const [argsModalCallback, setArgsModalCallback] = useState<((args: Record<string, unknown>) => Promise<void>) | null>(null)

  // 확장된 서버 목록
  const [expandedServers, setExpandedServers] = useState<Set<string>>(new Set())

  // 파일 input ref
  const fileInputRef = useRef<HTMLInputElement>(null)

  // 서버 상태 조회
  const getServerStatus = (id: string) => statuses.find(s => s.id === id)

  // 폼 초기화
  const resetForm = () => {
    setFormName('')
    setFormCommand('')
    setFormArgs('')
    setFormUrl('')
    setFormEnv('')
    setFormTransport('stdio')
    setShowForm(false)
  }
  
  // 환경 변수 파싱 (key=value 형식, 여러 줄)
  const parseEnvVars = (envStr: string): Record<string, string> => {
    const env: Record<string, string> = {}
    if (!envStr.trim()) return env
    
    envStr.split('\n').forEach(line => {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) return // 주석 무시
      const equalIndex = trimmed.indexOf('=')
      if (equalIndex > 0) {
        const key = trimmed.substring(0, equalIndex).trim()
        const value = trimmed.substring(equalIndex + 1).trim()
        if (key) {
          env[key] = value
        }
      }
    })
    return env
  }

  // 서버 등록
  const handleAddServer = () => {
    const config: MCPServerConfig = {
      id: uuidv4(),
      name: formName.trim(),
      transport: formTransport
    }

    if (formTransport === 'stdio') {
      config.command = formCommand.trim()
      config.args = formArgs
        .split(' ')
        .map(a => a.trim())
        .filter(Boolean)
      const env = parseEnvVars(formEnv)
      if (Object.keys(env).length > 0) {
        config.env = env
      }
    } else {
      config.url = formUrl.trim()
    }

    addServer(config)
    resetForm()
  }
  
  // 인자 입력 모달 열기
  const openArgsModal = (
    title: string,
    callback: (args: Record<string, unknown>) => Promise<void>
  ) => {
    setArgsModalTitle(title)
    setArgsModalValue('{}')
    setArgsModalCallback(() => callback)
    setShowArgsModal(true)
  }
  
  // 인자 입력 모달에서 실행
  const handleExecuteWithArgs = async () => {
    if (!argsModalCallback) return
    
    try {
      const args = JSON.parse(argsModalValue)
      await argsModalCallback(args)
      setShowArgsModal(false)
    } catch (e) {
      setTestResult(`JSON 파싱 오류: ${e instanceof Error ? e.message : '잘못된 JSON 형식'}`)
    }
  }

  // 설정 내보내기
  const handleExport = () => {
    const json = exportConfigs()
    downloadAsFile(json, `mcp-config-${Date.now()}.json`)
  }

  // 설정 가져오기
  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = ev => {
      const content = ev.target?.result as string
      importConfigs(content)
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  // 서버 확장/축소 토글
  const toggleExpand = (id: string) => {
    setExpandedServers(prev => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  // Tool 테스트 실행
  const handleTestTool = async (
    serverId: string,
    tool: Tool
  ) => {
    openArgsModal(
      `Tool "${tool.name}" 실행 인자`,
      async (args: Record<string, unknown>) => {
        setTestLoading(true)
        setTestResult(null)

        try {
          const res = await fetch('/api/mcp/execute', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              type: 'tool',
              payload: { serverId, toolName: tool.name, args }
            })
          })
          const json = await res.json()
          setTestResult(JSON.stringify(json, null, 2))
        } catch (e) {
          setTestResult(`Error: ${e instanceof Error ? e.message : '실행 실패'}`)
        } finally {
          setTestLoading(false)
        }
      }
    )
  }

  // Prompt 테스트 실행
  const handleTestPrompt = async (
    serverId: string,
    prompt_: Prompt
  ) => {
    openArgsModal(
      `Prompt "${prompt_.name}" 실행 인자`,
      async (args: Record<string, unknown>) => {
        setTestLoading(true)
        setTestResult(null)

        try {
          const res = await fetch('/api/mcp/execute', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              type: 'prompt',
              payload: { serverId, promptName: prompt_.name, args }
            })
          })
          const json = await res.json()
          setTestResult(JSON.stringify(json, null, 2))
        } catch (e) {
          setTestResult(`Error: ${e instanceof Error ? e.message : '실행 실패'}`)
        } finally {
          setTestLoading(false)
        }
      }
    )
  }

  // Resource 테스트 읽기
  const handleTestResource = async (
    serverId: string,
    resource: Resource
  ) => {
    setTestLoading(true)
    setTestResult(null)

    try {
      const res = await fetch('/api/mcp/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'resource',
          payload: { serverId, uri: resource.uri }
        })
      })
      const json = await res.json()
      setTestResult(JSON.stringify(json, null, 2))
    } catch (e) {
      setTestResult(`Error: ${e instanceof Error ? e.message : '실행 실패'}`)
    } finally {
      setTestLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-background font-mono p-4">
      <div className="max-w-6xl mx-auto">
        {/* 헤더 */}
        <header className="flex items-center justify-between border-b-2 border-border pb-4 border-dashed mb-6">
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="p-2 border border-border hover:bg-muted transition-colors"
            >
              <ArrowLeft size={20} />
            </Link>
            <h1 className="text-2xl font-bold uppercase tracking-widest text-primary">
              [ MCP_SERVERS ]
            </h1>
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleExport}
              className="flex items-center gap-2 text-xs border border-border px-3 py-2 hover:bg-muted transition-colors uppercase"
              title="설정 내보내기"
            >
              <Download size={14} />
              EXPORT
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-2 text-xs border border-border px-3 py-2 hover:bg-muted transition-colors uppercase"
              title="설정 가져오기"
            >
              <Upload size={14} />
              IMPORT
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={handleImport}
            />
            <button
              onClick={refreshStatuses}
              className="flex items-center gap-2 text-xs border border-border px-3 py-2 hover:bg-muted transition-colors uppercase"
              title="상태 새로고침"
            >
              <RefreshCw size={14} />
            </button>
          </div>
        </header>

        {/* 에러 표시 */}
        {error && (
          <div className="mb-4 p-3 border border-destructive bg-destructive/10 text-destructive text-sm">
            {error}
          </div>
        )}

        {/* 서버 추가 버튼 / 폼 */}
        {!showForm ? (
          <button
            onClick={() => setShowForm(true)}
            className="mb-6 w-full flex items-center justify-center gap-2 px-4 py-3 border-2 border-dashed border-primary/50 text-primary hover:bg-primary/5 transition-colors uppercase"
          >
            <Plus size={20} />
            ADD MCP SERVER
          </button>
        ) : (
          <div className="mb-6 p-4 border-2 border-primary bg-card">
            <h3 className="font-bold text-primary mb-4 uppercase">
              새 서버 등록
            </h3>
            <div className="space-y-4">
              {/* Transport 선택 */}
              <div className="flex gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="transport"
                    checked={formTransport === 'stdio'}
                    onChange={() => setFormTransport('stdio')}
                    className="accent-primary"
                  />
                  <span className="text-sm">STDIO</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="transport"
                    checked={formTransport === 'streamable-http'}
                    onChange={() => setFormTransport('streamable-http')}
                    className="accent-primary"
                  />
                  <span className="text-sm">Streamable HTTP</span>
                </label>
              </div>

              {/* 이름 */}
              <input
                type="text"
                placeholder="서버 이름"
                value={formName}
                onChange={e => setFormName(e.target.value)}
                className="w-full px-3 py-2 border border-border bg-input focus:outline-none focus:border-primary"
              />

              {/* STDIO 필드 */}
              {formTransport === 'stdio' && (
                <>
                  <input
                    type="text"
                    placeholder="Command (예: npx)"
                    value={formCommand}
                    onChange={e => setFormCommand(e.target.value)}
                    className="w-full px-3 py-2 border border-border bg-input focus:outline-none focus:border-primary"
                  />
                  <input
                    type="text"
                    placeholder="Arguments (공백 구분, 예: -y @modelcontextprotocol/server-time)"
                    value={formArgs}
                    onChange={e => setFormArgs(e.target.value)}
                    className="w-full px-3 py-2 border border-border bg-input focus:outline-none focus:border-primary"
                  />
                  <div>
                    <label className="block text-sm mb-1 text-muted-foreground">
                      환경 변수 (선택, key=value 형식, 한 줄에 하나씩)
                    </label>
                    <textarea
                      placeholder="API_KEY=your-key&#10;DEBUG=true"
                      value={formEnv}
                      onChange={e => setFormEnv(e.target.value)}
                      rows={4}
                      className="w-full px-3 py-2 border border-border bg-input focus:outline-none focus:border-primary font-mono text-sm"
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      예: API_KEY=your-key (주석은 #으로 시작)
                    </p>
                  </div>
                </>
              )}

              {/* HTTP 필드 */}
              {formTransport === 'streamable-http' && (
                <input
                  type="text"
                  placeholder="URL (예: http://localhost:3000/mcp)"
                  value={formUrl}
                  onChange={e => setFormUrl(e.target.value)}
                  className="w-full px-3 py-2 border border-border bg-input focus:outline-none focus:border-primary"
                />
              )}

              {/* 버튼 */}
              <div className="flex gap-2 justify-end">
                <button
                  onClick={resetForm}
                  className="px-4 py-2 border border-border hover:bg-muted transition-colors uppercase text-sm"
                >
                  CANCEL
                </button>
                <button
                  onClick={handleAddServer}
                  disabled={
                    !formName.trim() ||
                    (formTransport === 'stdio' && !formCommand.trim()) ||
                    (formTransport === 'streamable-http' && !formUrl.trim())
                  }
                  className="px-4 py-2 bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors uppercase text-sm"
                >
                  ADD
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 서버 목록 */}
        <div className="space-y-4">
          {configs.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground border border-dashed border-border">
              <Server size={48} className="mx-auto mb-4 opacity-30" />
              <p>등록된 MCP 서버가 없습니다.</p>
              <p className="text-sm mt-2">위의 버튼을 클릭해 서버를 추가하세요.</p>
            </div>
          ) : (
            configs.map(config => {
              const status = getServerStatus(config.id)
              const isConnected = status?.connected ?? false
              const isExpanded = expandedServers.has(config.id)

              return (
                <div
                  key={config.id}
                  className={`border-2 ${
                    isConnected ? 'border-green-500' : 'border-border'
                  } bg-card`}
                >
                  {/* 서버 헤더 */}
                  <div
                    className="flex items-center justify-between p-4 cursor-pointer hover:bg-muted/50"
                    onClick={() => toggleExpand(config.id)}
                  >
                    <div className="flex items-center gap-3">
                      {isExpanded ? (
                        <ChevronDown size={20} />
                      ) : (
                        <ChevronRight size={20} />
                      )}
                      <div
                        className={`w-3 h-3 rounded-full ${
                          isConnected ? 'bg-green-500' : 'bg-muted-foreground'
                        }`}
                      />
                      <div>
                        <div className="font-bold">{config.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {config.transport === 'stdio'
                            ? `${config.command} ${config.args?.join(' ') || ''}`
                            : config.url}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {/* 연결/해제 버튼 */}
                      {isConnected ? (
                        <button
                          onClick={e => {
                            e.stopPropagation()
                            disconnectServer(config.id)
                          }}
                          disabled={loading}
                          className="p-2 border border-destructive text-destructive hover:bg-destructive hover:text-destructive-foreground transition-colors"
                          title="연결 해제"
                        >
                          <PowerOff size={16} />
                        </button>
                      ) : (
                        <button
                          onClick={e => {
                            e.stopPropagation()
                            connectServer(config)
                          }}
                          disabled={loading}
                          className="p-2 border border-green-500 text-green-500 hover:bg-green-500 hover:text-white transition-colors"
                          title="연결"
                        >
                          <Power size={16} />
                        </button>
                      )}
                      {/* 삭제 버튼 */}
                      <button
                        onClick={e => {
                          e.stopPropagation()
                          if (confirm('이 서버를 삭제하시겠습니까?')) {
                            removeServer(config.id)
                          }
                        }}
                        className="p-2 border border-border hover:bg-destructive hover:text-destructive-foreground hover:border-destructive transition-colors"
                        title="삭제"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>

                  {/* 서버 상세 (확장 시) */}
                  {isExpanded && (
                    <div className="border-t border-border p-4">
                      {!isConnected ? (
                        <div className="text-sm text-muted-foreground text-center py-4">
                          연결되지 않음. 연결 버튼을 클릭하세요.
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {/* Tools */}
                          <div>
                            <h4 className="flex items-center gap-2 font-bold text-sm mb-2 text-primary">
                              <Wrench size={14} />
                              TOOLS ({status?.tools.length || 0})
                            </h4>
                            {status?.tools.length === 0 ? (
                              <p className="text-xs text-muted-foreground">
                                등록된 Tool이 없습니다.
                              </p>
                            ) : (
                              <div className="grid gap-2">
                                {status?.tools.map(tool => (
                                  <div
                                    key={tool.name}
                                    className="flex items-center justify-between p-2 bg-muted/30 border border-border"
                                  >
                                    <div>
                                      <div className="font-medium text-sm">
                                        {tool.name}
                                      </div>
                                      {tool.description && (
                                        <div className="text-xs text-muted-foreground">
                                          {tool.description}
                                        </div>
                                      )}
                                    </div>
                                    <button
                                      onClick={() =>
                                        handleTestTool(config.id, tool)
                                      }
                                      disabled={testLoading}
                                      className="p-1 hover:bg-primary hover:text-primary-foreground transition-colors"
                                      title="실행"
                                    >
                                      <Play size={14} />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Prompts */}
                          <div>
                            <h4 className="flex items-center gap-2 font-bold text-sm mb-2 text-primary">
                              <MessageSquare size={14} />
                              PROMPTS ({status?.prompts.length || 0})
                            </h4>
                            {status?.prompts.length === 0 ? (
                              <p className="text-xs text-muted-foreground">
                                등록된 Prompt가 없습니다.
                              </p>
                            ) : (
                              <div className="grid gap-2">
                                {status?.prompts.map(p => (
                                  <div
                                    key={p.name}
                                    className="flex items-center justify-between p-2 bg-muted/30 border border-border"
                                  >
                                    <div>
                                      <div className="font-medium text-sm">
                                        {p.name}
                                      </div>
                                      {p.description && (
                                        <div className="text-xs text-muted-foreground">
                                          {p.description}
                                        </div>
                                      )}
                                    </div>
                                    <button
                                      onClick={() =>
                                        handleTestPrompt(config.id, p)
                                      }
                                      disabled={testLoading}
                                      className="p-1 hover:bg-primary hover:text-primary-foreground transition-colors"
                                      title="실행"
                                    >
                                      <Play size={14} />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Resources */}
                          <div>
                            <h4 className="flex items-center gap-2 font-bold text-sm mb-2 text-primary">
                              <FileText size={14} />
                              RESOURCES ({status?.resources.length || 0})
                            </h4>
                            {status?.resources.length === 0 ? (
                              <p className="text-xs text-muted-foreground">
                                등록된 Resource가 없습니다.
                              </p>
                            ) : (
                              <div className="grid gap-2">
                                {status?.resources.map(r => (
                                  <div
                                    key={r.uri}
                                    className="flex items-center justify-between p-2 bg-muted/30 border border-border"
                                  >
                                    <div>
                                      <div className="font-medium text-sm">
                                        {r.name || r.uri}
                                      </div>
                                      <div className="text-xs text-muted-foreground">
                                        {r.uri}
                                      </div>
                                    </div>
                                    <button
                                      onClick={() =>
                                        handleTestResource(config.id, r)
                                      }
                                      disabled={testLoading}
                                      className="p-1 hover:bg-primary hover:text-primary-foreground transition-colors"
                                      title="읽기"
                                    >
                                      <Play size={14} />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>

        {/* 테스트 결과 */}
        {(testResult || testLoading) && (
          <div className="mt-6 p-4 border-2 border-accent bg-card">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-bold text-accent uppercase">실행 결과</h3>
              {testLoading && <Loader2 size={16} className="animate-spin" />}
              <button
                onClick={() => setTestResult(null)}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                닫기
              </button>
            </div>
            <pre className="text-xs overflow-auto max-h-64 p-2 bg-muted">
              {testLoading ? 'Loading...' : testResult}
            </pre>
          </div>
        )}

        {/* 보안 경고 */}
        <p className="text-[10px] text-muted-foreground text-center font-mono py-4 opacity-50">
          * 공용/공유PC에서 민감한 서버 정보 저장에 주의하세요.
        </p>
      </div>

      {/* 인자 입력 모달 */}
      {showArgsModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-card border-2 border-primary max-w-2xl w-full max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between p-4 border-b border-border">
              <h3 className="font-bold text-primary uppercase">{argsModalTitle}</h3>
              <button
                onClick={() => setShowArgsModal(false)}
                className="p-1 hover:bg-muted transition-colors"
              >
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4">
              <label className="block text-sm mb-2 text-muted-foreground">
                JSON 형식으로 입력하세요:
              </label>
              <textarea
                value={argsModalValue}
                onChange={e => setArgsModalValue(e.target.value)}
                className="w-full h-64 px-3 py-2 border border-border bg-input focus:outline-none focus:border-primary font-mono text-sm"
                placeholder='{"key": "value"}'
                spellCheck={false}
              />
              <p className="text-xs text-muted-foreground mt-2">
                예: {`{"name": "test", "count": 5}`}
              </p>
            </div>
            <div className="flex gap-2 justify-end p-4 border-t border-border">
              <button
                onClick={() => setShowArgsModal(false)}
                className="px-4 py-2 border border-border hover:bg-muted transition-colors uppercase text-sm"
              >
                취소
              </button>
              <button
                onClick={handleExecuteWithArgs}
                className="px-4 py-2 bg-primary text-primary-foreground hover:bg-primary/90 transition-colors uppercase text-sm"
              >
                실행
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

