import { NextResponse } from 'next/server'
import { mcpClientManager } from '@/lib/mcp/client-manager'
import type {
  MCPApiResponse,
  ExecuteToolRequest,
  GetPromptRequest,
  ReadResourceRequest
} from '@/lib/mcp/types'

export const runtime = 'nodejs'

type ExecuteRequest =
  | { type: 'tool'; payload: ExecuteToolRequest }
  | { type: 'prompt'; payload: GetPromptRequest }
  | { type: 'resource'; payload: ReadResourceRequest }

export async function POST(req: Request) {
  try {
    const body: ExecuteRequest = await req.json()

    if (!body.type || !body.payload) {
      return NextResponse.json<MCPApiResponse>(
        { success: false, error: 'type과 payload가 필요합니다.' },
        { status: 400 }
      )
    }

    let result: unknown

    switch (body.type) {
      case 'tool': {
        const { serverId, toolName, args } = body.payload
        if (!serverId || !toolName) {
          return NextResponse.json<MCPApiResponse>(
            { success: false, error: 'serverId와 toolName이 필요합니다.' },
            { status: 400 }
          )
        }
        result = await mcpClientManager.callTool(serverId, toolName, args || {})
        break
      }

      case 'prompt': {
        const { serverId, promptName, args } = body.payload
        if (!serverId || !promptName) {
          return NextResponse.json<MCPApiResponse>(
            { success: false, error: 'serverId와 promptName이 필요합니다.' },
            { status: 400 }
          )
        }
        result = await mcpClientManager.getPrompt(serverId, promptName, args)
        break
      }

      case 'resource': {
        const { serverId, uri } = body.payload
        if (!serverId || !uri) {
          return NextResponse.json<MCPApiResponse>(
            { success: false, error: 'serverId와 uri가 필요합니다.' },
            { status: 400 }
          )
        }
        result = await mcpClientManager.readResource(serverId, uri)
        break
      }

      default:
        return NextResponse.json<MCPApiResponse>(
          { success: false, error: '지원하지 않는 실행 타입입니다.' },
          { status: 400 }
        )
    }

    return NextResponse.json<MCPApiResponse>({
      success: true,
      data: result
    })
  } catch (error) {
    console.error('[MCP Execute Error]', error)
    return NextResponse.json<MCPApiResponse>(
      {
        success: false,
        error: error instanceof Error ? error.message : '실행에 실패했습니다.'
      },
      { status: 500 }
    )
  }
}

