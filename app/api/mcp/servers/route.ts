import { NextResponse } from 'next/server'
import { mcpClientManager } from '@/lib/mcp/client-manager'
import type { MCPApiResponse, MCPServerStatus } from '@/lib/mcp/types'

export const runtime = 'nodejs'

/** 모든 연결된 서버 상태 조회 */
export async function GET() {
  try {
    const statuses = mcpClientManager.getAllStatuses()

    return NextResponse.json<MCPApiResponse<MCPServerStatus[]>>({
      success: true,
      data: statuses
    })
  } catch (error) {
    console.error('[MCP Servers Error]', error)
    return NextResponse.json<MCPApiResponse>(
      {
        success: false,
        error: error instanceof Error ? error.message : '서버 목록 조회에 실패했습니다.'
      },
      { status: 500 }
    )
  }
}

/** 특정 서버 기능 새로고침 */
export async function POST(req: Request) {
  try {
    const { serverId } = await req.json()

    if (!serverId) {
      return NextResponse.json<MCPApiResponse>(
        { success: false, error: 'serverId가 필요합니다.' },
        { status: 400 }
      )
    }

    const status = await mcpClientManager.refreshCapabilities(serverId)

    return NextResponse.json<MCPApiResponse<MCPServerStatus>>({
      success: true,
      data: status
    })
  } catch (error) {
    console.error('[MCP Refresh Error]', error)
    return NextResponse.json<MCPApiResponse>(
      {
        success: false,
        error: error instanceof Error ? error.message : '새로고침에 실패했습니다.'
      },
      { status: 500 }
    )
  }
}

