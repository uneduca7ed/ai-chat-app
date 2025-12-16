'use client'

import { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import { MessageBubble } from './components/message-bubble'
import { Sidebar, ChatSession } from './components/sidebar'
import { Menu, Server, Wrench } from 'lucide-react'
import { v4 as uuidv4 } from 'uuid'
import Link from 'next/link'
import { useMCP } from '@/lib/mcp/context'

type ChatMessage = {
    role: 'user' | 'assistant'
    content: string
    functionCalls?: Array<{
        id?: string
        name: string
        args: Record<string, unknown>
        result?: unknown
    }>
}

const STORAGE_KEY = 'chat:sessions:v1'
const CURRENT_SESSION_KEY = 'chat:current-session'

export default function Home() {
    const { statuses } = useMCP()
    const [sessions, setSessions] = useState<ChatSession[]>([])
    const [currentSessionId, setCurrentSessionId] = useState<string | null>(null)
    const [messages, setMessages] = useState<ChatMessage[]>([])
    // const [input, setInput] = useState('') // Removed input state
    const inputRef = useRef<HTMLInputElement>(null)
    const [loading, setLoading] = useState(false)
    const [isSidebarOpen, setIsSidebarOpen] = useState(false)
    const [mcpEnabled, setMcpEnabled] = useState(true) // MCP 도구 활성화 상태
    const abortRef = useRef<AbortController | null>(null)
    const endRef = useRef<HTMLDivElement | null>(null)
    const hasLoadedRef = useRef(false)

    // MCP 연결 상태 계산
    const connectedServersCount = statuses.filter(s => s.connected).length
    const hasConnectedServers = connectedServersCount > 0

    // 메시지 저장 헬퍼 함수
    const saveMessagesToStorage = useCallback((sessionId: string | null, msgs: ChatMessage[]) => {
        if (!sessionId) return
        try {
            const key = `chat:messages:${sessionId}`
            localStorage.setItem(key, JSON.stringify(msgs))
        } catch (e) {
            console.error('Failed to save messages:', e)
        }
    }, [])

    // 세션 저장 헬퍼 함수
    const saveSessionsToStorage = useCallback((sess: ChatSession[]) => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(sess))
        } catch (e) {
            console.error('Failed to save sessions:', e)
        }
    }, [])

    // 새 세션 생성 함수
    const createNewSession = useCallback(() => {
        const newId = uuidv4()
        const newSession: ChatSession = {
            id: newId,
            title: 'Untitled',
            createdAt: Date.now(),
            preview: 'New chat started'
        }
        setSessions(prev => {
            const updated = [newSession, ...prev]
            saveSessionsToStorage(updated)
            return updated
        })
        setCurrentSessionId(newId)
        setMessages([])
        setIsSidebarOpen(false)
        localStorage.setItem(CURRENT_SESSION_KEY, newId)
    }, [saveSessionsToStorage])

    // Load sessions and current session (한 번만 실행)
    useEffect(() => {
        if (hasLoadedRef.current) return
        
        try {
            const rawSessions = localStorage.getItem(STORAGE_KEY)
            const savedSessions = rawSessions ? JSON.parse(rawSessions) : []
            setSessions(savedSessions)

            const savedCurrentId = localStorage.getItem(CURRENT_SESSION_KEY)
            if (savedCurrentId && savedSessions.find((s: ChatSession) => s.id === savedCurrentId)) {
                setCurrentSessionId(savedCurrentId)
                const messagesKey = `chat:messages:${savedCurrentId}`
                const rawMessages = localStorage.getItem(messagesKey)
                if (rawMessages) {
                    const parsedMessages = JSON.parse(rawMessages)
                    setMessages(parsedMessages)
                }
            } else if (savedSessions.length === 0) {
                // 세션이 없을 때만 새로 생성
                const newId = uuidv4()
                const newSession: ChatSession = {
                    id: newId,
                    title: 'Untitled',
                    createdAt: Date.now(),
                    preview: 'New chat started'
                }
                setSessions([newSession])
                setCurrentSessionId(newId)
                setMessages([])
                localStorage.setItem(CURRENT_SESSION_KEY, newId)
                saveSessionsToStorage([newSession])
            } else {
                // 세션이 있으면 첫 번째 세션 선택
                setCurrentSessionId(savedSessions[0].id)
                localStorage.setItem(CURRENT_SESSION_KEY, savedSessions[0].id)
                const messagesKey = `chat:messages:${savedSessions[0].id}`
                const rawMessages = localStorage.getItem(messagesKey)
                if (rawMessages) {
                    setMessages(JSON.parse(rawMessages))
                }
            }
        } catch (e) {
            console.error('Failed to load sessions:', e)
        }
        hasLoadedRef.current = true
    }, []) // 의존성 배열 비움 - 한 번만 실행

    // Save sessions whenever they change
    useEffect(() => {
        if (!hasLoadedRef.current) return
        saveSessionsToStorage(sessions)
    }, [sessions, saveSessionsToStorage])

    // Save current session ID
    useEffect(() => {
        if (!hasLoadedRef.current) return
        if (currentSessionId) {
            localStorage.setItem(CURRENT_SESSION_KEY, currentSessionId)
        } else {
            localStorage.removeItem(CURRENT_SESSION_KEY)
        }
    }, [currentSessionId])

    // Save messages for current session (실시간 저장)
    useEffect(() => {
        if (!hasLoadedRef.current || !currentSessionId) return
        saveMessagesToStorage(currentSessionId, messages)

        // Update session preview if it's the first message or last message changed
        if (messages.length > 0) {
            setSessions(prev => {
                const updated = prev.map(session => {
                    if (session.id === currentSessionId) {
                        const lastMsg = messages[messages.length - 1].content
                        return {
                            ...session,
                            preview: lastMsg.slice(0, 10) + (lastMsg.length > 10 ? '...' : ''),
                            // Set title based on first user message if Untitled
                            title: session.title === 'Untitled' && messages[0].role === 'user'
                                ? messages[0].content.slice(0, 10) + (messages[0].content.length > 10 ? '...' : '')
                                : session.title
                        }
                    }
                    return session
                })
                saveSessionsToStorage(updated)
                return updated
            })
        }
    }, [messages, currentSessionId, saveMessagesToStorage, saveSessionsToStorage])

    // 페이지를 떠나기 전에 마지막 상태 저장
    useEffect(() => {
        const handleBeforeUnload = () => {
            // 마지막 상태를 동기적으로 저장
            if (currentSessionId && messages.length > 0) {
                try {
                    const key = `chat:messages:${currentSessionId}`
                    localStorage.setItem(key, JSON.stringify(messages))
                } catch (e) {
                    console.error('Failed to save messages on unload:', e)
                }
            }
        }

        window.addEventListener('beforeunload', handleBeforeUnload)
        return () => {
            window.removeEventListener('beforeunload', handleBeforeUnload)
        }
    }, [currentSessionId, messages])


    const handleSelectSession = useCallback((id: string) => {
        if (id === currentSessionId) return
        
        // 현재 세션의 메시지를 먼저 저장
        if (currentSessionId && messages.length > 0) {
            saveMessagesToStorage(currentSessionId, messages)
        }
        
        setCurrentSessionId(id)
        localStorage.setItem(CURRENT_SESSION_KEY, id)
        
        try {
            const raw = localStorage.getItem(`chat:messages:${id}`)
            const loadedMessages = raw ? JSON.parse(raw) : []
            setMessages(loadedMessages)
        } catch (e) {
            console.error('Failed to load messages for session:', e)
            setMessages([])
        }
    }, [currentSessionId, messages, saveMessagesToStorage])

    const handleDeleteSession = useCallback((id: string) => {
        const newSessions = sessions.filter(s => s.id !== id)
        setSessions(newSessions)
        saveSessionsToStorage(newSessions)
        localStorage.removeItem(`chat:messages:${id}`)

        if (currentSessionId === id) {
            if (newSessions.length > 0) {
                handleSelectSession(newSessions[0].id)
            } else {
                createNewSession()
            }
        }
    }, [sessions, currentSessionId, saveSessionsToStorage, handleSelectSession, createNewSession])

    useEffect(() => {
        endRef.current?.scrollIntoView({ behavior: 'smooth' })
    }, [messages, loading])


    const canSend = useMemo(
        () => !loading, // canSend only depends on loading now, input check moved to handler
        [loading]
    )

    async function handleSend(e?: React.FormEvent) {
        e?.preventDefault()
        const prompt = inputRef.current?.value.trim()
        if (!prompt || loading) return

        if (inputRef.current) inputRef.current.value = ''
        setLoading(true)
        const controller = new AbortController()
        abortRef.current = controller

        const userMsg: ChatMessage = { role: 'user', content: prompt }
        const aiMsg: ChatMessage = { role: 'assistant', content: '' }
        setMessages(prev => [...prev, userMsg, aiMsg])

        try {
            const res = await fetch('/api/chat/stream', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'text/event-stream'
                },
                body: JSON.stringify({
                    messages: [...messages, userMsg],
                    enableMCP: mcpEnabled && hasConnectedServers
                }),
                signal: controller.signal
            })
            if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`)

            const reader = res.body.getReader()
            const decoder = new TextDecoder()
            let assistantBuffer = ''
            let sseBuffer = ''

            while (true) {
                const { done, value } = await reader.read()
                if (done) break
                const chunk = decoder.decode(value, { stream: true })
                sseBuffer += chunk
                const events = sseBuffer.split(/\n\n/)
                // 보류 중인 마지막 토막은 버퍼에 남겨 다음 루프에서 이어붙인다
                sseBuffer = events.pop() ?? ''
                for (const line of events) {
                    const m = line.match(/^data: (.*)$/m)
                    if (!m) continue
                    try {
                        const evt = JSON.parse(m[1])
                        if (
                            evt.type === 'text' &&
                            typeof evt.delta === 'string'
                        ) {
                            assistantBuffer += evt.delta
                            setMessages(prev => {
                                const next = [...prev]
                                next[next.length - 1] = {
                                    role: 'assistant',
                                    content: assistantBuffer,
                                    functionCalls: next[next.length - 1]?.functionCalls || []
                                }
                                // 스트리밍 중에도 실시간 저장
                                if (currentSessionId) {
                                    const key = `chat:messages:${currentSessionId}`
                                    try {
                                        localStorage.setItem(key, JSON.stringify(next))
                                    } catch (e) {
                                        console.error('Failed to save during streaming:', e)
                                    }
                                }
                                return next
                            })
                        } else if (evt.type === 'function_call') {
                            // 함수 호출 시각화
                            setMessages(prev => {
                                const next = [...prev]
                                const lastMsg = next[next.length - 1]
                                if (lastMsg && lastMsg.role === 'assistant') {
                                    lastMsg.functionCalls = lastMsg.functionCalls || []
                                    // 기존 함수 호출이 있으면 업데이트, 없으면 추가
                                    const existingIndex = lastMsg.functionCalls.findIndex(
                                        (fc) => fc.id === evt.id || (fc.name === evt.name && !fc.result)
                                    )
                                    if (existingIndex >= 0) {
                                        lastMsg.functionCalls[existingIndex] = {
                                            id: evt.id,
                                            name: evt.name,
                                            args: evt.args
                                        }
                                    } else {
                                        lastMsg.functionCalls.push({
                                            id: evt.id,
                                            name: evt.name,
                                            args: evt.args
                                        })
                                    }
                                }
                                return next
                            })
                        } else if (evt.type === 'function_result') {
                            // 함수 호출 결과 업데이트
                            setMessages(prev => {
                                const next = [...prev]
                                const lastMsg = next[next.length - 1]
                                if (lastMsg && lastMsg.role === 'assistant' && lastMsg.functionCalls) {
                                    const funcCallIndex = lastMsg.functionCalls.findIndex(
                                        (fc) => fc.id === evt.id || fc.name === evt.name
                                    )
                                    if (funcCallIndex >= 0) {
                                        lastMsg.functionCalls[funcCallIndex] = {
                                            ...lastMsg.functionCalls[funcCallIndex],
                                            result: evt.result
                                        }
                                    }
                                }
                                return next
                            })
                        } else if (evt.type === 'error') {
                            throw new Error(evt.message || '오류')
                        }
                    } catch {}
                }
            }
        } catch (error) {
            setMessages(prev => {
                const next = [...prev]
                const last = next[next.length - 1]
                next[next.length - 1] = {
                    role: 'assistant',
                    content:
                        (last?.content || '') +
                        `\n\n[에러] ${
                            error instanceof Error
                                ? error.message
                                : '요청 중 오류가 발생했습니다.'
                        }`
                }
                // 에러 발생 시에도 저장
                if (currentSessionId) {
                    const key = `chat:messages:${currentSessionId}`
                    try {
                        localStorage.setItem(key, JSON.stringify(next))
                    } catch (e) {
                        console.error('Failed to save error state:', e)
                    }
                }
                return next
            })
        } finally {
            setLoading(false)
            abortRef.current = null
        }
    }

    function handleStop() {
        abortRef.current?.abort()
        setLoading(false)
    }

    const handleClear = useCallback(() => {
        if (confirm('현재 대화 내용을 삭제하시겠습니까?')) {
            setMessages([])
            if (currentSessionId) {
                localStorage.removeItem(`chat:messages:${currentSessionId}`)
                setSessions(prev => {
                    const updated = prev.map(s => 
                        s.id === currentSessionId 
                            ? { ...s, preview: 'No messages', title: 'Untitled' }
                            : s
                    )
                    saveSessionsToStorage(updated)
                    return updated
                })
            }
        }
    }, [currentSessionId, saveSessionsToStorage])

    return (
        <div className="flex h-screen bg-background font-mono overflow-hidden">
            <Sidebar
                sessions={sessions}
                currentSessionId={currentSessionId}
                onNewChat={createNewSession}
                onSelectSession={handleSelectSession}
                onDeleteSession={handleDeleteSession}
                isOpen={isSidebarOpen}
                onClose={() => setIsSidebarOpen(false)}
            />

            <div className="flex-1 flex flex-col min-w-0 h-full p-4 gap-4">
                <header className="flex items-center justify-between border-b-2 border-border pb-4 border-dashed shrink-0">
                    <div className="flex items-center gap-4">
                        <button
                            onClick={() => setIsSidebarOpen(true)}
                            className="md:hidden p-1 border border-border hover:bg-muted"
                        >
                            <Menu size={20} />
                        </button>
                        <h1 className="text-2xl font-bold uppercase tracking-widest text-primary truncate">
                            [ AI_TERMINAL ]
                        </h1>
                    </div>
                    <div className="flex gap-2 shrink-0">
                        <Link
                            href="/mcp"
                            className={`flex items-center gap-1 text-xs border px-2 py-1 transition-colors uppercase ${
                                connectedServersCount > 0
                                    ? 'border-green-500 text-green-500 hover:bg-green-500/10'
                                    : 'border-border text-muted-foreground hover:bg-muted'
                            }`}
                            title="MCP 서버 관리"
                        >
                            <Server size={14} />
                            <span className="hidden sm:inline">MCP</span>
                            {connectedServersCount > 0 && (
                                <span className="ml-1 px-1 bg-green-500 text-white rounded text-[10px]">
                                    {connectedServersCount}
                                </span>
                            )}
                        </Link>
                        {hasConnectedServers && (
                            <button
                                type="button"
                                onClick={() => setMcpEnabled(!mcpEnabled)}
                                className={`flex items-center gap-1 text-xs border px-2 py-1 transition-colors uppercase ${
                                    mcpEnabled
                                        ? 'border-accent text-accent hover:bg-accent/10'
                                        : 'border-border text-muted-foreground hover:bg-muted'
                                }`}
                                title={mcpEnabled ? 'MCP 도구 비활성화' : 'MCP 도구 활성화'}
                            >
                                <Wrench size={14} />
                                <span className="hidden sm:inline">TOOLS</span>
                                {mcpEnabled && (
                                    <span className="ml-1 w-2 h-2 bg-accent rounded-full" />
                                )}
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={handleClear}
                            className="text-xs text-muted-foreground border border-border px-2 py-1 hover:bg-destructive hover:text-destructive-foreground transition-colors uppercase"
                            title="Clear Current Chat"
                        >
                            CLEAR
                        </button>
                        <div className="text-xs text-muted-foreground border border-border px-2 py-1 hidden sm:block">
                            MODEL: GEMINI-2.5-FLASH
                        </div>
                    </div>
                </header>

                <main className="flex-1 overflow-y-auto border-t border-b border-border p-4 bg-background/50 min-h-0">
                {messages.length === 0 ? (
                    <div className="text-sm text-muted-foreground font-mono flex flex-col items-center justify-center h-full gap-2 opacity-50">
                        <div className="text-4xl text-primary font-bold mb-4">_TERMINAL</div>
                        <div>&gt; SYSTEM READY...</div>
                        <div>&gt; WAITING FOR INPUT...</div>
                    </div>
                ) : (
                    <div className="space-y-6">
                        {messages.map((m, i) => (
                            <MessageBubble
                                key={i}
                                role={m.role}
                                content={m.content}
                                functionCalls={m.functionCalls}
                            />
                        ))}
                        <div ref={endRef} />
                    </div>
                )}
            </main>

            <form onSubmit={handleSend} className="flex gap-4 items-end p-4 border-t border-border bg-card/30">
                <div className="flex-1 border-b-2 border-primary bg-input/50 p-2 focus-within:bg-input focus-within:border-accent transition-all flex items-center">
                    <span className="mr-2 text-primary font-bold animate-pulse">&gt;</span>
                    <input
                        ref={inputRef}
                        className="flex-1 bg-transparent border-none focus:outline-none font-sans text-foreground placeholder:text-muted-foreground/30 text-lg"
                        placeholder="ENTER_COMMAND..."
                        // value={input} // Removed value prop
                        // onChange={e => setInput(e.target.value)} // Removed onChange
                        disabled={loading}
                        autoComplete="off"
                    />
                </div>
                {loading ? (
                    <button
                        type="button"
                        onClick={handleStop}
                        className="px-6 py-3 border border-destructive/50 text-destructive font-bold hover:bg-destructive hover:text-destructive-foreground transition-all uppercase tracking-widest text-sm"
                    >
                        ABORT
                    </button>
                ) : (
                    <button
                        type="submit"
                        disabled={!canSend}
                        className="px-6 py-3 bg-primary text-primary-foreground font-bold hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-all uppercase tracking-widest text-sm"
                    >
                        SEND
                    </button>
                )}
            </form>
            <p className="text-[10px] text-muted-foreground text-center font-mono py-1 opacity-50">
                * SESSION STORED LOCALLY. SECURE TERMINAL USAGE ADVISED.
            </p>
            </div>
        </div>
    )
}
