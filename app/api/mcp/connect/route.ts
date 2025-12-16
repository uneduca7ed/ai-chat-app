import { NextResponse } from 'next/server'
import { mcpClientManager } from '@/lib/mcp/client-manager'
import type { MCPServerConfig, MCPApiResponse, MCPServerStatus } from '@/lib/mcp/types'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  try {
    const config: MCPServerConfig = await req.json()

    // 필수 필드 검증
    if (!config.id || !config.name || !config.transport) {
      return NextResponse.json<MCPApiResponse>(
        { success: false, error: '필수 필드가 누락되었습니다 (id, name, transport)' },
        { status: 400 }
      )
    }

    // Transport별 필수 필드 검증
    if (config.transport === 'stdio' && !config.command) {
      return NextResponse.json<MCPApiResponse>(
        { success: false, error: 'STDIO transport에는 command가 필요합니다.' },
        { status: 400 }
      )
    }

    if (config.transport === 'streamable-http' && !config.url) {
      return NextResponse.json<MCPApiResponse>(
        { success: false, error: 'Streamable HTTP transport에는 url이 필요합니다.' },
        { status: 400 }
      )
    }

    const status = await mcpClientManager.connect(config)

    return NextResponse.json<MCPApiResponse<MCPServerStatus>>({
      success: true,
      data: status
    })
  } catch (error) {
    console.error('[MCP Connect Error]', error)
    return NextResponse.json<MCPApiResponse>(
      {
        success: false,
        error: error instanceof Error ? error.message : '서버 연결에 실패했습니다.'
      },
      { status: 500 }
    )
  }
}

