'use client'

import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism'
import { Check, Copy, Bot, User, Wrench, X, Loader2, AlertCircle } from 'lucide-react'

type MessageBubbleProps = {
    role: 'user' | 'assistant'
    content: string
    functionCalls?: Array<{
        name: string
        args: Record<string, unknown>
        result?: unknown
    }>
}

export function MessageBubble({ role, content, functionCalls }: MessageBubbleProps) {
    return (
        <div className={role === 'user' ? 'text-right' : 'text-left'}>
            <div className="inline-block max-w-full">
                <div className="flex items-center gap-2 mb-1 opacity-70">
                    {role === 'user' ? (
                        <>
                            <div className="text-xs uppercase font-mono font-bold ml-auto text-primary">
                                YOU
                            </div>
                            <User size={14} className="text-primary" />
                        </>
                    ) : (
                        <>
                            <Bot size={14} className="text-accent" />
                            <div className="text-xs uppercase font-mono font-bold text-accent">
                                AI
                            </div>
                        </>
                    )}
                </div>
                <div
                    className={
                        role === 'user'
                            ? 'border-l-4 border-l-primary bg-secondary/50 text-foreground px-4 py-2 shadow-none'
                            : 'border-l-4 border-l-accent bg-card text-card-foreground px-4 py-2 shadow-none w-full overflow-hidden'
                    }
                >
                    {role === 'user' ? (
                        <div className="whitespace-pre-wrap font-sans">
                            {content}
                        </div>
                    ) : (
                        <div className="markdown-body font-sans text-sm">
                            {/* 함수 호출 시각화 */}
                            {functionCalls && functionCalls.length > 0 && (
                                <div className="mb-4 space-y-2">
                                    {functionCalls.map((funcCall, idx) => {
                                        // 결과 상태 판단
                                        const hasResult = funcCall.result !== undefined
                                        const hasError = hasResult && 
                                            typeof funcCall.result === 'object' && 
                                            funcCall.result !== null &&
                                            'error' in funcCall.result
                                        const isSuccess = hasResult && !hasError
                                        const isLoading = !hasResult

                                        return (
                                            <div
                                                key={idx}
                                                className={`border-2 p-3 rounded-sm ${
                                                    isSuccess
                                                        ? 'border-green-500/50 bg-green-500/10'
                                                        : hasError
                                                        ? 'border-red-500/50 bg-red-500/10'
                                                        : 'border-accent/50 bg-accent/10'
                                                }`}
                                            >
                                                <div className="flex items-center gap-2 mb-2">
                                                    <Wrench size={14} className="text-accent" />
                                                    <span className="text-xs font-bold text-accent uppercase">
                                                        Function Call: {funcCall.name}
                                                    </span>
                                                    {/* 상태 아이콘 */}
                                                    {isLoading && (
                                                        <Loader2 size={14} className="text-accent animate-spin ml-auto" />
                                                    )}
                                                    {isSuccess && (
                                                        <div className="flex items-center gap-1 ml-auto">
                                                            <Check size={14} className="text-green-500" />
                                                            <span className="text-[10px] text-green-500 font-bold uppercase">
                                                                Success
                                                            </span>
                                                        </div>
                                                    )}
                                                    {hasError && (
                                                        <div className="flex items-center gap-1 ml-auto">
                                                            <X size={14} className="text-red-500" />
                                                            <span className="text-[10px] text-red-500 font-bold uppercase">
                                                                Failed
                                                            </span>
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="text-xs space-y-1">
                                                    <div>
                                                        <span className="font-bold text-muted-foreground">
                                                            Arguments:
                                                        </span>
                                                        <pre className="mt-1 p-2 bg-muted rounded text-[10px] overflow-x-auto">
                                                            {JSON.stringify(funcCall.args, null, 2)}
                                                        </pre>
                                                    </div>
                                                    {hasResult && (
                                                        <div>
                                                            <div className="flex items-center gap-2 mb-1">
                                                                <span className="font-bold text-muted-foreground">
                                                                    Result:
                                                                </span>
                                                                {hasError && (
                                                                    <AlertCircle size={12} className="text-red-500" />
                                                                )}
                                                            </div>
                                                            <pre className={`mt-1 p-2 rounded text-[10px] overflow-x-auto ${
                                                                hasError ? 'bg-red-500/20 border border-red-500/30' : 'bg-muted'
                                                            }`}>
                                                                {JSON.stringify(funcCall.result, null, 2)}
                                                            </pre>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        )
                                    })}
                                </div>
                            )}
                            <ReactMarkdown
                                remarkPlugins={[remarkGfm]}
                                components={{
                                    code({
                                        // eslint-disable-next-line @typescript-eslint/no-unused-vars
                                        node,
                                        inline,
                                        className,
                                        children,
                                        ...props
                                        // eslint-disable-next-line @typescript-eslint/no-explicit-any
                                    }: any) {
                                        const match = /language-(\w+)/.exec(
                                            className || ''
                                        )
                                        const codeString = String(children).replace(
                                            /\n$/,
                                            ''
                                        )

                                        if (!inline && match) {
                                            return (
                                                <CodeBlock
                                                    language={match[1]}
                                                    value={codeString}
                                                    {...props}
                                                />
                                            )
                                        }

                                        return (
                                            <code
                                                className="bg-muted px-1 py-0.5 rounded text-foreground font-medium font-mono"
                                                {...props}
                                            >
                                                {children}
                                            </code>
                                        )
                                    },
                                    // 링크 스타일 커스텀
                                    a: ({ node, ...props }) => (
                                        <a
                                            className="text-accent underline hover:text-accent/80 font-medium"
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            {...props}
                                        />
                                    ),
                                    // 리스트 스타일 커스텀
                                    ul: ({ node, ...props }) => (
                                        <ul
                                            className="list-disc pl-4 my-2 space-y-1 marker:text-accent"
                                            {...props}
                                        />
                                    ),
                                    ol: ({ node, ...props }) => (
                                        <ol
                                            className="list-decimal pl-4 my-2 space-y-1 marker:text-accent font-medium"
                                            {...props}
                                        />
                                    ),
                                    // 인용문 스타일 커스텀
                                    blockquote: ({ node, ...props }) => (
                                        <blockquote
                                            className="border-l-4 border-accent pl-4 py-1 my-2 bg-muted/30 italic text-muted-foreground"
                                            {...props}
                                        />
                                    ),
                                    // 테이블 스타일 커스텀
                                    table: ({ node, ...props }) => (
                                        <div className="overflow-x-auto my-4 border border-border rounded-sm">
                                            <table
                                                className="w-full text-left border-collapse"
                                                {...props}
                                            />
                                        </div>
                                    ),
                                    th: ({ node, ...props }) => (
                                        <th
                                            className="border-b border-border bg-muted/50 p-2 font-bold text-accent"
                                            {...props}
                                        />
                                    ),
                                    td: ({ node, ...props }) => (
                                        <td
                                            className="border-b border-border p-2"
                                            {...props}
                                        />
                                    )
                                }}
                            >
                                {content}
                            </ReactMarkdown>
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}

function CodeBlock({
    language,
    value
}: {
    language: string
    value: string
}) {
    const [copied, setCopied] = useState(false)

    const handleCopy = async () => {
        await navigator.clipboard.writeText(value)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
    }

    return (
        <div className="my-4 border-2 border-border bg-[#1e1e1e] rounded-sm overflow-hidden shadow-[4px_4px_0px_0px_var(--color-border)]">
            <div className="flex items-center justify-between px-3 py-1 bg-[#2d2d2d] border-b border-gray-700">
                <span className="text-xs text-gray-400 uppercase font-bold">
                    {language}
                </span>
                <button
                    onClick={handleCopy}
                    className="flex items-center gap-1 text-xs text-gray-400 hover:text-white transition-colors uppercase font-bold"
                    aria-label="Copy code"
                >
                    {copied ? (
                        <>
                            <Check size={12} className="text-green-500" />
                            <span className="text-green-500">COPIED</span>
                        </>
                    ) : (
                        <>
                            <Copy size={12} />
                            <span>COPY</span>
                        </>
                    )}
                </button>
            </div>
            <div className="p-0 overflow-x-auto">
                <SyntaxHighlighter
                    language={language}
                    style={vscDarkPlus}
                    customStyle={{
                        margin: 0,
                        padding: '1rem',
                        fontSize: '0.875rem',
                        lineHeight: '1.5',
                        background: 'transparent'
                    }}
                    wrapLines={true}
                    wrapLongLines={true}
                >
                    {value}
                </SyntaxHighlighter>
            </div>
        </div>
    )
}

