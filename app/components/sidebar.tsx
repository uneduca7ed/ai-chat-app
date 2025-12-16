'use client'

import { Plus, MessageSquare, Trash2, X } from 'lucide-react'
import { useState, useEffect } from 'react'
import { v4 as uuidv4 } from 'uuid'

export type ChatSession = {
    id: string
    title: string
    createdAt: number
    preview: string
}

type SidebarProps = {
    sessions: ChatSession[]
    currentSessionId: string | null
    onNewChat: () => void
    onSelectSession: (id: string) => void
    onDeleteSession: (id: string) => void
    isOpen: boolean
    onClose: () => void
}

export function Sidebar({
    sessions,
    currentSessionId,
    onNewChat,
    onSelectSession,
    onDeleteSession,
    isOpen,
    onClose
}: SidebarProps) {
    return (
        <>
            {/* Mobile Overlay */}
            {isOpen && (
                <div
                    className="fixed inset-0 bg-black/50 z-40 md:hidden"
                    onClick={onClose}
                />
            )}

            {/* Sidebar Content */}
            <div
                className={`fixed top-0 left-0 bottom-0 w-64 bg-card border-r-2 border-border transition-transform z-50 md:relative md:translate-x-0 ${
                    isOpen ? 'translate-x-0' : '-translate-x-full'
                }`}
            >
                <div className="flex flex-col h-full">
                    {/* Header */}
                    <div className="p-4 border-b-2 border-border border-dashed flex items-center justify-between">
                        <h2 className="font-bold text-primary font-mono">
                            HISTORY
                        </h2>
                        <button
                            onClick={onClose}
                            className="md:hidden p-1 hover:bg-muted"
                        >
                            <X size={20} />
                        </button>
                    </div>

                    {/* New Chat Button */}
                    <div className="p-4">
                        <button
                            onClick={() => {
                                onNewChat()
                                onClose() // 모바일에서 닫기
                            }}
                            className="w-full flex items-center gap-2 justify-center px-4 py-2 border-2 border-primary bg-primary text-primary-foreground font-bold hover:bg-primary/90 shadow-[4px_4px_0px_0px_rgba(0,0,0,0.2)] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] transition-all uppercase"
                        >
                            <Plus size={16} />
                            NEW CHAT
                        </button>
                    </div>

                    {/* Session List */}
                    <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-2">
                        {sessions.length === 0 ? (
                            <div className="text-xs text-muted-foreground text-center py-4 font-mono">
                                NO HISTORY
                            </div>
                        ) : (
                            sessions.map(session => (
                                <div
                                    key={session.id}
                                    className={`group flex items-center justify-between p-2 border cursor-pointer transition-all ${
                                        currentSessionId === session.id
                                            ? 'border-primary bg-primary/5'
                                            : 'border-border hover:border-primary/50'
                                    }`}
                                    onClick={() => {
                                        onSelectSession(session.id)
                                        onClose()
                                    }}
                                >
                                    <div className="flex-1 min-w-0 mr-2">
                                        <div className="font-bold text-xs truncate font-mono mb-1 text-foreground">
                                            {session.title || 'Untitled'}
                                        </div>
                                        <div className="text-[10px] text-muted-foreground truncate font-mono">
                                            {session.preview}
                                        </div>
                                    </div>
                                    <button
                                        onClick={e => {
                                            e.stopPropagation()
                                            if (
                                                confirm(
                                                    'DELETE THIS SESSION?'
                                                )
                                            ) {
                                                onDeleteSession(session.id)
                                            }
                                        }}
                                        className="opacity-0 group-hover:opacity-100 p-1 hover:bg-destructive hover:text-destructive-foreground transition-all"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>
        </>
    )
}

