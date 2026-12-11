import React, { useState } from 'react';
import {
  DatabaseZap,
  Play,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  Lock,
  Layers,
  Save,
  AlertTriangle,
} from 'lucide-react';
import { ACIDTestResult } from '../types';
import { api } from '../services/api';

export const AcidComplianceView: React.FC = () => {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testResponse, setTestResponse] = useState<{
    timestamp: string;
    allPassed: boolean;
    testResults: ACIDTestResult[];
  } | null>(null);

  const handleRunTests = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await api.runAcidTests();
      setTestResponse(res);
    } catch (err: any) {
      setError(err.message || 'Failed to execute ACID tests');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E6E4DD] dark:border-[#302E2A]">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#191815] dark:text-[#F3F1EB] tracking-tight">
            ACID Compliance & Concurrency Suite
          </h1>
          <p className="text-sm text-[#5C5A54] dark:text-[#B4AFA6] mt-1 max-w-2xl">
            Live programmatic verification of Atomicity, Consistency, Isolation, and Durability guarantees running directly against the relational database engine.
          </p>
        </div>

        <button
          onClick={handleRunTests}
          disabled={running}
          className="px-4 py-2.5 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] disabled:opacity-50 text-white dark:text-[#191815] font-medium text-xs flex items-center gap-2 transition-colors shrink-0 cursor-pointer whitespace-nowrap"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          {running ? 'Executing Verification Tests...' : 'Run Live ACID Verification'}
        </button>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl bg-[#FDF2F2] dark:bg-[#2D1616] border border-[#F5C6C4] dark:border-[#522525] text-[#B42318] dark:text-[#FCA5A5] text-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={() => setError(null)} className="text-xs font-medium underline underline-offset-2 cursor-pointer shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {/* 4 Pillars Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)] space-y-2.5 text-xs">
          <div className="flex items-center gap-2 text-[#191815] dark:text-[#F3F1EB] font-semibold">
            <ShieldCheck className="w-4 h-4 text-[#B45309] dark:text-[#F5B041]" /> A — Atomicity
          </div>
          <p className="text-[#5C5A54] dark:text-[#B4AFA6] leading-relaxed">
            All operations in a maintenance report submission commit together or roll back completely upon error.
          </p>
          <div className="text-[11px] font-mono text-[#85827A] dark:text-[#8C877E] pt-1 border-t border-[#EFECE6] dark:border-[#2A2824]">
            db.transaction()
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)] space-y-2.5 text-xs">
          <div className="flex items-center gap-2 text-[#191815] dark:text-[#F3F1EB] font-semibold">
            <Layers className="w-4 h-4 text-[#1E4E8C] dark:text-[#93C5FD]" /> C — Consistency
          </div>
          <p className="text-[#5C5A54] dark:text-[#B4AFA6] leading-relaxed">
            Enforces strict constraints: non-negative inventory quantities, valid foreign keys, and valid state transitions.
          </p>
          <div className="text-[11px] font-mono text-[#85827A] dark:text-[#8C877E] pt-1 border-t border-[#EFECE6] dark:border-[#2A2824]">
            CHECK & FOREIGN KEY
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)] space-y-2.5 text-xs">
          <div className="flex items-center gap-2 text-[#191815] dark:text-[#F3F1EB] font-semibold">
            <Lock className="w-4 h-4 text-[#5B21B6] dark:text-[#C4B5FD]" /> I — Isolation
          </div>
          <p className="text-[#5C5A54] dark:text-[#B4AFA6] leading-relaxed">
            Concurrent technician requests issuing identical remaining stock cannot produce race conditions or oversell parts.
          </p>
          <div className="text-[11px] font-mono text-[#85827A] dark:text-[#8C877E] pt-1 border-t border-[#EFECE6] dark:border-[#2A2824]">
            Serializable WAL Isolation
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)] space-y-2.5 text-xs">
          <div className="flex items-center gap-2 text-[#191815] dark:text-[#F3F1EB] font-semibold">
            <Save className="w-4 h-4 text-[#156B3E] dark:text-[#6EE7A8]" /> D — Durability
          </div>
          <p className="text-[#5C5A54] dark:text-[#B4AFA6] leading-relaxed">
            Committed maintenance records and inventory logs are flushed to write-ahead logs on disk without data loss.
          </p>
          <div className="text-[11px] font-mono text-[#85827A] dark:text-[#8C877E] pt-1 border-t border-[#EFECE6] dark:border-[#2A2824]">
            WAL & Synchronous Checkpoints
          </div>
        </div>
      </div>

      {/* Live Test Results Display */}
      {testResponse ? (
        <section className="rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EFECE6] dark:border-[#2A2824] flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2.5">
              <span className={`w-2.5 h-2.5 rounded-full ${testResponse.allPassed ? 'bg-[#156B3E]' : 'bg-[#B42318]'}`} />
              <h2 className="font-serif text-lg font-semibold text-[#191815] dark:text-[#F3F1EB]">
                Test Execution Results ({testResponse.testResults.length} completed)
              </h2>
            </div>
            <span className="font-mono text-xs text-[#85827A] dark:text-[#8C877E] tabular-nums">
              {testResponse.timestamp} PHT
            </span>
          </div>

          <div className="divide-y divide-[#EFECE6] dark:divide-[#2A2824]">
            {testResponse.testResults.map((t, idx) => (
              <div key={idx} className="p-5 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {t.status === 'PASSED' ? (
                      <CheckCircle2 className="w-4 h-4 text-[#156B3E] dark:text-[#6EE7A8] shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-[#B42318] dark:text-[#FCA5A5] shrink-0" />
                    )}
                    <span className="font-semibold text-sm text-[#191815] dark:text-[#F3F1EB]">{t.testName}</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-medium border ${
                      t.status === 'PASSED'
                        ? 'bg-[#EEF8F2] dark:bg-[#13291D] text-[#156B3E] dark:text-[#6EE7A8] border-[#C5E8D4] dark:border-[#1F4A33]'
                        : 'bg-[#FDF2F2] dark:bg-[#2D1616] text-[#B42318] dark:text-[#FCA5A5] border-[#F5C6C4] dark:border-[#522525]'
                    }`}
                  >
                    {t.status}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3.5 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824] font-mono text-[11px]">
                  <div>
                    <span className="text-[#85827A] dark:text-[#8C877E] block text-[10px] font-sans font-medium mb-0.5">Initial State</span>
                    <span className="text-[#191815] dark:text-[#F3F1EB]">{t.initialState}</span>
                  </div>
                  <div>
                    <span className="text-[#85827A] dark:text-[#8C877E] block text-[10px] font-sans font-medium mb-0.5">Action Under Test</span>
                    <span className="text-[#B45309] dark:text-[#F5B041]">{t.simulatedAction}</span>
                  </div>
                  <div>
                    <span className="text-[#85827A] dark:text-[#8C877E] block text-[10px] font-sans font-medium mb-0.5">Verified Final State</span>
                    <span className="text-[#156B3E] dark:text-[#6EE7A8] font-medium">{t.finalState}</span>
                  </div>
                </div>

                <p className="text-[#5C5A54] dark:text-[#B4AFA6] leading-relaxed">{t.explanation}</p>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <div className="p-14 rounded-2xl bg-white dark:bg-[#22211E] border border-dashed border-[#DFDDD5] dark:border-[#3A3731] text-center space-y-2">
          <DatabaseZap className="w-7 h-7 mx-auto text-[#85827A] dark:text-[#8C877E]" />
          <p className="font-serif text-lg font-semibold text-[#191815] dark:text-[#F3F1EB]">ACID Test Runner Ready</p>
          <p className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] max-w-md mx-auto leading-relaxed">
            Click &ldquo;Run Live ACID Verification&rdquo; above to execute transactions against the backend engine and verify atomicity rollback, constraint consistency, concurrency isolation, and WAL durability.
          </p>
        </div>
      )}

      {/* Database Schema & Technical Architecture Documentation */}
      <section className="p-6 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)] space-y-4">
        <h2 className="font-serif text-lg font-semibold text-[#191815] dark:text-[#F3F1EB]">
          Relational Schema & Transaction Architecture
        </h2>

        <div className="p-5 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824] text-xs text-[#5C5A54] dark:text-[#B4AFA6] space-y-3.5 leading-relaxed">
          <div>
            <strong className="text-[#191815] dark:text-[#F3F1EB] font-semibold">1. Atomic Part Issuance & Maintenance Submission</strong>
            <p className="mt-0.5">
              Executed in a single <code className="font-mono text-[#B45309] dark:text-[#F5B041]">db.transaction()</code>. When parts are consumed in <code className="font-mono text-[#191815] dark:text-[#F3F1EB]">/api/work-orders/:id/submit-report</code>, the engine queries the current balance. If available stock is below the requested quantity, an error is thrown, unwinding all uncommitted modifications to <code className="font-mono text-[#191815] dark:text-[#F3F1EB]">work_orders</code>, <code className="font-mono text-[#191815] dark:text-[#F3F1EB]">work_order_parts</code>, and <code className="font-mono text-[#191815] dark:text-[#F3F1EB]">inventory_transactions</code>.
            </p>
          </div>

          <div>
            <strong className="text-[#191815] dark:text-[#F3F1EB] font-semibold">2. Invariant Consistency Constraints</strong>
            <p className="mt-0.5">
              The table <code className="font-mono text-[#191815] dark:text-[#F3F1EB]">parts_inventory</code> defines <code className="font-mono text-[#B45309] dark:text-[#F5B041]">CHECK(quantity_on_hand &gt;= 0)</code>. Any update that would drive inventory negative is rejected at the database level with a constraint violation. Strict relational foreign keys are enforced across all operational tables.
            </p>
          </div>

          <div>
            <strong className="text-[#191815] dark:text-[#F3F1EB] font-semibold">3. Concurrency & Isolation</strong>
            <p className="mt-0.5">
              PostgreSQL provides ACID transaction isolation. Read queries execute with snapshot isolation, and write transactions are serialized with connection pooling without dirty reads or phantom updates.
            </p>
          </div>

          <div>
            <strong className="text-[#191815] dark:text-[#F3F1EB] font-semibold">4. Crash Durability</strong>
            <p className="mt-0.5">
              Committed transactions are recorded in Write-Ahead Logs (WAL) on persistent storage, ensuring non-volatile data retention across restarts and failovers.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
