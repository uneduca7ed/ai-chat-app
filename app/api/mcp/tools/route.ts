import { NextResponse } from 'next/server'
import { mcpClientManager } from '@/lib/mcp/client-manager'
import type { MCPApiResponse, MCPServerStatus } from '@/lib/mcp/types'

export const runtime = 'nodejs'

/** 연결된 모든 MCP 서버의 Tools 목록 조회 */
export async function GET() {
  try {
    const statuses = mcpClientManager.getAllStatuses()
    const connectedStatuses = statuses.filter(s => s.connected)
    
    // 모든 연결된 서버의 Tools를 하나의 배열로 합침
    const allTools = connectedStatuses.flatMap(status => 
      status.tools.map(tool => ({
        ...tool,
        serverId: status.id,
        serverName: status.name
      }))
    )

    return NextResponse.json<MCPApiResponse<typeof allTools>>({
      success: true,
      data: allTools
    })
  } catch (error) {
    console.error('[MCP Tools Error]', error)
    return NextResponse.json<MCPApiResponse>(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Tools 조회에 실패했습니다.'
      },
      { status: 500 }
    )
  }
}

