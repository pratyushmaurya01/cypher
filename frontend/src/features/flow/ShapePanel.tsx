import type { FlowDetailResponse, PayloadShape } from '@/types/insights'

function ShapeBox({ title, shape, emptyText }: { title: string; shape: PayloadShape | null; emptyText: string }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--panel-2)] p-3.5">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-xs font-semibold text-[var(--text)]">{title}</h3>
        {shape && (
          <span className="rounded bg-[var(--panel-3)] px-1.5 py-0.5 text-[10px] text-[var(--text-3)]">
            {shape.confidence}
          </span>
        )}
      </div>
      {shape ? (
        <pre className="overflow-x-auto rounded-lg bg-[#04050a] p-2.5 font-mono text-[11px] text-[var(--text-2)]">
          {`{\n${shape.fields
            .map((f) => `  "${f.name}": ${f.type}${f.required === false ? ' // optional' : ''}`)
            .join(',\n')}\n}`}
        </pre>
      ) : (
        <p className="text-xs text-[var(--text-3)]">{emptyText}</p>
      )}
    </div>
  )
}

export function ShapePanel({ detail }: { detail: FlowDetailResponse }) {
  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-l border-[var(--border)] bg-[var(--panel)] overflow-y-auto p-4 space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-[var(--text)]">Auth</span>
        <span className="rounded-full border border-[var(--border)] bg-[var(--panel-2)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--text-2)]">
          {detail.auth.required ? detail.auth.mechanism ?? 'required' : 'public'}
        </span>
      </div>

      <ShapeBox
        title="Request shape"
        shape={detail.request_shape}
        emptyText="No input shape could be inferred."
      />

      <ShapeBox
        title="Response shape"
        shape={detail.response_shape}
        emptyText="No response shape could be inferred."
      />

      <div className="rounded-xl border border-[var(--border)] bg-[var(--panel-2)] p-3.5">
        <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-4)]">
          Touches the database
        </h3>
        <div className="space-y-1.5">
          {detail.db_operations.map((op, i) => (
            <div key={i} className="flex items-center justify-between font-mono text-xs">
              <span className="text-[var(--warning)]">{op.op}</span>
              <span className="text-[var(--text-2)]">{op.table}</span>
            </div>
          ))}
        </div>
      </div>

      <p className="rounded-lg border border-dashed border-[var(--border-strong)] p-2.5 text-[11px] text-[var(--text-3)]">
        Inferred from code, not live traffic.
      </p>
    </aside>
  )
}
