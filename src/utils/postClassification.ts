import {
  MetaPost,
  MetaPostCommentDistribution,
  PostClassification,
  PostContentKind,
} from '../types';

export const SENTIMENT_ORDER = [
  'MUY NEGATIVO',
  'NEGATIVO',
  'NEUTRO',
  'POSITIVO',
  'MUY POSITIVO',
] as const;

export const INTEREST_ORDER = [
  'MUY BAJO',
  'BAJO',
  'MEDIO',
  'ALTO',
  'MUY ALTO',
] as const;

export const PRIORITY_ORDER = [
  'MUY BAJA',
  'BAJA',
  'MEDIA',
  'ALTA',
  'MUY ALTA',
] as const;

function hasNonEmptyValue(val: unknown): boolean {
  if (val === null || val === undefined) return false;
  if (typeof val === 'string') return val.trim().length > 0 && val.trim().toLowerCase() !== 'null';
  if (typeof val === 'number') return !isNaN(val) && val !== 0;
  if (Array.isArray(val)) return val.length > 0;
  if (typeof val === 'object') return Object.keys(val as Record<string, unknown>).length > 0;
  return Boolean(val);
}

function normalizeSourceHistory(value: unknown): string[] {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (typeof item === 'string') return item.trim().toLowerCase();
        if (item && typeof item === 'object') {
          const rec = item as Record<string, unknown>;
          return String(rec.source_type || rec.type || rec.value || '').trim().toLowerCase();
        }
        return '';
      })
      .filter(Boolean);
  }
  if (typeof value === 'string') {
    return value
      .split(/[,;|]/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
  }
  return [];
}

/**
 * Clasifica un registro de public.meta_posts entre:
 * - Anuncio (ad): source_type === 'ad_post' o presencia de metadata de pauta (_ad_id / _effective_object_story_id / _ads)
 * - Post (organic): source_type === 'organic' o distinto de 'ad_post' sin pauta
 * - Promocionado (isPromoted): si tiene source_type === 'ad_post' y además historial/marca de publicación orgánica previa
 */
export function classifyMetaPost(
  post: Partial<MetaPost>,
  organicPostIds?: Set<string>
): PostClassification {
  const raw = (post.raw_data || {}) as Record<string, any>;
  const rawSourceType = String(post.source_type ?? raw.source_type ?? '').trim().toLowerCase();

  const adIdValue = post._ad_id ?? raw._ad_id ?? raw.ad_id ?? null;
  const effectiveStoryValue =
    post._effective_object_story_id ?? raw._effective_object_story_id ?? raw.effective_object_story_id ?? null;
  const adsValue = post._ads ?? raw._ads ?? raw.ads ?? null;

  const hasAdId = hasNonEmptyValue(adIdValue);
  const hasEffectiveStoryId = hasNonEmptyValue(effectiveStoryValue);
  const hasAdsArray = hasNonEmptyValue(adsValue);

  const adsCount = Array.isArray(adsValue)
    ? adsValue.length
    : hasAdsArray
    ? 1
    : hasAdId
    ? 1
    : 0;

  const isAdBySourceType = rawSourceType === 'ad_post';
  const isAdByMetadata = hasAdId || hasEffectiveStoryId || hasAdsArray;
  const kind: PostContentKind = isAdBySourceType || isAdByMetadata ? 'ad' : 'organic';

  // Detectar si fue un post orgánico previamente promocionado
  let isPromoted = false;
  if (isAdBySourceType) {
    const historyTokens = [
      ...normalizeSourceHistory(raw._source_history),
      ...normalizeSourceHistory(raw.source_history),
      ...normalizeSourceHistory(post.source_history),
    ];

    const explicitOrganicFlag = Boolean(
      post.is_promoted === true ||
      post.was_organic === true ||
      raw.is_promoted === true ||
      raw._is_promoted === true ||
      raw.was_organic === true ||
      raw._was_organic === true ||
      raw.promoted_post === true ||
      raw._promoted_from_organic === true ||
      raw._organic_origin === true ||
      String(raw._previous_source_type || '').trim().toLowerCase() === 'organic' ||
      String(raw.previous_source_type || '').trim().toLowerCase() === 'organic' ||
      String(raw.original_source_type || '').trim().toLowerCase() === 'organic' ||
      String(raw._original_source_type || '').trim().toLowerCase() === 'organic' ||
      String(raw._ad_origin || '').trim().toLowerCase() === 'organic' ||
      String(post.original_source_type || '').trim().toLowerCase() === 'organic' ||
      String(post.previous_source_type || '').trim().toLowerCase() === 'organic' ||
      historyTokens.some((t) => t === 'organic' || t.includes('organic'))
    );

    const storyMatchesOrganic = Boolean(
      hasEffectiveStoryId &&
      organicPostIds &&
      organicPostIds.has(String(effectiveStoryValue).trim())
    );

    const selfMatchesOrganic = Boolean(
      post.meta_post_id &&
      organicPostIds &&
      organicPostIds.has(String(post.meta_post_id).trim())
    );

    // También marcar como promocionado si en _ads algún anuncio referencia explícitamente un organic story o promoted
    const adItemIndicatesPromoted =
      Array.isArray(adsValue) &&
      adsValue.some((ad: any) => {
        if (!ad || typeof ad !== 'object') return false;
        return Boolean(
          ad.is_promoted === true ||
          ad.promoted_post === true ||
          ad.was_organic === true ||
          String(ad.origin || ad.source_type || '').toLowerCase() === 'organic'
        );
      });

    isPromoted =
      explicitOrganicFlag ||
      storyMatchesOrganic ||
      selfMatchesOrganic ||
      adItemIndicatesPromoted;
  }

  let reason = 'Publicación orgánica';
  if (kind === 'ad') {
    if (isPromoted) {
      reason = 'source_type = ad_post con origen orgánico previo (Promocionado)';
    } else if (isAdBySourceType) {
      reason = 'source_type = ad_post';
    } else if (hasAdId) {
      reason = 'Metadata de pauta (_ad_id)';
    } else if (hasEffectiveStoryId) {
      reason = 'Metadata de pauta (_effective_object_story_id)';
    } else {
      reason = 'Metadata de pauta (_ads)';
    }
  } else if (rawSourceType) {
    reason = `source_type = ${rawSourceType}`;
  }

  return {
    kind,
    isPromoted,
    sourceType: rawSourceType || (kind === 'ad' ? 'ad_post' : 'organic'),
    reason,
    adId: hasAdId ? String(adIdValue) : null,
    effectiveStoryId: hasEffectiveStoryId ? String(effectiveStoryValue) : null,
    adsCount,
  };
}

export function getPostClassification(post: MetaPost): PostClassification {
  if (post.classification) return post.classification;
  return classifyMetaPost(post);
}

export function normalizeDimensionName(dim: string | null | undefined): 'SENTIMIENTO' | 'INTERES' | 'PRIORIDAD' {
  const upper = String(dim || '').toUpperCase().trim();
  if (upper.includes('SENT')) return 'SENTIMIENTO';
  if (upper.includes('INTER')) return 'INTERES';
  return 'PRIORIDAD';
}

export function normalizeCategoryLabel(
  dimension: 'SENTIMIENTO' | 'INTERES' | 'PRIORIDAD',
  category: string | null | undefined
): string {
  const upper = String(category || '').toUpperCase().trim().replace(/_/g, ' ');
  if (dimension === 'SENTIMIENTO') {
    if (upper.includes('MUY POS')) return 'MUY POSITIVO';
    if (upper.includes('MUY NEG')) return 'MUY NEGATIVO';
    if (upper.includes('POS')) return 'POSITIVO';
    if (upper.includes('NEG')) return 'NEGATIVO';
    return 'NEUTRO';
  }
  if (dimension === 'INTERES') {
    if (upper.includes('MUY ALT')) return 'MUY ALTO';
    if (upper.includes('ALT')) return 'ALTO';
    if (upper.includes('MED')) return 'MEDIO';
    if (upper.includes('MUY BAJ') || upper.includes('NINGUN') || upper === 'NONE') return 'MUY BAJO';
    if (upper.includes('BAJ')) return 'BAJO';
    return 'MUY BAJO';
  }
  if (upper.includes('MUY ALT') || upper.includes('URGENT')) return 'MUY ALTA';
  if (upper.includes('ALT')) return 'ALTA';
  if (upper.includes('MED')) return 'MEDIA';
  if (upper.includes('MUY BAJ')) return 'MUY BAJA';
  if (upper.includes('BAJ')) return 'BAJA';
  return 'BAJA';
}

export interface DimensionBucket {
  category: string;
  count: number;
  percentage: number;
}

export interface AggregatedDistribution {
  SENTIMIENTO: DimensionBucket[];
  INTERES: DimensionBucket[];
  PRIORIDAD: DimensionBucket[];
  totals: {
    SENTIMIENTO: number;
    INTERES: number;
    PRIORIDAD: number;
  };
  source: 'relational' | 'computed' | 'none';
}

/**
 * Construye la distribución normalizada (conteo y porcentaje) a partir de filas
 * de public.meta_post_comment_distribution (o fallback desde detailed_distribution).
 */
export function buildAggregatedDistribution(posts: MetaPost[]): AggregatedDistribution {
  const counts: Record<'SENTIMIENTO' | 'INTERES' | 'PRIORIDAD', Record<string, number>> = {
    SENTIMIENTO: Object.fromEntries(SENTIMENT_ORDER.map((k) => [k, 0])),
    INTERES: Object.fromEntries(INTEREST_ORDER.map((k) => [k, 0])),
    PRIORIDAD: Object.fromEntries(PRIORITY_ORDER.map((k) => [k, 0])),
  };

  let usedRelational = false;
  let usedComputed = false;

  posts.forEach((post) => {
    const rows = post.distribution_rows;
    if (rows && rows.length > 0) {
      usedRelational = true;
      rows.forEach((row) => {
        const dim = normalizeDimensionName(row.dimension);
        const cat = normalizeCategoryLabel(dim, row.category);
        counts[dim][cat] = (counts[dim][cat] || 0) + Number(row.comment_count || 0);
      });
      return;
    }

    const detailed = post.raw_data?.detailed_distribution;
    if (detailed) {
      usedComputed = true;
      if (detailed.sentimiento) {
        Object.entries(detailed.sentimiento).forEach(([cat, val]) => {
          const norm = normalizeCategoryLabel('SENTIMIENTO', cat);
          counts.SENTIMIENTO[norm] = (counts.SENTIMIENTO[norm] || 0) + Number(val || 0);
        });
      }
      if (detailed.interes) {
        Object.entries(detailed.interes).forEach(([cat, val]) => {
          const norm = normalizeCategoryLabel('INTERES', cat);
          counts.INTERES[norm] = (counts.INTERES[norm] || 0) + Number(val || 0);
        });
      }
      if (detailed.prioridad) {
        Object.entries(detailed.prioridad).forEach(([cat, val]) => {
          const norm = normalizeCategoryLabel('PRIORIDAD', cat);
          counts.PRIORIDAD[norm] = (counts.PRIORIDAD[norm] || 0) + Number(val || 0);
        });
      }
    }
  });

  const makeBuckets = (dim: 'SENTIMIENTO' | 'INTERES' | 'PRIORIDAD', order: readonly string[]) => {
    const total = order.reduce((acc, k) => acc + (counts[dim][k] || 0), 0);
    return {
      total,
      buckets: order.map((cat) => {
        const count = counts[dim][cat] || 0;
        const percentage = total > 0 ? (count / total) * 100 : 0;
        return { category: cat, count, percentage };
      }),
    };
  };

  const sent = makeBuckets('SENTIMIENTO', SENTIMENT_ORDER);
  const inte = makeBuckets('INTERES', INTEREST_ORDER);
  const prio = makeBuckets('PRIORIDAD', PRIORITY_ORDER);

  return {
    SENTIMIENTO: sent.buckets,
    INTERES: inte.buckets,
    PRIORIDAD: prio.buckets,
    totals: {
      SENTIMIENTO: sent.total,
      INTERES: inte.total,
      PRIORIDAD: prio.total,
    },
    source: usedRelational ? 'relational' : usedComputed ? 'computed' : 'none',
  };
}

/**
 * Convierte filas de meta_post_comment_distribution en detailed_distribution compatible con PostCard
 */
export function distributionRowsToDetailed(
  rows: MetaPostCommentDistribution[]
): {
  sentimiento: Record<string, number>;
  interes: Record<string, number>;
  prioridad: Record<string, number>;
} {
  const sentimiento: Record<string, number> = Object.fromEntries(SENTIMENT_ORDER.map((k) => [k, 0]));
  const interes: Record<string, number> = Object.fromEntries(INTEREST_ORDER.map((k) => [k, 0]));
  const prioridad: Record<string, number> = Object.fromEntries(PRIORITY_ORDER.map((k) => [k, 0]));

  rows.forEach((row) => {
    const dim = normalizeDimensionName(row.dimension);
    const cat = normalizeCategoryLabel(dim, row.category);
    const cnt = Number(row.comment_count || 0);
    if (dim === 'SENTIMIENTO') sentimiento[cat] = (sentimiento[cat] || 0) + cnt;
    else if (dim === 'INTERES') interes[cat] = (interes[cat] || 0) + cnt;
    else prioridad[cat] = (prioridad[cat] || 0) + cnt;
  });

  return { sentimiento, interes, prioridad };
}
