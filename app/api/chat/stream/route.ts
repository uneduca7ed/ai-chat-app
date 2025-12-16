import { GoogleGenAI, FunctionCallingConfigMode, mcpToTool } from '@google/genai'
import { getConnectedClients, mcpClientManager } from '@/lib/mcp/client-manager'

export const runtime = 'nodejs'

function sseEncode(data: unknown): Uint8Array {
    const encoder = new TextEncoder()
    return encoder.encode(`data: ${JSON.stringify(data)}\n\n`)
}

export async function POST(req: Request) {
    const { messages, enableMCP = true } = await req.json()
    const prompt = messages[messages.length - 1].content
    const history = messages.slice(0, -1).map((m: { role: string; content: string }) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
    }))

    const model = process.env.LLM_MODEL || 'gemini-2.5-flash'
    console.log('[DEBUG] Using model:', model)
    const apiKey = process.env.GEMINI_API_KEY
    
    // MCP Tools 가져오기
    const mcpClients = enableMCP ? getConnectedClients() : []
    const mcpTools = mcpClients.map(client => mcpToTool(client))

    const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
            try {
                if (!apiKey) {
                    controller.enqueue(
                        sseEncode({
                            type: 'error',
                            code: 'NO_API_KEY',
                            message:
                                '서버에 GEMINI_API_KEY가 설정되지 않았습니다.'
                        })
                    )
                    controller.enqueue(sseEncode({ type: 'done' }))
                    controller.close()
                    return
                }

                if (!prompt) {
                    controller.enqueue(
                        sseEncode({
                            type: 'error',
                            code: 'NO_PROMPT',
                            message: '질문(q) 파라미터가 필요합니다.'
                        })
                    )
                    controller.enqueue(sseEncode({ type: 'done' }))
                    controller.close()
                    return
                }

                const ai = new GoogleGenAI({ apiKey })
                
                // MCP Tools가 있으면 config에 추가
                let config: {
                    tools?: unknown[]
                    toolConfig?: {
                        functionCallingConfig: {
                            mode: FunctionCallingConfigMode
                        }
                    }
                } | undefined = undefined
                if (mcpTools.length > 0) {
                    config = {
                        tools: mcpTools,
                        toolConfig: {
                            functionCallingConfig: {
                                mode: FunctionCallingConfigMode.AUTO
                            }
                        }
                    }
                }
                
                const response = await ai.models.generateContentStream({
                    model,
                    contents: [
                        ...history,
                        { role: 'user', parts: [{ text: prompt }] }
                    ],
                    config: config as Parameters<typeof ai.models.generateContentStream>[0]['config']
                })

                for await (const chunk of response) {
                    // 함수 호출이 있는 경우 처리
                    if (chunk.functionCalls && chunk.functionCalls.length > 0) {
                        for (const funcCall of chunk.functionCalls) {
                            // funcCall.name이 없으면 건너뛰기
                            if (!funcCall.name) continue
                            
                            const callId = funcCall.id || `${funcCall.name}_${Date.now()}`
                            
                            // 함수 호출 이벤트 전송
                            controller.enqueue(
                                sseEncode({
                                    type: 'function_call',
                                    id: callId,
                                    name: funcCall.name,
                                    args: funcCall.args
                                })
                            )
                            
                            // MCP Client에서 함수 실행하여 결과 가져오기
                            try {
                                // 연결된 모든 클라이언트에서 해당 함수 찾기
                                const statuses = mcpClientManager.getAllStatuses()
                                const connectedStatuses = statuses.filter(s => s.connected)
                                
                                let result: unknown = null
                                let found = false
                                
                                for (const status of connectedStatuses) {
                                    const tool = status.tools.find(t => t.name === funcCall.name)
                                    if (tool) {
                                        // 함수 실행
                                        result = await mcpClientManager.callTool(
                                            status.id,
                                            funcCall.name,
                                            funcCall.args || {}
                                        )
                                        found = true
                                        break
                                    }
                                }
                                
                                if (found) {
                                    // 함수 호출 결과 이벤트 전송
                                    controller.enqueue(
                                        sseEncode({
                                            type: 'function_result',
                                            id: callId,
                                            name: funcCall.name,
                                            result: result
                                        })
                                    )
                                } else {
                                    // 함수를 찾지 못한 경우
                                    controller.enqueue(
                                        sseEncode({
                                            type: 'function_result',
                                            id: callId,
                                            name: funcCall.name,
                                            result: { error: `Function ${funcCall.name} not found in connected MCP servers` }
                                        })
                                    )
                                }
                            } catch (error) {
                                // 함수 실행 실패
                                controller.enqueue(
                                    sseEncode({
                                        type: 'function_result',
                                        id: callId,
                                        name: funcCall.name,
                                        result: { 
                                            error: error instanceof Error ? error.message : 'Function execution failed' 
                                        }
                                    })
                                )
                            }
                        }
                    }
                    
                    const text = chunk.text ?? ''
                    if (text) {
                        controller.enqueue(
                            sseEncode({ type: 'text', delta: text })
                        )
                    }
                }

                controller.enqueue(sseEncode({ type: 'done' }))
                controller.close()
            } catch (err: unknown) {
                const status =
                    typeof err === 'object' && err && 'status' in err
                        ? (err as { status?: number }).status ?? 500
                        : 500
                let code = 'INTERNAL_ERROR'
                if (status === 401 || status === 403) code = 'UNAUTHORIZED'
                else if (status === 429) code = 'RATE_LIMIT'
                else if (status >= 500) code = 'UPSTREAM_ERROR'

                controller.enqueue(
                    sseEncode({
                        type: 'error',
                        code,
                        message:
                            typeof err === 'object' && err && 'message' in err
                                ? String((err as { message?: unknown }).message)
                                : '알 수 없는 오류가 발생했습니다.'
                    })
                )
                controller.enqueue(sseEncode({ type: 'done' }))
                controller.close()
            }
        }
    })

    return new Response(stream, {
        headers: {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
            'X-Accel-Buffering': 'no'
        }
    })
}
