import React, { useState, useEffect } from 'react';
import {
  Database,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
  X,
  Server,
  Layers
} from 'lucide-react';
import {
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  SUPABASE_PROJECT_REF,
  SUPABASE_DASHBOARD_URL,
  testSupabaseConnection,
} from '../lib/supabase';

interface SupabaseModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SupabaseModal: React.FC<SupabaseModalProps> = ({ isOpen, onClose }) => {
  const [testing, setTesting] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [connStatus, setConnStatus] = useState<{
    tested: boolean;
    connected: boolean;
    message: string;
    tablesFound?: string[];
    missingTables?: string[];
  }>({
    tested: false,
    connected: true,
    message: 'Supabase client initialized.',
  });

  const checkConnection = async () => {
    setTesting(true);
    try {
      const res = await testSupabaseConnection();
      setConnStatus({
        tested: true,
        connected: res.connected,
        message: res.message,
        tablesFound: res.tablesFound,
        missingTables: res.missingTables,
      });
    } finally {
      setTesting(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      checkConnection();
    }
  }, [isOpen]);

  const copyAnonKey = () => {
    navigator.clipboard.writeText(SUPABASE_ANON_KEY);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  };

  const copySqlSchema = async () => {
    try {
      const res = await fetch('/supabase-schema.sql');
      const sqlText = await res.text();
      navigator.clipboard.writeText(sqlText);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2000);
    } catch {
      // Fallback
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2000);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#191815]/40 dark:bg-black/65 backdrop-blur-[2px] p-4">
      <div className="bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] w-full max-w-2xl rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh] text-[#191815] dark:text-[#F3F1EB]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EFECE6] dark:border-[#2A2824] bg-[#FAF9F6] dark:bg-[#1D1C19]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#EEF8F2] dark:bg-[#13291D] border border-[#C5E8D4] dark:border-[#1F4A33] flex items-center justify-center text-[#156B3E] dark:text-[#6EE7A8]">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-serif text-base font-semibold text-[#191815] dark:text-[#F3F1EB] flex items-center gap-2">
                Supabase Backend Integration
                <span className="text-[10px] uppercase font-mono font-medium px-2 py-0.5 rounded-md bg-[#EEF8F2] dark:bg-[#13291D] text-[#156B3E] dark:text-[#6EE7A8] border border-[#C5E8D4] dark:border-[#1F4A33]">
                  Active
                </span>
              </h3>
              <p className="text-xs text-[#5C5A54] dark:text-[#B4AFA6]">
                Connected to project <span className="font-mono text-[#191815] dark:text-[#F3F1EB] font-medium">{SUPABASE_PROJECT_REF}</span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#85827A] dark:text-[#8C877E] hover:text-[#191815] dark:hover:text-[#F3F1EB] rounded-lg hover:bg-[#EFECE6] dark:hover:bg-[#2E2C28] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs">
          {/* Credentials Info */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824] rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] mb-1.5 flex items-center justify-between">
                <span>Supabase Project URL</span>
                <a
                  href={SUPABASE_DASHBOARD_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#156B3E] dark:text-[#6EE7A8] hover:underline flex items-center gap-1 text-[11px] font-medium"
                >
                  Dashboard <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <div className="font-mono text-xs text-[#191815] dark:text-[#F3F1EB] select-all break-all">
                {SUPABASE_URL}
              </div>
            </div>

            <div className="bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824] rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] mb-1.5 flex items-center justify-between">
                <span>Public Anon Key</span>
                <button
                  onClick={copyAnonKey}
                  className="text-[#156B3E] dark:text-[#6EE7A8] hover:underline flex items-center gap-1 text-[11px] font-medium cursor-pointer"
                >
                  {copiedKey ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedKey ? 'Copied' : 'Copy Key'}
                </button>
              </div>
              <div className="font-mono text-xs text-[#5C5A54] dark:text-[#B4AFA6] truncate">
                {SUPABASE_ANON_KEY.substring(0, 24)}...
              </div>
            </div>
          </div>

          {/* Connection & Table Status */}
          <div className="bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824] rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 font-medium text-[#191815] dark:text-[#F3F1EB] text-xs">
                <Server className="w-4 h-4 text-[#5C5A54] dark:text-[#B4AFA6]" />
                Live PostgREST &amp; Schema Status
              </div>
              <button
                onClick={checkConnection}
                disabled={testing}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#191815] dark:text-[#F3F1EB] rounded-lg border border-[#DFDDD5] dark:border-[#3A3731] font-medium transition-colors disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin text-[#156B3E] dark:text-[#6EE7A8]' : 'text-[#5C5A54] dark:text-[#B4AFA6]'}`} />
                <span>{testing ? 'Testing...' : 'Re-verify'}</span>
              </button>
            </div>

            <div className="flex items-start gap-2.5 text-xs text-[#5C5A54] dark:text-[#B4AFA6] bg-white dark:bg-[#22211E] p-3.5 rounded-lg border border-[#EFECE6] dark:border-[#2A2824]">
              {connStatus.connected ? (
                <CheckCircle2 className="w-4 h-4 text-[#156B3E] dark:text-[#6EE7A8] shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-[#9A4E0B] dark:text-[#F6B966] shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-medium text-[#191815] dark:text-[#F3F1EB]">{connStatus.message}</p>
                {connStatus.missingTables && connStatus.missingTables.length > 0 && (
                  <p className="text-[#5C5A54] dark:text-[#B4AFA6] mt-1 text-[11px]">
                    To sync live tables to Supabase, run the SQL script below in your Supabase SQL Editor.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* 1-Click SQL Setup instructions */}
          <div className="border border-[#C5E8D4] dark:border-[#1F4A33] bg-[#EEF8F2]/60 dark:bg-[#13291D]/70 rounded-xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2 font-semibold text-[#156B3E] dark:text-[#6EE7A8] text-xs">
                <Layers className="w-4 h-4" />
                Setup Schema in Supabase SQL Editor
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={copySqlSchema}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#156B3E] hover:bg-[#115732] text-white rounded-lg text-xs font-medium transition-colors cursor-pointer"
                >
                  {copiedSql ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedSql ? 'SQL Copied!' : 'Copy SQL Schema'}</span>
                </button>
                <a
                  href={`https://supabase.com/dashboard/project/${SUPABASE_PROJECT_REF}/sql/new`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#191815] dark:text-[#F3F1EB] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-xs font-medium transition-colors"
                >
                  <span>Open SQL Editor</span>
                  <ExternalLink className="w-3 h-3 text-[#5C5A54] dark:text-[#B4AFA6]" />
                </a>
              </div>
            </div>
            <p className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] leading-relaxed">
              Click <strong className="text-[#191815] dark:text-[#F3F1EB] font-semibold">Copy SQL Schema</strong> and paste it directly into your Supabase SQL Editor, then click <strong className="text-[#156B3E] dark:text-[#6EE7A8] font-semibold">Run</strong>. It creates all tables (<code className="font-mono text-[#191815] dark:text-[#F3F1EB]">users</code>, <code className="font-mono text-[#191815] dark:text-[#F3F1EB]">equipment</code>, <code className="font-mono text-[#191815] dark:text-[#F3F1EB]">work_orders</code>, <code className="font-mono text-[#191815] dark:text-[#F3F1EB]">parts_inventory</code>, etc.), sets up Row Level Security (RLS) policies for your anon key, and seeds Kirahon Solar Power Plant equipment.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-[#EFECE6] dark:border-[#2A2824] bg-[#FAF9F6] dark:bg-[#1D1C19] flex items-center justify-between text-xs text-[#85827A] dark:text-[#8C877E]">
          <span>
            Client connection active via <code className="font-mono text-[#156B3E] dark:text-[#6EE7A8]">@supabase/supabase-js</code>
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#5C5A54] dark:text-[#B4AFA6] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg font-medium transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
