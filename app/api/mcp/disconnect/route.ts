import { NextResponse } from 'next/server'
import { mcpClientManager } from '@/lib/mcp/client-manager'
import type { MCPApiResponse } from '@/lib/mcp/types'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  try {
    const { serverId } = await req.json()

    if (!serverId) {
      return NextResponse.json<MCPApiResponse>(
        { success: false, error: 'serverId가 필요합니다.' },
        { status: 400 }
      )
    }

    await mcpClientManager.disconnect(serverId)

    return NextResponse.json<MCPApiResponse>({
      success: true
    })
  } catch (error) {
    console.error('[MCP Disconnect Error]', error)
    return NextResponse.json<MCPApiResponse>(
      {
        success: false,
        error: error instanceof Error ? error.message : '연결 해제에 실패했습니다.'
      },
      { status: 500 }
    )
  }
}

