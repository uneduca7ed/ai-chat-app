'use client'

import { ReactNode } from 'react'
import { MCPProvider } from '@/lib/mcp/context'

export function Providers({ children }: { children: ReactNode }) {
  return <MCPProvider>{children}</MCPProvider>
}

