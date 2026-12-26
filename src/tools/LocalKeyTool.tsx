import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getPresetById } from '../config/catalog';
import type { HomeLang } from '../lib/homeCopy';
import {
  activeClassLimits,
  clampLength,
  clampQuota,
  clampTarget,
  clampWords,
  DEFAULTS,
  emptyClassLimits,
  formatKeyError,
  formatMargin,
  LENGTH_MAX,
  LENGTH_MIN,
  QUOTA_MAX,
  QUOTA_MIN,
  SEPARATORS,
  strategyLabel,
  strengthEn,
  STRINGS,
  TARGET_MAX,
  TARGET_MIN,
  validate,
  WORD_MAX,
  WORD_MIN,
  type CharClass,
  type KeyResult,
  type Options,
  type Separator,
} from './localkey';
import { engineStatus, ensureEngine, generateKey, planKey, retryEngine, subscribeEngine } from './localkeyEngine';
import { useReportWorkerStatus } from './workerStatusBus';

const CHIPS = ['lowercase', 'uppercase', 'digits', 'symbols'] as const;

export function LocalKeyTool({ lang = 'en', presetId }: { lang?: HomeLang; presetId?: string } = {}) {
  const status = useSyncExternalStore(subscribeEngine, engineStatus);
  useReportWorkerStatus('localkey', status, retryEngine);
  const [opts, setOpts] = useState<Options>(() => {
    const preset = presetId ? getPresetById('localkey', presetId) : undefined;
    if (!preset) return DEFAULTS;
    return {
      ...DEFAULTS,
      length: clampLength(Number(preset.params.length ?? DEFAULTS.length)),
      uppercase: Boolean(preset.params.upper ?? DEFAULTS.uppercase),
      lowercase: Boolean(preset.params.lower ?? DEFAULTS.lowercase),
      digits: Boolean(preset.params.digits ?? DEFAULTS.digits),
      symbols: Boolean(preset.params.symbols ?? DEFAULTS.symbols),
    };
  });
  const [lenText, setLenText] = useState(() => String(opts.length));
  const [wordsText, setWordsText] = useState(() => String(opts.words));
  const [targetText, setTargetText] = useState(() => String(opts.targetBits));
  const [planState, setPlanState] = useState<{ opts: Options; result: KeyResult | null; failed: boolean } | null>(null);
  const [secretState, setSecretState] = useState<{ result: KeyResult | null; failed: boolean; busy: boolean }>({
    result: null,
    failed: false,
    busy: false,
  });
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const t = STRINGS[lang];
  const planSeq = useRef(0);
  const genSeq = useRef(0);

  useEffect(() => ensureEngine(), []);

  const invalid = validate(opts);
  useEffect(() => {
    if (invalid || status !== 'ready') return;
    const id = ++planSeq.current;
    planKey(opts).then((result) => {
      if (id === planSeq.current) setPlanState({ opts, result, failed: !result });
    });
  }, [opts, invalid, status]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    if (!copyError) return;
    const timer = window.setTimeout(() => setCopyError(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copyError]);

  const clearSecret = () => {
    genSeq.current += 1;
    setSecretState({ result: null, failed: false, busy: false });
    setCopied(false);
    setCopyError(false);
  };

  const set = <K extends keyof Options>(k: K, v: Options[K]) => {
    if (opts[k] === v) return;
    clearSecret();
    setOpts((o) => ({ ...o, [k]: v }));
  };

  const setLength = (n: number) => {
    const len = clampLength(n);
    setLenText(String(len));
    set('length', len);
  };
  const setWords = (n: number) => {
    const words = clampWords(n);
    setWordsText(String(words));
    set('words', words);
  };
  const setTarget = (n: number) => {
    const targetBits = clampTarget(n);
    setTargetText(String(targetBits));
    set('targetBits', targetBits);
  };
  const setQuota = (cls: CharClass, bound: 'min' | 'max', raw: string) => {
    const trimmed = raw.trim();
    clearSecret();
    setOpts((o) => {
      const prev = o.classLimits[cls];
      if (bound === 'min') {
        const min = trimmed === '' ? 0 : clampQuota(parseInt(trimmed, 10));
        if (prev.min === min) return o;
        return { ...o, classLimits: { ...o.classLimits, [cls]: { ...prev, min } } };
      }
      const max = trimmed === '' ? null : clampQuota(parseInt(trimmed, 10));
      if (prev.max === max) return o;
      return { ...o, classLimits: { ...o.classLimits, [cls]: { ...prev, max } } };
    });
  };
  const resetQuotas = () => {
    if (activeClassLimits(opts).length === 0) return;
    clearSecret();
    setOpts((o) => ({ ...o, classLimits: emptyClassLimits() }));
  };

  const handleGenerate = () => {
    if (invalid || status !== 'ready' || !canGenerate) return;
    const id = ++genSeq.current;
    setCopied(false);
    setCopyError(false);
    setSecretState({ result: null, failed: false, busy: true });
    generateKey(opts).then((result) => {
      if (id === genSeq.current) setSecretState({ result, failed: !result, busy: false });
    });
  };

  const isPlanFresh = planState?.opts === opts;
  const plan = planState?.result ?? null;
  const planFailed = !!isPlanFresh && !!planState?.failed;
  const canGenerate = !invalid && status === 'ready' && !planFailed && !!plan?.ok;

  const secretOk =
    !invalid &&
    status === 'ready' &&
    !secretState.busy &&
    !secretState.failed &&
    !!secretState.result?.ok &&
    typeof secretState.result.value === 'string';
  const value = status === 'failed' || invalid ? '' : secretOk ? secretState.result!.value! : status === 'loading' ? t.loading : '';

  const copy = async () => {
    if (!secretOk || !secretState.result?.value) return;
    try {
      await navigator.clipboard.writeText(secretState.result.value);
      setCopyError(false);
      setCopied(true);
    } catch {
      setCopied(false);
      setCopyError(true);
    }
  };

  const errorText = (() => {
    if (invalid) return t[invalid];
    if (planFailed || secretState.failed) return t.other;
    if (isPlanFresh && plan && !plan.ok) return formatKeyError(plan, t);
    if (secretState.result && !secretState.result.ok) return formatKeyError(secretState.result, t);
    return null;
  })();

  const strength = plan?.strength ? strengthEn(plan.strength) : null;
  const metaParts: string[] = [];
  if (plan?.ok) {
    if (typeof plan.length === 'number') metaParts.push(String(plan.length));
    if (typeof plan.size === 'number') metaParts.push(`${t.pool} ${plan.size}`);
    const strat = strategyLabel(plan.strategy, t);
    if (strat) metaParts.push(strat);
    const margin =
      plan.target !== null && plan.target !== undefined
        ? formatMargin(plan.targetMarginBits, t.marginTarget)
        : formatMargin(plan.minimumMarginBits, t.marginMin);
    if (margin) metaParts.push(margin);
    if (typeof plan.penalty === 'number' && Math.abs(plan.penalty) >= 0.01) metaParts.push(`${t.penalty} -${plan.penalty.toFixed(2)}`);
    if (typeof plan.extra === 'number' && plan.extra >= 0.01) metaParts.push(`${t.extra} +${plan.extra.toFixed(2)}`);
  }
  const metaTitle = plan?.ok && plan.possibilities ? `${t.possibilities}: ${plan.possibilities}` : undefined;
  const activeQuotaCount = activeClassLimits(opts).length;

  const sliderKind = opts.policy === 'target' ? 'target' : opts.mode === 'phrase' ? 'words' : 'length';
  const sliderId = sliderKind === 'target' ? 'lk-target' : sliderKind === 'words' ? 'lk-words' : 'lk-len';
  const sliderLabel = sliderKind === 'target' ? t.target : sliderKind === 'words' ? t.words : t.length;
  const sliderMin = sliderKind === 'target' ? TARGET_MIN : sliderKind === 'words' ? WORD_MIN : LENGTH_MIN;
  const sliderMax = sliderKind === 'target' ? TARGET_MAX : sliderKind === 'words' ? WORD_MAX : LENGTH_MAX;
  const sliderValue = sliderKind === 'target' ? opts.targetBits : sliderKind === 'words' ? opts.words : opts.length;
  const sliderText = sliderKind === 'target' ? targetText : sliderKind === 'words' ? wordsText : lenText;
  const sliderFill = `${((sliderValue - sliderMin) / (sliderMax - sliderMin)) * 100}%`;
  const onSliderText = (next: string) => {
    if (sliderKind === 'target') setTargetText(next);
    else if (sliderKind === 'words') setWordsText(next);
    else setLenText(next);
  };
  const onSliderCommit = (next: number) => {
    if (sliderKind === 'target') setTarget(next);
    else if (sliderKind === 'words') setWords(next);
    else setLength(next);
  };

  const sepLabel = (s: Separator) => (s === ' ' ? t.sepSpace : s);

  return (
    <div className="lk-scroll">
      <form
        className="lk"
        lang={lang}
        onSubmit={(e) => {
          e.preventDefault();
          handleGenerate();
        }}
      >
        <div className="lk-row">
          <span className="lk-label" id="lk-out-label">
            {opts.mode === 'phrase' ? t.passphrase : t.password}
          </span>
        </div>
        <div className={(status === 'loading' && !invalid) || secretState.busy ? 'lk-out is-loading' : !secretOk ? 'lk-out is-empty' : 'lk-out'}>
          <output className="lk-value" aria-labelledby="lk-out-label" aria-live="polite">
            {value}
          </output>
          <button
            type="button"
            className="lk-copy"
            onClick={copy}
            disabled={!secretOk}
            data-copied={copied || undefined}
            aria-label={copied ? t.copied : t.copy}
            title={copied ? t.copied : t.copy}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
              {copied ? (
                <path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              ) : (
                <>
                  <rect x="8" y="8" width="12" height="12" rx="3" fill="none" stroke="currentColor" strokeWidth="1.8" />
                  <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" fill="none" stroke="currentColor" strokeWidth="1.8" />
                </>
              )}
            </svg>
          </button>
        </div>

        {status === 'failed' ? (
          <p className="lk-status lk-error">
            {t.loadFailed}{' '}
            <button type="button" className="lk-retry" onClick={retryEngine}>
              {t.tryAgain}
            </button>
          </p>
        ) : copyError ? (
          <p className="lk-status lk-error" role="alert">
            {t.copyFailed}
          </p>
        ) : errorText ? (
          <p className="lk-status lk-error" role="alert">
            {errorText}
          </p>
        ) : (
          <div className="lk-status lk-meter">
            <p>
              {plan?.ok && typeof plan.entropyBits === 'number' && strength ? (
                <>
                  {t.entropy} <b>{plan.entropyBits.toFixed(1)}</b> {t.bits} · <span className={`lk-strength is-${strength}`}>{t[strength]}</span>
                </>
              ) : status === 'loading' ? (
                t.loading
              ) : null}
            </p>
            {metaParts.length > 0 && (
              <p className="lk-meta" title={metaTitle}>
                {metaParts.join(' · ')}
              </p>
            )}
          </div>
        )}

        <div className="lk-row lk-seg-row">
          <span className="lk-label">{t.mode}</span>
          <div className="lk-lang" role="group" aria-label={t.mode}>
            <button type="button" aria-pressed={opts.mode === 'random'} onClick={() => set('mode', 'random')}>
              {t.random}
            </button>
            <button type="button" aria-pressed={opts.mode === 'phrase'} onClick={() => set('mode', 'phrase')}>
              {t.phrase}
            </button>
          </div>
        </div>

        <div className="lk-row lk-seg-row">
          <span className="lk-label">{t.policy}</span>
          <div className="lk-lang" role="group" aria-label={t.policy}>
            <button type="button" aria-pressed={opts.policy === 'fixed'} onClick={() => set('policy', 'fixed')}>
              {t.fixed}
            </button>
            <button type="button" aria-pressed={opts.policy === 'target'} onClick={() => set('policy', 'target')}>
              {t.target}
            </button>
          </div>
        </div>

        <div className="lk-row">
          <label className="lk-label" htmlFor={sliderId}>
            {sliderLabel}
          </label>
          <input
            className="lk-len-num"
            type="number"
            inputMode="numeric"
            min={sliderMin}
            max={sliderMax}
            value={sliderText}
            aria-label={sliderLabel}
            onChange={(e) => onSliderText(e.target.value)}
            onBlur={() => onSliderCommit(parseInt(sliderText, 10))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onSliderCommit(parseInt(sliderText, 10));
              }
            }}
          />
        </div>
        <input
          id={sliderId}
          className="lk-range"
          type="range"
          min={sliderMin}
          max={sliderMax}
          value={sliderValue}
          onChange={(e) => onSliderCommit(Number(e.target.value))}
          style={{ '--fill': sliderFill } as React.CSSProperties}
        />

        {opts.mode === 'random' ? (
          <>
            <fieldset className="lk-chips">
              <legend className="lk-label">{t.characters}</legend>
              {CHIPS.map((k) => (
                <label key={k} className="lk-chip">
                  <input type="checkbox" name={k} checked={opts[k]} onChange={(e) => set(k, e.target.checked)} />
                  <span>{t[k]}</span>
                </label>
              ))}
            </fieldset>

            <label className="lk-switch">
              <input type="checkbox" role="switch" checked={opts.excludeAmbiguous} onChange={(e) => set('excludeAmbiguous', e.target.checked)} />
              <span>{t.avoid}</span>
            </label>
            <label className="lk-switch">
              <input type="checkbox" role="switch" checked={opts.requireEach} onChange={(e) => set('requireEach', e.target.checked)} />
              <span>{t.requireEach}</span>
            </label>

            <details className="lk-quotas">
              <summary className="lk-quotas-summary">
                <span className="lk-label">{t.quotas}</span>
                {activeQuotaCount > 0 && <span className="lk-quotas-badge">{activeQuotaCount}</span>}
              </summary>
              <div className="lk-quotas-body">
                <div className="lk-quotas-head" aria-hidden>
                  <span />
                  <span>{t.quotaMin}</span>
                  <span>{t.quotaMax}</span>
                </div>
                {CHIPS.filter((k) => opts[k]).map((k) => {
                  const quota = opts.classLimits[k];
                  return (
                    <div key={k} className="lk-quota-row">
                      <span className="lk-quota-name">{t[k]}</span>
                      <input
                        className="lk-len-num lk-quota-num"
                        type="number"
                        inputMode="numeric"
                        min={QUOTA_MIN}
                        max={QUOTA_MAX}
                        placeholder="0"
                        aria-label={`${t[k]} ${t.quotaMin}`}
                        value={quota.min === 0 ? '' : String(quota.min)}
                        onChange={(e) => setQuota(k, 'min', e.target.value)}
                      />
                      <input
                        className="lk-len-num lk-quota-num"
                        type="number"
                        inputMode="numeric"
                        min={QUOTA_MIN}
                        max={QUOTA_MAX}
                        placeholder={t.quotaAuto}
                        aria-label={`${t[k]} ${t.quotaMax}`}
                        value={quota.max === null ? '' : String(quota.max)}
                        onChange={(e) => setQuota(k, 'max', e.target.value)}
                      />
                    </div>
                  );
                })}
                {activeQuotaCount > 0 && (
                  <button type="button" className="lk-retry lk-quotas-reset" onClick={resetQuotas}>
                    {t.quotaReset}
                  </button>
                )}
              </div>
            </details>
          </>
        ) : (
          <>
            <div className="lk-row lk-seg-row">
              <span className="lk-label">{t.separator}</span>
              <div className="lk-lang" role="group" aria-label={t.separator}>
                {SEPARATORS.map((s) => (
                  <button key={s} type="button" aria-pressed={opts.separator === s} onClick={() => set('separator', s)}>
                    {sepLabel(s)}
                  </button>
                ))}
              </div>
            </div>

            <label className="lk-switch">
              <input
                type="checkbox"
                role="switch"
                checked={opts.capitalization === 'random-initial'}
                onChange={(e) => set('capitalization', e.target.checked ? 'random-initial' : 'none')}
              />
              <span>{t.capitalize}</span>
            </label>
          </>
        )}

        <label className="lk-switch">
          <input type="checkbox" role="switch" checked={opts.strict} onChange={(e) => set('strict', e.target.checked)} />
          <span>{t.strict}</span>
        </label>

        <button type="submit" className="lk-go" disabled={!canGenerate || secretState.busy}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
            <path d="M20 12a8 8 0 1 1-2.4-5.7M20 4v4.5h-4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {t.generate}
        </button>
      </form>
    </div>
  );
}
