import React from 'react';
import { MetaPost } from '../types';
import {
  AggregatedDistribution,
  getPostClassification,
} from '../utils/postClassification';
import {
  FileText,
  Megaphone,
  TrendingUp,
  MessageSquare,
  Sparkles,
  Database,
  ExternalLink,
  Building2,
} from 'lucide-react';

interface MiniStackedBarProps {
  label: string;
  buckets: { category: string; count: number; percentage: number }[];
  total: number;
  colors: Record<string, string>;
}

const MiniStackedBar: React.FC<MiniStackedBarProps> = ({
  label,
  buckets,
  total,
  colors,
}) => {
  const dominant = [...buckets].sort((a, b) => b.count - a.count)[0];
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[10px]">
        <span className="font-bold uppercase tracking-wider text-slate-500">{label}</span>
        {total > 0 && dominant && dominant.count > 0 ? (
          <span className="font-mono tabular-nums font-semibold text-[#0B0F19]">
            {dominant.category}{' '}
            <span className="text-[#0369A1]">({dominant.percentage.toFixed(0)}%)</span>
          </span>
        ) : (
          <span className="text-slate-400 font-mono">Sin datos</span>
        )}
      </div>
      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden flex">
        {total > 0 ? (
          buckets.map((b) =>
            b.count > 0 ? (
              <div
                key={b.category}
                style={{ width: `${b.percentage}%` }}
                className={`${colors[b.category] || 'bg-[#21B6EA]'} h-full transition-all duration-300`}
                title={`${b.category}: ${b.count} (${b.percentage.toFixed(1)}%)`}
              />
            ) : null
          )
        ) : (
          <div className="w-full h-full bg-slate-200/70" />
        )}
      </div>
    </div>
  );
};

const SENTIMENT_COLORS: Record<string, string> = {
  'MUY NEGATIVO': 'bg-rose-700',
  NEGATIVO: 'bg-rose-500',
  NEUTRO: 'bg-slate-400',
  POSITIVO: 'bg-emerald-500',
  'MUY POSITIVO': 'bg-emerald-700',
};

const INTEREST_COLORS: Record<string, string> = {
  'MUY BAJO': 'bg-slate-300',
  BAJO: 'bg-sky-300',
  MEDIO: 'bg-[#21B6EA]',
  ALTO: 'bg-[#1E293B]',
  'MUY ALTO': 'bg-[#0B0F19]',
};

const PRIORITY_COLORS: Record<string, string> = {
  'MUY BAJA': 'bg-slate-300',
  BAJA: 'bg-emerald-500',
  MEDIA: 'bg-amber-500',
  ALTA: 'bg-orange-500',
  'MUY ALTA': 'bg-rose-600',
};

interface GroupDistributionSummaryProps {
  title: string;
  variant: 'organic' | 'ad';
  count: number;
  promotedCount?: number;
  commentsCount: number;
  distribution: AggregatedDistribution;
  compact?: boolean;
}

export const GroupDistributionSummary: React.FC<GroupDistributionSummaryProps> = ({
  title,
  variant,
  count,
  promotedCount = 0,
  commentsCount,
  distribution,
  compact = false,
}) => {
  const isAd = variant === 'ad';
  return (
    <div
      className={`bg-white rounded-2xl border p-4 shadow-2xs space-y-3 ${
        isAd ? 'border-[#21B6EA]/40' : 'border-slate-200'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <div
            className={`w-7 h-7 rounded-lg flex items-center justify-center ${
              isAd
                ? 'bg-[#0B0F19] text-[#21B6EA]'
                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
            }`}
          >
            {isAd ? <Megaphone className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-[#0B0F19]">{title}</span>
              <span className="text-[11px] font-mono tabular-nums font-bold text-[#0369A1]">
                {count}
              </span>
              {isAd && promotedCount > 0 && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-amber-100 text-amber-900 px-1.5 py-0.5 rounded border border-amber-300">
                  <TrendingUp className="w-2.5 h-2.5" />
                  {promotedCount} Prom.
                </span>
              )}
            </div>
            {!compact && (
              <span className="text-[10px] text-slate-500">
                Fuente:{' '}
                {distribution.source === 'relational'
                  ? 'meta_post_comment_distribution'
                  : distribution.source === 'computed'
                  ? 'meta_comments'
                  : 'Sin análisis aún'}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums bg-[#F4F8FB] px-2 py-1 rounded-lg border border-slate-200">
          <MessageSquare className="w-3 h-3 text-[#21B6EA]" />
          <strong className="text-[#0B0F19]">{commentsCount}</strong>
          <span className="text-slate-500 font-sans text-[10px]">coment.</span>
        </div>
      </div>

      <div className={`grid gap-2.5 ${compact ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1'}`}>
        <MiniStackedBar
          label="SENTIMIENTO"
          buckets={distribution.SENTIMIENTO}
          total={distribution.totals.SENTIMIENTO}
          colors={SENTIMENT_COLORS}
        />
        <MiniStackedBar
          label="INTERES"
          buckets={distribution.INTERES}
          total={distribution.totals.INTERES}
          colors={INTEREST_COLORS}
        />
        <MiniStackedBar
          label="PRIORIDAD"
          buckets={distribution.PRIORIDAD}
          total={distribution.totals.PRIORIDAD}
          colors={PRIORITY_COLORS}
        />
      </div>
    </div>
  );
};

interface PostsTableViewProps {
  posts: MetaPost[];
  showCompanyBadge?: boolean;
  onSelect: (post: MetaPost) => void;
  onRefreshPostAi: (post: MetaPost) => void;
  onRefreshPostDb: (post: MetaPost) => void;
  refreshingPostId: string | number | null;
  refreshingDbPostId: string | number | null;
}

export const PostsTableView: React.FC<PostsTableViewProps> = ({
  posts,
  showCompanyBadge = false,
  onSelect,
  onRefreshPostAi,
  onRefreshPostDb,
  refreshingPostId,
  refreshingDbPostId,
}) => {
  const getTopCategory = (dist?: Record<string, number>) => {
    if (!dist) return null;
    const entries = Object.entries(dist).filter(([, v]) => Number(v) > 0);
    if (entries.length === 0) return null;
    entries.sort((a, b) => Number(b[1]) - Number(a[1]));
    const total = entries.reduce((acc, [, v]) => acc + Number(v), 0);
    const pct = total > 0 ? Math.round((Number(entries[0][1]) / total) * 100) : 0;
    return `${entries[0][0]} (${pct}%)`;
  };

  const formatDate = (dateStr: string | null | undefined) => {
    if (!dateStr) return 'N/A';
    try {
      return new Intl.DateTimeFormat('es-ES', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }).format(new Date(dateStr));
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto shadow-2xs">
      <table className="w-full text-left border-collapse text-xs">
        <thead>
          <tr className="bg-[#F4F8FB] border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500 font-bold">
            <th className="py-3 px-4">Tipo</th>
            {showCompanyBadge && <th className="py-3 px-3">Empresa</th>}
            <th className="py-3 px-3">Publicación / ID</th>
            <th className="py-3 px-3 text-right">Comentarios</th>
            <th className="py-3 px-3">Sentimiento</th>
            <th className="py-3 px-3">Interés</th>
            <th className="py-3 px-3">Prioridad</th>
            <th className="py-3 px-3">Fecha</th>
            <th className="py-3 px-4 text-right">Acciones</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {posts.map((post) => {
            const cls = getPostClassification(post);
            const isAd = cls.kind === 'ad';
            const detailed = post.raw_data?.detailed_distribution;
            const keyId = post.id || post.meta_post_id;
            const isRefAi = refreshingPostId === keyId;
            const isRefDb = refreshingDbPostId === keyId;

            return (
              <tr
                key={post.meta_post_id || post.id}
                onClick={() => onSelect(post)}
                className="hover:bg-[#F4F8FB]/70 transition-colors cursor-pointer align-middle"
              >
                <td className="py-3 px-4 whitespace-nowrap">
                  <div className="flex flex-col items-start gap-1">
                    {isAd ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#0B0F19] text-[#21B6EA] uppercase">
                        <Megaphone className="w-2.5 h-2.5" />
                        Anuncio
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase">
                        <FileText className="w-2.5 h-2.5" />
                        Post
                      </span>
                    )}
                    {cls.isPromoted && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-bold bg-amber-100 text-amber-900 border border-amber-300 uppercase">
                        <TrendingUp className="w-2.5 h-2.5" />
                        Promocionado
                      </span>
                    )}
                    <span className="text-[9px] font-mono text-slate-400">{cls.sourceType}</span>
                  </div>
                </td>
                {showCompanyBadge && (
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E293B]">
                      <Building2 className="w-3 h-3 text-[#0369A1]" />
                      {post.company_name || `#${post.client_id}`}
                    </span>
                  </td>
                )}
                <td className="py-3 px-3 max-w-xs">
                  <p className="text-[#0B0F19] font-medium line-clamp-2 leading-snug">
                    {post.message || <span className="italic text-slate-400">Sin texto</span>}
                  </p>
                  <div className="flex items-center gap-2 mt-1 text-[10px] font-mono text-slate-500 tabular-nums">
                    <span>ID: {post.meta_post_id}</span>
                    {post.permalink_url && (
                      <a
                        href={post.permalink_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="text-[#0369A1] hover:text-[#21B6EA]"
                        title="Abrir en Facebook"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-[#0B0F19]">
                  {post.comments_count || 0}
                </td>
                <td className="py-3 px-3 whitespace-nowrap font-mono text-[10px] text-[#1E293B] tabular-nums">
                  {getTopCategory(detailed?.sentimiento) || <span className="text-slate-400">Pendiente</span>}
                </td>
                <td className="py-3 px-3 whitespace-nowrap font-mono text-[10px] text-[#0369A1] tabular-nums">
                  {getTopCategory(detailed?.interes) || <span className="text-slate-400">Pendiente</span>}
                </td>
                <td className="py-3 px-3 whitespace-nowrap font-mono text-[10px] text-[#1E293B] tabular-nums">
                  {getTopCategory(detailed?.prioridad) || <span className="text-slate-400">Pendiente</span>}
                </td>
                <td className="py-3 px-3 whitespace-nowrap font-mono text-[10px] text-slate-500 tabular-nums">
                  {formatDate(post.created_time)}
                </td>
                <td
                  className="py-3 px-4 whitespace-nowrap text-right"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onRefreshPostDb(post)}
                      disabled={isRefDb || isRefAi}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-[#F4F8FB] text-[#0369A1] cursor-pointer disabled:opacity-50"
                      title="Refrescar desde BD"
                    >
                      <Database className={`w-3.5 h-3.5 ${isRefDb ? 'animate-spin' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRefreshPostAi(post)}
                      disabled={isRefDb || isRefAi}
                      className="p-1.5 rounded-lg bg-[#0B0F19] hover:bg-[#1E293B] text-[#21B6EA] cursor-pointer disabled:opacity-50"
                      title="Refrescar Post con IA"
                    >
                      <Sparkles className={`w-3.5 h-3.5 ${isRefAi ? 'animate-spin' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelect(post)}
                      className="px-2 py-1 text-[11px] font-bold text-[#0369A1] hover:text-[#0B0F19] hover:underline cursor-pointer"
                    >
                      Detalle
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
