import { getPresetById } from '../config/catalog';
import { useEffect, useEffectEvent, useId, useMemo, useRef, useState } from 'react';
import type { HomeLang } from '../lib/homeCopy';
import { useReportWorkerStatus } from './workerStatusBus';
import {
  buildDecisionInsight,
  createOptimizationJob,
  createPriceCurveJob,
  createSamples,
  DEFAULT_SAMPLE_COUNT,
  DEFAULT_SCENARIO,
  evaluateScenario,
  isDecisionFeasible,
  maxAllowedQuota,
  prepareScenario,
  PRESET_DECISION,
  PRNG_ALGORITHM,
  validateScenario,
  VERTEX_ENGINE_VERSION,
  type BinomialTableCache,
  type OptimizationResult,
  type RiskMode,
  type ScenarioContext,
  type ScenarioDecision,
  type ScenarioEvaluation,
} from './vertex';

interface SessionBundle {
  readonly seed: number;
  readonly context: ScenarioContext;
  readonly initialEval: ScenarioEvaluation;
}

function createInitialSession(): SessionBundle {
  // Seed unik per pembukaan jendela; dipertahankan selama jendela terpasang dan saat Reset preset
  const randomSeed =
    typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function'
      ? crypto.getRandomValues(new Uint32Array(1))[0] || 20261213
      : ((Date.now() >>> 0) ^ 0x5f3759df) >>> 0;
  const tableCache: BinomialTableCache = new Map();
  const samples = createSamples(randomSeed, DEFAULT_SAMPLE_COUNT);
  const context = prepareScenario(DEFAULT_SCENARIO, samples, tableCache);
  const initialEval = evaluateScenario(context, PRESET_DECISION);
  return { seed: samples.seed, context, initialEval };
}

function fmtMoney(n: number, digits = 2): string {
  const abs = Math.abs(n).toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return n < 0 ? `−$${abs}` : `$${abs}`;
}

function fmtSignedDelta(n: number, digits = 2): string {
  if (Math.abs(n) < 0.005) return '$0.00';
  const abs = Math.abs(n).toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return n > 0 ? `+$${abs}` : `−$${abs}`;
}

function fmtPercent(prob: number, digits = 2): string {
  return `${(prob * 100).toFixed(digits)}%`;
}

function quotaRelationText(quota: number, capacity: number, lang: HomeLang): string {
  if (lang === 'id') {
    if (quota === 0) return `Tanpa penjualan · kapasitas ${capacity}`;
    const diff = quota - capacity;
    if (diff === 0) return `Pas kapasitas (${capacity} kursi)`;
    if (diff > 0) return `+${diff} tiket di atas kapasitas (${capacity})`;
    return `${Math.abs(diff)} tiket di bawah kapasitas (${capacity})`;
  }
  if (quota === 0) return `No ticket sales · capacity ${capacity}`;
  const diff = quota - capacity;
  if (diff === 0) return `At capacity (${capacity} seats)`;
  if (diff > 0) return `+${diff} above capacity (${capacity})`;
  return `${Math.abs(diff)} below capacity (${capacity})`;
}

const COPY = {
  en: {
    intro: (limit: string) => `Max bump risk ≤ ${limit}.`,
    prevResult: 'Previous result',
    staleBanner: (price: number, quota: number) => `Showing valid policy $${price}, quota ${quota} until input is fixed.`,
    kpiAria: 'Key metrics',
    profitLabel: 'Expected profit',
    profitNoSales: 'Fixed cost only',
    profitSub: 'After seat & bump costs',
    riskLabel: 'Bump risk',
    safe: 'Safe',
    tooRisky: 'Too risky',
    riskSub: (limit: string, stress: boolean) => `Limit ≤ ${limit} · ${stress ? '93% high' : '88% normal'}`,
    seatsLabel: 'Seats filled',
    seatsUnit: (cap: number) => `/ ${cap} seats`,
    seatsSub: (sold: string, bumped: string) => `Sold ${sold} · Bumped ${bumped}`,
    chartTitle: 'Profit by ticket price',
    chartMeta: (quota: number, cap: number) => `Quota ${quota} · Capacity ${cap} seats`,
    calculating: 'Calculating…',
    scoreJ: 'Score J',
    profitLegend: 'Profit',
    riskLegend: (limit: string) => `Risk > ${limit}`,
    priceWord: 'Price',
    profitWord: 'Profit',
    riskWord: 'Bump risk',
    optSameQuota: (price: number, profit: string) => `Best at this quota: $${price} (${profit}).`,
    optOverall: (price: number, quota: number) => `Best overall: $${price} at quota ${quota}.`,
    searchingOpt: 'Finding best price and quota…',
    controlsAria: 'Price and quota controls',
    priceLabel: 'Ticket price ($)',
    priceSliderAria: 'Ticket price slider',
    priceHint: (min: number, max: number, step: number) => `$${min}–$${max} (step $${step})`,
    quotaLabel: 'Sales quota',
    quotaSliderAria: 'Sales quota slider',
    stressTitle: 'Guard high show-up (93%)',
    stressSub: (limit: string) => `Keep risk ≤ ${limit}`,
    negNotice: (profit: string) => `Best estimated profit is negative (${profit}).`,
    atOptimal: 'At Optimal',
    findOptimal: 'Find Optimal',
    undo: 'Undo',
    modelAria: 'Model and math details',
    modelTitle: 'Model & Math',
    modelSummary: 'Comparison table & assumptions',
    compareTitle: 'Policy comparison',
    activeRule: (stress: boolean, limit: string) =>
      stress ? `Rule: 88% & 93% ≤ ${limit}` : `Rule: 88% ≤ ${limit}`,
    insightTag: 'Insight',
    insightEvaluating: 'Evaluating price and quota options…',
    currentPolicy: 'Current',
    bestFound: 'Optimal',
    noOverbooking: 'No overbooking',
    noSalesTag: 'No sales',
    colPolicy: 'Policy',
    colPrice: 'Price',
    colQuota: 'Quota',
    colProfit: 'Profit',
    colScore: 'Score J',
    colBaseRisk: 'Base risk (88%)',
    colStressRisk: 'Stress risk (93%)',
    colStatus: 'Status',
    vsNoOb: 'vs no-OB',
    assumptionsTitle: 'Assumptions',
    demandLabel: 'Demand',
    costsLabel: 'Costs & penalties (USD)',
    attendanceLabel: 'Attendance & quota',
    riskPrefLabel: 'Risk limit',
    calcDetailsTitle: 'Calculation details',
    dispersionLabel: 'Dispersion',
    salesConvLabel: 'Sales model',
    riskVerifLabel: 'Verification',
    simSolverLabel: 'Simulation',
  },
  id: {
    intro: (limit: string) => `Batas risiko penuh ≤ ${limit}.`,
    prevResult: 'Hasil sebelumnya',
    staleBanner: (price: number, quota: number) => `Menampilkan kebijakan valid $${price}, kuota ${quota} sampai input diperbaiki.`,
    kpiAria: 'Ringkasan metrik',
    profitLabel: 'Estimasi laba',
    profitNoSales: 'Biaya tetap saja',
    profitSub: 'Setelah biaya kursi & kompensasi',
    riskLabel: 'Risiko penuh',
    safe: 'Aman',
    tooRisky: 'Terlalu berisiko',
    riskSub: (limit: string, stress: boolean) => `Batas ≤ ${limit} · ${stress ? '93% ramai' : '88% normal'}`,
    seatsLabel: 'Kursi terisi',
    seatsUnit: (cap: number) => `/ ${cap} kursi`,
    seatsSub: (sold: string, bumped: string) => `Terjual ${sold} · Kelebihan ${bumped}`,
    chartTitle: 'Laba berdasarkan harga tiket',
    chartMeta: (quota: number, cap: number) => `Kuota ${quota} · Kapasitas ${cap} kursi`,
    calculating: 'Menghitung…',
    scoreJ: 'Skor J',
    profitLegend: 'Laba',
    riskLegend: (limit: string) => `Risiko > ${limit}`,
    priceWord: 'Harga',
    profitWord: 'Laba',
    riskWord: 'Risiko penuh',
    optSameQuota: (price: number, profit: string) => `Terbaik di kuota ini: $${price} (${profit}).`,
    optOverall: (price: number, quota: number) => `Terbaik keseluruhan: $${price} di kuota ${quota}.`,
    searchingOpt: 'Mencari harga dan kuota terbaik…',
    controlsAria: 'Pengaturan harga dan kuota',
    priceLabel: 'Harga tiket ($)',
    priceSliderAria: 'Penggeser harga tiket',
    priceHint: (min: number, max: number, step: number) => `$${min}–$${max} (kelipatan $${step})`,
    quotaLabel: 'Kuota jual',
    quotaSliderAria: 'Penggeser kuota jual',
    stressTitle: 'Jaga saat hadir tinggi (93%)',
    stressSub: (limit: string) => `Jaga risiko ≤ ${limit}`,
    negNotice: (profit: string) => `Estimasi laba terbaik masih negatif (${profit}).`,
    atOptimal: 'Sudah Optimal',
    findOptimal: 'Cari Optimal',
    undo: 'Urungkan',
    modelAria: 'Detail model dan hitungan',
    modelTitle: 'Model & Hitungan',
    modelSummary: 'Tabel perbandingan & asumsi',
    compareTitle: 'Perbandingan kebijakan',
    activeRule: (stress: boolean, limit: string) =>
      stress ? `Aturan: 88% & 93% ≤ ${limit}` : `Aturan: 88% ≤ ${limit}`,
    insightTag: 'Ringkasan',
    insightEvaluating: 'Menghitung kombinasi harga dan kuota…',
    currentPolicy: 'Saat ini',
    bestFound: 'Optimal',
    noOverbooking: 'Tanpa overbooking',
    noSalesTag: 'Tanpa jual',
    colPolicy: 'Kebijakan',
    colPrice: 'Harga',
    colQuota: 'Kuota',
    colProfit: 'Laba',
    colScore: 'Skor J',
    colBaseRisk: 'Risiko normal (88%)',
    colStressRisk: 'Risiko ramai (93%)',
    colStatus: 'Status',
    vsNoOb: 'vs tanpa OB',
    assumptionsTitle: 'Asumsi',
    demandLabel: 'Permintaan',
    costsLabel: 'Biaya & penalti (USD)',
    attendanceLabel: 'Kehadiran & kuota',
    riskPrefLabel: 'Batas risiko',
    calcDetailsTitle: 'Detail perhitungan',
    dispersionLabel: 'Sebaran',
    salesConvLabel: 'Model penjualan',
    riskVerifLabel: 'Verifikasi',
    simSolverLabel: 'Simulasi',
  },
} as const;

interface RiskInterval {
  readonly x0: number;
  readonly x1: number;
}

function computeInfeasibleIntervals(
  curve: readonly ScenarioEvaluation[],
  mode: RiskMode,
  minPrice: number,
  maxPrice: number,
): RiskInterval[] {
  if (curve.length === 0) return [];
  if (curve.length === 1) {
    return isDecisionFeasible(curve[0], mode, 'verified') ? [] : [{ x0: minPrice, x1: maxPrice }];
  }

  const out: RiskInterval[] = [];
  let openStart: number | null = null;

  for (let i = 0; i < curve.length; i += 1) {
    const infeasible = !isDecisionFeasible(curve[i], mode, 'verified');
    const leftBound = i === 0 ? curve[0].price : 0.5 * (curve[i - 1].price + curve[i].price);
    const rightBound = i === curve.length - 1 ? curve[i].price : 0.5 * (curve[i].price + curve[i + 1].price);

    if (infeasible) {
      if (openStart === null) openStart = leftBound;
      if (i === curve.length - 1 && openStart !== null) {
        out.push({ x0: openStart, x1: rightBound });
      }
    } else if (openStart !== null) {
      out.push({ x0: openStart, x1: leftBound });
      openStart = null;
    }
  }

  return out;
}

const CHART_W = 560;
const CHART_H = 264;
const PAD = { top: 18, right: 18, bottom: 34, left: 60 } as const;
const PLOT_W = CHART_W - PAD.left - PAD.right;
const PLOT_H = CHART_H - PAD.top - PAD.bottom;

export function VertexTool({ lang = 'en', presetId }: { lang?: HomeLang; presetId?: string } = {}) {
  const copy = COPY[lang];
  useReportWorkerStatus('vertex', 'ready');
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const hatchId = `vx-hatch-${uid}`;
  const clipId = `vx-clip-${uid}`;

  const [session] = useState<SessionBundle>(createInitialSession);
  const { context } = session;
  const { input } = context;
  const maxQuota = useMemo(
    () => maxAllowedQuota(input.capacity, input.maxOverbookingRate),
    [input.capacity, input.maxOverbookingRate],
  );

  const initialPreset = getPresetById('vertex', presetId);
  const initialDecision: ScenarioDecision = {
    price: Number(initialPreset?.params.price ?? PRESET_DECISION.price),
    quota: Number(initialPreset?.params.quota ?? PRESET_DECISION.quota),
  };

  const [priceText, setPriceText] = useState<string>(() => String(initialDecision.price));
  const [quotaText, setQuotaText] = useState<string>(() => String(initialDecision.quota));
  const [validDecision, setValidDecision] = useState<ScenarioDecision>(() => ({ ...initialDecision }));
  const [activeEval, setActiveEval] = useState<ScenarioEvaluation>(() =>
    evaluateScenario(context, initialDecision),
  );
  const [curveQuota, setCurveQuota] = useState<number>(() => initialDecision.quota);

  const [enforceStress, setEnforceStress] = useState(() => initialPreset?.params.mode === 'stress');
  const riskMode: RiskMode = enforceStress ? 'stress' : 'base';

  const [curveState, setCurveState] = useState<{
    quota: number;
    points: ScenarioEvaluation[];
    ready: boolean;
  }>(() => ({ quota: initialDecision.quota, points: [evaluateScenario(context, initialDecision)], ready: false }));

  const [optState, setOptState] = useState<{
    mode: RiskMode;
    result: OptimizationResult | null;
    ready: boolean;
  }>({ mode: initialPreset?.params.mode === 'stress' ? 'stress' : 'base', result: null, ready: false });

  const [undoDecision, setUndoDecision] = useState<ScenarioDecision | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [modelOpen, setModelOpen] = useState(false);
  const [tooltipPinned, setTooltipPinned] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const priceInputRef = useRef<HTMLInputElement>(null);
  const quotaRafRef = useRef<number>(0);
  const pendingQuotaDecisionRef = useRef<ScenarioDecision | null>(null);
  const scenarioRevRef = useRef(0);
  const curveRevRef = useRef(0);

  useEffect(() => {
    priceInputRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    return () => {
      if (quotaRafRef.current) {
        cancelAnimationFrame(quotaRafRef.current);
        quotaRafRef.current = 0;
      }
    };
  }, []);

  useEffect(() => {
    const onKeyCapture = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const root = rootRef.current;
      if (!root || root.closest('[inert]')) return;
      const winEl = root.closest('.tool-window');
      if (winEl && document.activeElement && !winEl.contains(document.activeElement)) return;

      if (tooltipPinned) {
        e.preventDefault();
        setTooltipPinned(false);
        return;
      }
      if (modelOpen) {
        e.preventDefault();
        setModelOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyCapture, true);
    return () => window.removeEventListener('keydown', onKeyCapture, true);
  }, [tooltipPinned, modelOpen]);

  // validDecision.price dibaca tanpa me-reset kurva saat Q tetap pada kisi standar 141 titik
  const readCurrentPrice = useEffectEvent(() => validDecision.price);

  useEffect(() => {
    const rev = ++curveRevRef.current;
    let cancelled = false;
    let rafId = 0;
    const job = createPriceCurveJob(context, curveQuota, readCurrentPrice());

    const tick = () => {
      if (cancelled || rev !== curveRevRef.current) return;
      const step = job.step(6);
      if (cancelled || rev !== curveRevRef.current) return;
      if (step.done && step.points) {
        setCurveState({ quota: curveQuota, points: step.points, ready: true });
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [context, curveQuota]);

  // Penjadwalan solver dua tahap (~6 ms per frame) dengan scenarioRevision (aman untuk StrictMode)
  useEffect(() => {
    const rev = ++scenarioRevRef.current;
    let cancelled = false;
    let rafId = 0;
    const job = createOptimizationJob(context, riskMode);

    const tick = () => {
      if (cancelled || rev !== scenarioRevRef.current) return;
      const step = job.step(6);
      if (cancelled || rev !== scenarioRevRef.current) return;
      if (step.done && step.result) {
        setOptState({ mode: riskMode, result: step.result, ready: true });
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [context, riskMode]);

  const validation = useMemo(() => {
    const rawPrice = priceText.trim() === '' ? Number.NaN : Number(priceText);
    const rawQuota = quotaText.trim() === '' ? Number.NaN : Number(quotaText);
    const errs = validateScenario(input, { price: rawPrice, quota: rawQuota });
    const priceErr = errs.find((e) => e.field === 'price')?.message ?? null;
    const quotaErr = errs.find((e) => e.field === 'quota')?.message ?? null;
    return {
      rawPrice,
      rawQuota,
      priceError: priceErr,
      quotaError: quotaErr,
      hasError: priceErr !== null || quotaErr !== null,
    };
  }, [input, priceText, quotaText]);

  const commitValidDecision = (next: ScenarioDecision, throttleQuota: boolean) => {
    setValidDecision(next);
    if (next.quota === curveQuota && !quotaRafRef.current) {
      setActiveEval(evaluateScenario(context, next));
      return;
    }

    if (!throttleQuota) {
      if (quotaRafRef.current) {
        cancelAnimationFrame(quotaRafRef.current);
        quotaRafRef.current = 0;
      }
      pendingQuotaDecisionRef.current = null;
      setActiveEval(evaluateScenario(context, next));
      setCurveQuota(next.quota);
      return;
    }

    pendingQuotaDecisionRef.current = next;
    if (!quotaRafRef.current) {
      quotaRafRef.current = requestAnimationFrame(() => {
        quotaRafRef.current = 0;
        const latest = pendingQuotaDecisionRef.current;
        pendingQuotaDecisionRef.current = null;
        if (!latest) return;
        setActiveEval(evaluateScenario(context, latest));
        setCurveQuota(latest.quota);
      });
    }
  };

  const handlePriceInputChange = (nextText: string, fromSlider = false) => {
    setPriceText(nextText);
    const parsedPrice = nextText.trim() === '' ? Number.NaN : Number(nextText);
    const parsedQuota = quotaText.trim() === '' ? Number.NaN : Number(quotaText);
    const errs = validateScenario(input, { price: parsedPrice, quota: parsedQuota });
    const priceInvalid = errs.some((e) => e.field === 'price');
    const quotaInvalid = errs.some((e) => e.field === 'quota');
    if (!priceInvalid) {
      const targetQuota = quotaInvalid ? validDecision.quota : parsedQuota;
      commitValidDecision({ price: parsedPrice, quota: targetQuota }, false);
    } else if (fromSlider) {
      setPriceText(String(validDecision.price));
    }
  };

  const handleQuotaInputChange = (nextText: string, fromSlider = false) => {
    setQuotaText(nextText);
    const parsedQuota = nextText.trim() === '' ? Number.NaN : Number(nextText);
    const parsedPrice = priceText.trim() === '' ? Number.NaN : Number(priceText);
    const errs = validateScenario(input, { price: parsedPrice, quota: parsedQuota });
    const quotaInvalid = errs.some((e) => e.field === 'quota');
    const priceInvalid = errs.some((e) => e.field === 'price');
    if (!quotaInvalid) {
      const targetPrice = priceInvalid ? validDecision.price : parsedPrice;
      commitValidDecision({ price: targetPrice, quota: parsedQuota }, fromSlider);
    } else if (fromSlider) {
      setQuotaText(String(validDecision.quota));
    }
  };

  const optAligned = optState.ready && optState.mode === riskMode && optState.result !== null;
  const optResult = optAligned ? optState.result : null;
  const curveAligned = curveState.ready && curveState.quota === curveQuota;
  const isBusy = !optAligned || !curveAligned;

  const matchesOptimal =
    !!optResult &&
    Math.abs(validDecision.price - optResult.best.price) <= 1e-9 &&
    validDecision.quota === optResult.best.quota &&
    !validation.hasError;

  const canSnap = !validation.hasError && optAligned && !matchesOptimal;

  const handleSnapToOptimal = () => {
    if (!optResult || validation.hasError || !optAligned) return;
    const best = optResult.best;
    if (Math.abs(validDecision.price - best.price) > 1e-9 || validDecision.quota !== best.quota) {
      setUndoDecision({ ...validDecision });
    }
    const next = { price: best.price, quota: best.quota };
    setPriceText(String(next.price));
    setQuotaText(String(next.quota));
    commitValidDecision(next, false);
    const bindingRisk =
      riskMode === 'stress' && best.stressExactRisk !== null ? best.stressExactRisk : best.baseExactRisk;
    setAnnouncement(
      `Snapped to optimal policy: price ${next.price}, quota ${next.quota}, expected profit ${fmtMoney(best.expectedProfit)}, verified risk ${fmtPercent(bindingRisk)}.`,
    );
  };

  const handleUndo = () => {
    if (!undoDecision) return;
    if (validateScenario(input, undoDecision).length > 0) {
      setUndoDecision(null);
      return;
    }
    const prev = undoDecision;
    setUndoDecision(null);
    setPriceText(String(prev.price));
    setQuotaText(String(prev.quota));
    commitValidDecision(prev, false);
    setAnnouncement(`Restored previous manual policy: price ${prev.price}, quota ${prev.quota}.`);
  };

  const currentFeasible = isDecisionFeasible(activeEval, riskMode, 'verified');
  const empiricalFeasible = isDecisionFeasible(activeEval, riskMode, 'empirical');
  const exactFeasible = isDecisionFeasible(activeEval, riskMode, 'exact');
  const riskDisagrees = empiricalFeasible !== exactFeasible;

  const bindingEstRisk =
    riskMode === 'stress' && activeEval.stressRisk !== null ? activeEval.stressRisk : activeEval.baseRisk;
  const bindingExactRisk =
    riskMode === 'stress' && activeEval.stressExactRisk !== null
      ? activeEval.stressExactRisk
      : activeEval.baseExactRisk;
  const bindingIncidents =
    riskMode === 'stress' && activeEval.stressIncidents !== null
      ? activeEval.stressIncidents
      : activeEval.baseIncidents;

  const riskLimitPct = fmtPercent(input.maxOverflowProbability, 1);
  const occupancyPct = ((activeEval.expectedOccupied / input.capacity) * 100).toFixed(1);

  const curvePoints = curveState.points;

  const chartGeom = useMemo(() => {
    const xMin = input.minPrice;
    const xMax = input.maxPrice;
    const xSpan = Math.max(1e-6, xMax - xMin);
    const toX = (p: number) =>
      xMax === xMin ? PAD.left + PLOT_W / 2 : PAD.left + ((p - xMin) / xSpan) * PLOT_W;

    let rawMinY = Math.min(activeEval.scoreJ, activeEval.expectedProfit);
    let rawMaxY = Math.max(activeEval.scoreJ, activeEval.expectedProfit);
    for (const pt of curvePoints) {
      if (pt.scoreJ < rawMinY) rawMinY = pt.scoreJ;
      if (pt.expectedProfit < rawMinY) rawMinY = pt.expectedProfit;
      if (pt.scoreJ > rawMaxY) rawMaxY = pt.scoreJ;
      if (pt.expectedProfit > rawMaxY) rawMaxY = pt.expectedProfit;
    }

    const flat = Math.abs(rawMaxY - rawMinY) < 1;
    const padY = flat ? Math.max(200, Math.abs(rawMaxY) * 0.15) : (rawMaxY - rawMinY) * 0.11;
    const yMin = rawMinY - padY;
    const yMax = rawMaxY + padY;
    const ySpan = Math.max(1, yMax - yMin);
    const toY = (v: number) => PAD.top + ((yMax - v) / ySpan) * PLOT_H;

    const scorePath =
      curvePoints.length > 1
        ? curvePoints
            .map((pt, i) => `${i === 0 ? 'M' : 'L'}${toX(pt.price).toFixed(1)} ${toY(pt.scoreJ).toFixed(1)}`)
            .join(' ')
        : '';
    const profitPath =
      curvePoints.length > 1
        ? curvePoints
            .map((pt, i) => `${i === 0 ? 'M' : 'L'}${toX(pt.price).toFixed(1)} ${toY(pt.expectedProfit).toFixed(1)}`)
            .join(' ')
        : '';

    const riskBands = computeInfeasibleIntervals(curvePoints, riskMode, xMin, xMax).map((iv) => {
      const left = Math.max(PAD.left, toX(iv.x0));
      const right = Math.min(PAD.left + PLOT_W, toX(iv.x1));
      return { x: left, w: Math.max(2, right - left) };
    });

    const yTicks = [0, 0.5, 1].map((t) => {
      const val = yMax - t * ySpan;
      return { val, y: PAD.top + t * PLOT_H };
    });

    const xTicks =
      xMax === xMin
        ? [{ val: xMin, x: toX(xMin) }]
        : [0, 0.25, 0.5, 0.75, 1].map((t) => {
            const val = Math.round((xMin + t * xSpan) / input.priceStep) * input.priceStep;
            return { val, x: toX(val) };
          });

    const crossesZero = yMin < 0 && yMax > 0;
    const zeroY = crossesZero ? toY(0) : null;

    let curvePeak = curvePoints[0] ?? activeEval;
    for (const pt of curvePoints) {
      if (pt.scoreJ > curvePeak.scoreJ) curvePeak = pt;
    }

    return {
      toX,
      toY,
      scorePath,
      profitPath,
      riskBands,
      yTicks,
      xTicks,
      zeroY,
      curvePeak,
    };
  }, [activeEval, curvePoints, input, riskMode]);

  const pickPriceFromPointer = (clientX: number, svgEl: SVGSVGElement) => {
    const rect = svgEl.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((clientX - rect.left) / rect.width) * CHART_W;
    const ratio = Math.max(0, Math.min(1, (svgX - PAD.left) / PLOT_W));
    const raw = input.minPrice + ratio * (input.maxPrice - input.minPrice);
    const steps = Math.round((raw - input.minPrice) / input.priceStep);
    const snapped = Math.max(input.minPrice, Math.min(input.maxPrice, input.minPrice + steps * input.priceStep));
    setPriceText(String(snapped));
    setQuotaText(String(validDecision.quota));
    commitValidDecision({ price: snapped, quota: validDecision.quota }, false);
  };

  const bestOnSameQuota = !!optResult && optResult.best.quota === validDecision.quota;

  const decisionInsightText = useMemo(() => {
    if (!optResult) return copy.insightEvaluating;
    if (!matchesOptimal) {
      return buildDecisionInsight(
        activeEval,
        optResult.best,
        copy.currentPolicy,
        copy.bestFound,
        riskMode,
        context.samples.count,
      );
    }
    return buildDecisionInsight(
      optResult.withoutOverbooking,
      optResult.best,
      copy.noOverbooking,
      copy.bestFound,
      riskMode,
      context.samples.count,
    );
  }, [activeEval, context.samples.count, copy, matchesOptimal, optResult, riskMode]);

  const chartSummaryText = useMemo(() => {
    const bandCount = chartGeom.riskBands.length;
    const bandNote =
      bandCount === 0
        ? `All prices at quota ${validDecision.quota} stay within the ${riskLimitPct} overflow limit.`
        : `${bandCount} price ${bandCount === 1 ? 'interval exceeds' : 'intervals exceed'} the ${riskLimitPct} overflow limit.`;
    return `Profit by price chart at sales quota ${validDecision.quota}. Peak unconstrained Score J on this curve is ${fmtMoney(chartGeom.curvePeak.scoreJ)} at price ${chartGeom.curvePeak.price}. Active price ${validDecision.price} yields expected profit ${fmtMoney(activeEval.expectedProfit)} and Score J ${fmtMoney(activeEval.scoreJ)}. ${bandNote}`;
  }, [activeEval.expectedProfit, activeEval.scoreJ, chartGeom.curvePeak, chartGeom.riskBands.length, riskLimitPct, validDecision.price, validDecision.quota]);

  const policyRows: {
    id: 'current' | 'best' | 'no-ob';
    label: string;
    note?: string;
    evalData: ScenarioEvaluation | null;
  }[] = [
    {
      id: 'current',
      label: copy.currentPolicy,
      note: validation.hasError ? copy.prevResult : undefined,
      evalData: activeEval,
    },
    {
      id: 'best',
      label: copy.bestFound,
      evalData: optResult ? optResult.best : null,
    },
    {
      id: 'no-ob',
      label: copy.noOverbooking,
      evalData: optResult ? optResult.withoutOverbooking : null,
    },
  ];

  const baselineProfit = optResult?.withoutOverbooking.expectedProfit ?? null;
  const priceFillPct =
    input.maxPrice > input.minPrice
      ? `${(((validDecision.price - input.minPrice) / (input.maxPrice - input.minPrice)) * 100).toFixed(1)}%`
      : '100%';
  const quotaFillPct = maxQuota > 0 ? `${((validDecision.quota / maxQuota) * 100).toFixed(1)}%` : '0%';

  const activeMarkerX = chartGeom.toX(validDecision.price);
  const activeScoreY = chartGeom.toY(activeEval.scoreJ);
  const activeProfitY = chartGeom.toY(activeEval.expectedProfit);

  return (
    <div ref={rootRef} className="vertex-scroll">
      <div className="vertex" lang={lang}>
        <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {announcement}
        </div>

        <p className="vertex-intro">{copy.intro(riskLimitPct)}</p>

        {validation.hasError && (
          <div className="vertex-stale-banner" role="status">
            <span className="vertex-badge is-warn">{copy.prevResult}</span>
            <span>{copy.staleBanner(validDecision.price, validDecision.quota)}</span>
          </div>
        )}

        <section className="vertex-kpis" aria-label={copy.kpiAria}>
          <article className="vertex-kpi">
            <div className="vertex-kpi-head">
              <span className="vertex-kpi-label">{copy.profitLabel}</span>
              {validation.hasError && <span className="vertex-mini-tag">{copy.prevResult}</span>}
            </div>
            <strong className="vertex-kpi-value">{fmtMoney(activeEval.expectedProfit)}</strong>
            <span className="vertex-kpi-sub">
              {activeEval.quota === 0 ? copy.profitNoSales : copy.profitSub}
            </span>
          </article>

          <article className="vertex-kpi">
            <div className="vertex-kpi-head">
              <span className="vertex-kpi-label">{copy.riskLabel}</span>
              <span className={currentFeasible ? 'vertex-badge is-ok' : 'vertex-badge is-over'}>
                <span aria-hidden>{currentFeasible ? '✓' : '!'}</span>
                {currentFeasible ? copy.safe : copy.tooRisky}
              </span>
            </div>
            <strong className="vertex-kpi-value">{fmtPercent(bindingExactRisk)}</strong>
            <span className="vertex-kpi-sub">{copy.riskSub(riskLimitPct, enforceStress)}</span>
            {riskDisagrees && (
              <span className="vertex-disagree" role="note">
                ! Sim ({fmtPercent(bindingEstRisk, 3)}) vs exact ({fmtPercent(bindingExactRisk, 3)})
              </span>
            )}
          </article>

          <article className="vertex-kpi">
            <div className="vertex-kpi-head">
              <span className="vertex-kpi-label">{copy.seatsLabel}</span>
              <span className="vertex-mini-tag">{occupancyPct}%</span>
            </div>
            <strong className="vertex-kpi-value">
              {activeEval.expectedOccupied.toFixed(1)} <span className="vertex-kpi-unit">{copy.seatsUnit(input.capacity)}</span>
            </strong>
            <span className="vertex-kpi-sub">
              {copy.seatsSub(activeEval.expectedSales.toFixed(1), activeEval.expectedOverflow.toFixed(2))}
            </span>
          </article>
        </section>

        <div className="vertex-workspace">
          <section className="vertex-chart-card" aria-labelledby={`vx-chart-title-${uid}`}>
            <div className="vertex-chart-head">
              <div>
                <h3 id={`vx-chart-title-${uid}`} className="vertex-section-title">
                  {copy.chartTitle}
                </h3>
                <p className="vertex-chart-meta">
                  {copy.chartMeta(validDecision.quota, input.capacity)}
                  {isBusy ? <span className="vertex-calculating"> · {copy.calculating}</span> : null}
                </p>
              </div>
              <div className="vertex-legend" aria-hidden>
                <span className="vertex-legend-item">
                  <i className="vertex-swatch is-solid" /> {copy.scoreJ}
                </span>
                <span className="vertex-legend-item">
                  <i className="vertex-swatch is-dashed" /> {copy.profitLegend}
                </span>
                <span className="vertex-legend-item">
                  <i className="vertex-swatch is-hatch" /> {copy.riskLegend(riskLimitPct)}
                </span>
              </div>
            </div>

            <p className="sr-only">{chartSummaryText}</p>

            <div className="vertex-chart-stage">
              <svg
                className="vertex-svg"
                viewBox={`0 0 ${CHART_W} ${CHART_H}`}
                role="group"
                tabIndex={0}
                aria-label={copy.chartTitle}
                onFocus={() => setTooltipPinned(true)}
                onBlur={() => setTooltipPinned(false)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                    e.preventDefault();
                    const dir = e.key === 'ArrowRight' ? 1 : -1;
                    const nextP = Math.max(
                      input.minPrice,
                      Math.min(input.maxPrice, validDecision.price + dir * input.priceStep),
                    );
                    handlePriceInputChange(String(nextP), true);
                  } else if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setTooltipPinned((v) => !v);
                  }
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (e.button !== 0) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  pickPriceFromPointer(e.clientX, e.currentTarget);
                }}
                onPointerMove={(e) => {
                  if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
                  pickPriceFromPointer(e.clientX, e.currentTarget);
                }}
                onPointerUp={(e) => {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                }}
              >
                <defs>
                  <pattern
                    id={hatchId}
                    width="8"
                    height="8"
                    patternUnits="userSpaceOnUse"
                    patternTransform="rotate(45)"
                  >
                    <rect width="8" height="8" className="vertex-hatch-bg" />
                    <line x1="0" y1="0" x2="0" y2="8" strokeWidth="2.2" className="vertex-hatch-line" />
                  </pattern>
                  <clipPath id={clipId}>
                    <rect x={PAD.left} y={PAD.top} width={PLOT_W} height={PLOT_H} rx="6" />
                  </clipPath>
                </defs>

                {chartGeom.yTicks.map((t, idx) => (
                  <g key={idx}>
                    <line
                      x1={PAD.left}
                      y1={t.y}
                      x2={PAD.left + PLOT_W}
                      y2={t.y}
                      className="vertex-grid-line"
                    />
                    <text x={PAD.left - 8} y={t.y + 4} textAnchor="end" className="vertex-axis-text">
                      {fmtMoney(t.val, 0)}
                    </text>
                  </g>
                ))}

                {chartGeom.zeroY !== null && (
                  <g>
                    <line
                      x1={PAD.left}
                      y1={chartGeom.zeroY}
                      x2={PAD.left + PLOT_W}
                      y2={chartGeom.zeroY}
                      className="vertex-zero-line"
                    />
                    <text x={PAD.left + 6} y={chartGeom.zeroY - 4} className="vertex-zero-label">
                      0
                    </text>
                  </g>
                )}

                <g clipPath={`url(#${clipId})`}>
                  {chartGeom.riskBands.map((band, idx) => (
                    <g key={idx}>
                      <rect
                        x={band.x}
                        y={PAD.top + PLOT_H - 22}
                        width={band.w}
                        height={22}
                        fill={`url(#${hatchId})`}
                        className="vertex-risk-band"
                      />
                      <line
                        x1={band.x}
                        y1={PAD.top + PLOT_H - 22}
                        x2={band.x + band.w}
                        y2={PAD.top + PLOT_H - 22}
                        className="vertex-risk-cap"
                      />
                    </g>
                  ))}

                  {curvePoints.length > 1 ? (
                    <>
                      <path d={chartGeom.profitPath} fill="none" className="vertex-line-profit" />
                      <path d={chartGeom.scorePath} fill="none" className="vertex-line-score" />
                    </>
                  ) : (
                    <circle cx={activeMarkerX} cy={activeScoreY} r="5.5" className="vertex-dot-score" />
                  )}

                  {bestOnSameQuota && optResult && (
                    <g className="vertex-best-marker">
                      <circle
                        cx={chartGeom.toX(optResult.best.price)}
                        cy={chartGeom.toY(optResult.best.scoreJ)}
                        r="6.5"
                        className="vertex-dot-best-ring"
                      />
                      <circle
                        cx={chartGeom.toX(optResult.best.price)}
                        cy={chartGeom.toY(optResult.best.scoreJ)}
                        r="3.2"
                        className="vertex-dot-best"
                      />
                    </g>
                  )}

                  <line
                    x1={activeMarkerX}
                    y1={PAD.top}
                    x2={activeMarkerX}
                    y2={PAD.top + PLOT_H}
                    className="vertex-active-line"
                  />
                  <circle cx={activeMarkerX} cy={activeProfitY} r="4" className="vertex-dot-profit" />
                  <circle cx={activeMarkerX} cy={activeScoreY} r="5" className="vertex-dot-score" />
                </g>

                {chartGeom.xTicks.map((t, idx) => (
                  <text key={idx} x={t.x} y={CHART_H - 10} textAnchor="middle" className="vertex-axis-text">
                    ${t.val}
                  </text>
                ))}
              </svg>

              <div className={tooltipPinned ? 'vertex-readout is-pinned' : 'vertex-readout'}>
                <span>
                  {copy.priceWord} <b>${validDecision.price}</b>
                </span>
                <span>
                  {copy.profitWord} <b>{fmtMoney(activeEval.expectedProfit)}</b>
                </span>
                <span>
                  {copy.riskWord} <b>{fmtPercent(bindingExactRisk)}</b>
                </span>
              </div>
            </div>

            <p className="vertex-chart-foot">
              {optResult
                ? bestOnSameQuota
                  ? copy.optSameQuota(optResult.best.price, fmtMoney(optResult.best.expectedProfit))
                  : copy.optOverall(optResult.best.price, optResult.best.quota)
                : copy.searchingOpt}
            </p>
          </section>

          <aside className="vertex-controls" aria-label={copy.controlsAria}>
            <div className="vertex-fields-grid">
              <div className="vertex-field">
                <div className="vertex-field-head">
                  <label className="vertex-label" htmlFor={`vx-price-${uid}`}>
                    {copy.priceLabel}
                  </label>
                  <input
                    ref={priceInputRef}
                    id={`vx-price-${uid}`}
                    className="vertex-num vertex-price"
                    type="number"
                    inputMode="numeric"
                    min={input.minPrice}
                    max={input.maxPrice}
                    step={input.priceStep}
                    value={priceText}
                    aria-invalid={validation.priceError !== null || undefined}
                    aria-describedby={validation.priceError ? `vx-price-err-${uid}` : `vx-price-hint-${uid}`}
                    onChange={(e) => handlePriceInputChange(e.target.value, false)}
                  />
                </div>
                <input
                  className="vertex-range"
                  type="range"
                  aria-label={copy.priceSliderAria}
                  min={input.minPrice}
                  max={input.maxPrice}
                  step={input.priceStep}
                  value={validDecision.price}
                  style={{ '--fill': priceFillPct } as React.CSSProperties}
                  onPointerDown={(e) => e.stopPropagation()}
                  onChange={(e) => handlePriceInputChange(e.target.value, true)}
                />
                {validation.priceError ? (
                  <p id={`vx-price-err-${uid}`} className="vertex-field-err" role="alert">
                    {validation.priceError}
                  </p>
                ) : (
                  <p id={`vx-price-hint-${uid}`} className="vertex-field-hint">
                    {copy.priceHint(input.minPrice, input.maxPrice, input.priceStep)}
                  </p>
                )}
              </div>

              <div className="vertex-field">
                <div className="vertex-field-head">
                  <label className="vertex-label" htmlFor={`vx-quota-${uid}`}>
                    {copy.quotaLabel}
                  </label>
                  <input
                    id={`vx-quota-${uid}`}
                    className="vertex-num vertex-quota"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={maxQuota}
                    step={1}
                    value={quotaText}
                    aria-invalid={validation.quotaError !== null || undefined}
                    aria-describedby={validation.quotaError ? `vx-quota-err-${uid}` : `vx-quota-hint-${uid}`}
                    onChange={(e) => handleQuotaInputChange(e.target.value, false)}
                  />
                </div>
                <input
                  className="vertex-range"
                  type="range"
                  aria-label={copy.quotaSliderAria}
                  min={0}
                  max={maxQuota}
                  step={1}
                  value={validDecision.quota}
                  style={{ '--fill': quotaFillPct } as React.CSSProperties}
                  onPointerDown={(e) => e.stopPropagation()}
                  onChange={(e) => handleQuotaInputChange(e.target.value, true)}
                />
                {validation.quotaError ? (
                  <p id={`vx-quota-err-${uid}`} className="vertex-field-err" role="alert">
                    {validation.quotaError}
                  </p>
                ) : (
                  <p id={`vx-quota-hint-${uid}`} className="vertex-field-hint">
                    {quotaRelationText(validDecision.quota, input.capacity, lang)}
                  </p>
                )}
              </div>
            </div>

            <label className="vertex-switch">
              <input
                type="checkbox"
                checked={enforceStress}
                onChange={(e) => setEnforceStress(e.target.checked)}
              />
              <span className="vertex-switch-track" aria-hidden />
              <span className="vertex-switch-copy">
                <span className="vertex-switch-title">{copy.stressTitle}</span>
                <span className="vertex-switch-sub">{copy.stressSub(riskLimitPct)}</span>
              </span>
            </label>

            {optResult?.status === 'negative-profit' && (
              <p className="vertex-neg-notice" role="status">
                {copy.negNotice(fmtMoney(optResult.best.expectedProfit))}
              </p>
            )}

            <div className="vertex-actions">
              <button
                type="button"
                className="vertex-btn is-primary"
                disabled={!canSnap}
                onClick={handleSnapToOptimal}
              >
                {!optAligned ? copy.calculating : matchesOptimal ? copy.atOptimal : copy.findOptimal}
              </button>
              {undoDecision !== null && (
                <button
                  type="button"
                  className="vertex-btn"
                  onClick={handleUndo}
                >
                  {copy.undo}
                </button>
              )}
            </div>
          </aside>
        </div>

        <section className="vertex-accordions" aria-label={copy.modelAria}>
          <div className="vertex-acc">
            <button
              type="button"
              className="vertex-acc-btn"
              aria-expanded={modelOpen}
              aria-controls={`vx-model-${uid}`}
              onClick={() => setModelOpen((v) => !v)}
            >
              <span>{copy.modelTitle}</span>
              <span className="vertex-acc-summary">{copy.modelSummary}</span>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden className="vertex-acc-chev">
                <path
                  d="m6 9 6 6 6-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>

            <div id={`vx-model-${uid}`} className="vertex-acc-panel vertex-model-body" hidden={!modelOpen}>
              <div className="vertex-model-group">
                <div className="vertex-compare-head">
                  <h3 id={`vx-cmp-title-${uid}`} className="vertex-model-heading">
                    {copy.compareTitle}
                  </h3>
                  <span className="vertex-compare-mode">{copy.activeRule(enforceStress, riskLimitPct)}</span>
                </div>

                <p className="vertex-insight">
                  <span className="vertex-insight-tag">{copy.insightTag}</span>
                  <span>{decisionInsightText}</span>
                </p>

                <div className="vertex-table-wrap">
                  <table className="vertex-table">
                    <thead>
                      <tr>
                        <th scope="col">{copy.colPolicy}</th>
                        <th scope="col">{copy.colPrice}</th>
                        <th scope="col">{copy.colQuota}</th>
                        <th scope="col">{copy.colProfit}</th>
                        <th scope="col">{copy.colScore}</th>
                        <th scope="col">{copy.colBaseRisk}</th>
                        <th scope="col">{copy.colStressRisk}</th>
                        <th scope="col">{copy.colStatus}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {policyRows.map((row) => {
                        const ev = row.evalData;
                        if (!ev) {
                          return (
                            <tr key={row.id} className="vertex-policy-row">
                              <th scope="row" data-label={copy.colPolicy}>
                                <span className="vertex-policy-name">{row.label}</span>
                              </th>
                              <td colSpan={7} className="vertex-policy-loading">
                                {copy.calculating}
                              </td>
                            </tr>
                          );
                        }
                        const ok = isDecisionFeasible(ev, riskMode, 'verified');
                        const profitDelta =
                          baselineProfit !== null && row.id !== 'no-ob' ? ev.expectedProfit - baselineProfit : null;
                        return (
                          <tr key={row.id} className={`vertex-policy-row is-${row.id}`}>
                            <th scope="row" data-label={copy.colPolicy}>
                              <span className="vertex-policy-name">{row.label}</span>
                              {row.note && <span className="vertex-mini-tag">{row.note}</span>}
                              {ev.quota === 0 && <span className="vertex-mini-tag">{copy.noSalesTag}</span>}
                            </th>
                            <td data-label={copy.colPrice}>${ev.price}</td>
                            <td data-label={copy.colQuota}>{ev.quota}</td>
                            <td data-label={copy.colProfit}>
                              <span>{fmtMoney(ev.expectedProfit)}</span>
                              {profitDelta !== null && (
                                <span className="vertex-delta"> ({fmtSignedDelta(profitDelta)} {copy.vsNoOb})</span>
                              )}
                            </td>
                            <td data-label={copy.colScore}>{fmtMoney(ev.scoreJ)}</td>
                            <td data-label={copy.colBaseRisk}>
                              {fmtPercent(ev.baseExactRisk)}{' '}
                              <span className="vertex-cell-muted">(sim {fmtPercent(ev.baseRisk)})</span>
                            </td>
                            <td data-label={copy.colStressRisk}>
                              {ev.stressExactRisk !== null && ev.stressRisk !== null ? (
                                <>
                                  {fmtPercent(ev.stressExactRisk)}{' '}
                                  <span className="vertex-cell-muted">(sim {fmtPercent(ev.stressRisk)})</span>
                                </>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td data-label={copy.colStatus}>
                              <span className={ok ? 'vertex-badge is-ok' : 'vertex-badge is-over'}>
                                <span aria-hidden>{ok ? '✓' : '!'}</span>
                                {ok ? copy.safe : copy.tooRisky}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="vertex-model-group">
                <h3 className="vertex-model-heading">{copy.assumptionsTitle}</h3>
                <dl className="vertex-dl">
                  <div>
                    <dt>{copy.demandLabel}</dt>
                    <dd>
                      D = max(0, {input.demandIntercept} − {input.priceSensitivity}p + {input.demandStdDev}z); ${input.minPrice}–${input.maxPrice} (step ${input.priceStep})
                    </dd>
                  </div>
                  <div>
                    <dt>{copy.costsLabel}</dt>
                    <dd>
                      c = ${input.variableCost}, F = ${input.fixedCost.toLocaleString('en-US')}, b = ${input.overflowCost}, γ = ${input.quadraticPenalty}
                    </dd>
                  </div>
                  <div>
                    <dt>{copy.attendanceLabel}</dt>
                    <dd>
                      K = {input.capacity}, max {(input.maxOverbookingRate * 100).toFixed(0)}% (Q ≤ {maxQuota}), θ = {(input.showUpRate * 100).toFixed(0)}% / {((input.stressShowUpRate ?? input.showUpRate) * 100).toFixed(0)}%
                    </dd>
                  </div>
                  <div>
                    <dt>{copy.riskPrefLabel}</dt>
                    <dd>
                      α = {riskLimitPct}, λ = {input.riskAversion}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="vertex-model-group">
                <h3 className="vertex-model-heading">{copy.calcDetailsTitle}</h3>
                <dl className="vertex-dl">
                  <div>
                    <dt>{copy.dispersionLabel}</dt>
                    <dd>
                      J = {fmtMoney(activeEval.scoreJ)} · σ = {fmtMoney(activeEval.profitStdDev)} · E[S] = {activeEval.expectedSales.toFixed(2)} · E[O] = {activeEval.expectedOverflow.toFixed(3)}
                    </dd>
                  </div>
                  <div>
                    <dt>{copy.salesConvLabel}</dt>
                    <dd>{input.salesConvention}</dd>
                  </div>
                  <div>
                    <dt>{copy.riskVerifLabel}</dt>
                    <dd>
                      CRN {bindingIncidents.toLocaleString('en-US')}/{context.samples.count.toLocaleString('en-US')} · Normal-Binomial
                    </dd>
                  </div>
                  <div>
                    <dt>{copy.simSolverLabel}</dt>
                    <dd>
                      M = {context.samples.count.toLocaleString('en-US')} · Seed {session.seed} · {PRNG_ALGORITHM} · v{VERTEX_ENGINE_VERSION}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
