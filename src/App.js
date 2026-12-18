import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpRight,
  Check,
  ChevronDown,
  HelpCircle,
  Clock3,
  ExternalLink,
  Eye,
  EyeOff,
  Lock,
  Printer,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Unplug,
  Upload,
  X,
} from 'lucide-react';
import './App.css';

const exampleLabel = {
  name: 'Golden Hour',
  style: 'West Coast Pilsner',
  abv: '5.2',
  completedDate: '2025-08-16',
  malts: [],
  hops: [],
  yeast: [],
};

function toDateInputValue(value) {
  if (!value) return '';

  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }

  const timestamp = typeof value === 'number' && value < 1e12 ? value * 1000 : value;
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

function getBatchSortTimestamp(batch) {
  const value =
    batch.bottlingDate ?? batch.completedDate ?? batch.completionDate ?? batch.brewDate;

  if (typeof value === 'number') {
    const timestamp = value < 1e12 ? value * 1000 : value;
    return Number.isFinite(timestamp) ? timestamp : Number.NEGATIVE_INFINITY;
  }

  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : Number.NEGATIVE_INFINITY;
}

function prettyDate(value) {
  if (!value) return 'Add completion date';

  return new Date(`${value}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function getBatchName(batch) {
  const batchName = typeof batch.name === 'string' ? batch.name.trim() : '';
  const recipeName = typeof batch.recipe?.name === 'string' ? batch.recipe.name.trim() : '';

  if (!batchName || /^batch(?:\s*#?\s*\d+)?$/i.test(batchName)) {
    return recipeName || batchName;
  }

  return batchName;
}

function getFirstIngredientList(...sources) {
  return sources.find((source) =>
    Array.isArray(source)
      ? source.length > 0
      : source && typeof source === 'object' && Object.keys(source).length > 0,
  ) || [];
}

function getYeastNames(recipe) {
  const source = [
    recipe.yeasts,
    recipe.yeast,
    recipe.data?.yeasts,
    recipe.data?.yeast,
    recipe.data?.yeastAdditions,
    recipe.data?.yeast_additions,
    recipe.ingredients?.yeasts,
    recipe.ingredients?.yeast_additions,
  ].find((value) => (
    typeof value === 'string'
      ? Boolean(value.trim())
      : Array.isArray(value)
        ? value.length > 0
        : value && typeof value === 'object' && Object.keys(value).length > 0
  ));
  const entries = typeof source === 'string'
    ? [source]
    : Array.isArray(source)
      ? source
      : source && typeof source === 'object'
        ? typeof source.name === 'string'
          ? [source]
          : Object.values(source)
        : [];

  return entries.flatMap((entry) => {
    const name = typeof entry === 'string'
      ? entry.trim()
      : typeof entry?.name === 'string'
        ? entry.name.trim()
        : '';
    return name ? [name] : [];
  });
}

function getIngredientDetails(source, defaultUnit, maltOnly = false) {
  const ingredients = Array.isArray(source)
    ? source
    : source && typeof source === 'object'
      ? Object.values(source)
      : [];

  return ingredients.flatMap((ingredient) => {
    const name = typeof ingredient?.name === 'string' ? ingredient.name.trim() : '';
    if (!name) return [];

    const type = typeof ingredient.type === 'string' ? ingredient.type.toLowerCase() : '';
    if (maltOnly && type && type !== 'grain' && !/malt/i.test(name)) return [];

    const rawAmount = ingredient.amount;
    const amount = rawAmount && typeof rawAmount === 'object' ? rawAmount.value : rawAmount;
    const unit =
      rawAmount && typeof rawAmount === 'object' && typeof rawAmount.unit === 'string'
        ? rawAmount.unit
        : defaultUnit;
    const amountText =
      typeof amount === 'number'
        ? amount.toLocaleString('en-GB', { maximumFractionDigits: 2 })
        : typeof amount === 'string'
          ? amount.trim()
          : '';
    const hasUnit = /\b(?:kg|g|lb|oz)\b/i.test(amountText);

    return [amountText ? `${name} ${amountText}${unit && !hasUnit ? ` ${unit}` : ''}` : name];
  });
}

function getWaterChemistry(recipe) {
  const water = recipe.water || recipe.data?.water || {};
  const ionFields = [
    ['Ca', 'calcium'],
    ['Mg', 'magnesium'],
    ['Na', 'sodium'],
    ['Cl', 'chloride'],
    ['SO4', 'sulfate'],
    ['HCO3', 'bicarbonate'],
  ];
  const beerJsonWater = recipe.ingredients?.water_additions;
  const profiles = [
    water.target,
    water.total,
    water.mash,
    water.source,
    recipe.waterProfile,
    recipe.data?.waterProfile,
    Array.isArray(beerJsonWater) ? beerJsonWater[0] : null,
  ];
  const profile = profiles.find((candidate) =>
    candidate && ionFields.some(([, field]) => {
      const rawValue = candidate[field];
      const value = rawValue && typeof rawValue === 'object' ? rawValue.value : rawValue;
      return value !== undefined && value !== null && value !== '' && Number.isFinite(Number(value));
    }),
  ) || profiles.find((candidate) => typeof candidate?.name === 'string') || null;
  const ions = profile
    ? ionFields.flatMap(([symbol, field]) => {
      const rawValue = profile[field];
      const value = rawValue && typeof rawValue === 'object' ? rawValue.value : rawValue;
      return value === undefined || value === null || value === '' || !Number.isFinite(Number(value))
        ? []
        : [{ symbol, value: Number(value).toLocaleString('en-GB', { maximumFractionDigits: 1 }) }];
    })
    : [];
  const rawMashPh = water.mashPh ?? recipe.data?.water?.mashPh ?? recipe.mash?.ph;
  const mashPh =
    rawMashPh !== undefined && rawMashPh !== null && rawMashPh !== '' && Number.isFinite(Number(rawMashPh))
      ? Number(rawMashPh).toFixed(2)
      : '';

  if (!profile && !mashPh) return null;

  return {
    name: typeof profile?.name === 'string' ? profile.name : '',
    ions,
    mashPh,
  };
}

function getGravityValue(...candidates) {
  for (const candidate of candidates) {
    const value = candidate && typeof candidate === 'object' ? candidate.value : candidate;
    if (value === undefined || value === null || value === '') continue;

    const gravity = Number(value);
    if (Number.isFinite(gravity) && gravity > 0) {
      return gravity.toLocaleString('en-GB', {
        minimumFractionDigits: 3,
        maximumFractionDigits: 4,
      });
    }
  }

  return '';
}

function getGravity(batch, recipe) {
  const og = getGravityValue(
    batch.measuredOg,
    batch.measuredOG,
    recipe.measuredOg,
    recipe.measuredOG,
    batch.og,
    recipe.og,
    batch.originalGravity,
    batch.original_gravity,
    recipe.originalGravity,
    recipe.original_gravity,
    recipe.data?.originalGravity,
    recipe.data?.original_gravity,
  );
  const fg = getGravityValue(
    batch.measuredFg,
    batch.measuredFG,
    recipe.measuredFg,
    recipe.measuredFG,
    batch.fg,
    recipe.fg,
    batch.finalGravity,
    batch.final_gravity,
    recipe.finalGravity,
    recipe.final_gravity,
    recipe.data?.finalGravity,
    recipe.data?.final_gravity,
  );

  return og || fg ? { og, fg } : null;
}

function getBatchLabel(batch) {
  const recipe = batch.recipe || {};
  const style = recipe.style;
  const malts = getFirstIngredientList(
    recipe.data?.mashFermentables,
    recipe.fermentables,
    recipe.malts,
    recipe.ingredients?.fermentable_additions,
  );
  const hops = getFirstIngredientList(
    recipe.hops,
    recipe.data?.hops,
    recipe.ingredients?.hop_additions,
  );
  const waterChemistry = getWaterChemistry(recipe);
  const gravity = getGravity(batch, recipe);
  const yeast = getYeastNames(recipe);

  return {
    name: getBatchName(batch),
    style: typeof style === 'string' ? style : style?.name || '',
    abv: batch.measuredAbv ?? recipe.abv ?? '',
    completedDate: toDateInputValue(
      batch.bottlingDate ?? batch.completedDate ?? batch.completionDate,
    ),
    malts: getIngredientDetails(malts, 'kg', true),
    hops: getIngredientDetails(hops, 'g'),
    waterChemistry,
    gravity,
    yeast,
  };
}

function LabelArtwork({ label, backgroundImage }) {
  const hasIngredients = label.malts?.length > 0 || label.hops?.length > 0;
  const hasGravity = Boolean(label.gravity?.og || label.gravity?.fg);
  const hasYeast = label.yeast?.length > 0;
  const hasPanels = hasIngredients || label.waterChemistry || hasGravity || hasYeast;
  const waterPanelLabel = [
    label.waterChemistry && 'Water chemistry',
    hasGravity && (label.waterChemistry ? 'gravity' : 'Gravity'),
    hasYeast && (label.waterChemistry || hasGravity ? 'yeast' : 'Yeast'),
  ].filter(Boolean).join(' and ');
  const beerName = label.name || 'Your beer name';
  const beerNameLength = beerName.trim().length;
  const beerNameLengthClass = beerNameLength > 38
    ? ' label-beer-name-extra-long'
    : beerNameLength > 24
      ? ' label-beer-name-long'
      : '';

  return (
    <div
      className={`label-artwork${hasPanels ? ' label-artwork-with-panels' : ''}`}
      aria-label="Live beer label preview"
      style={backgroundImage ? { backgroundImage: `url("${backgroundImage}")` } : undefined}
    >
      <div className="label-inner">
        <span className="label-wordmark">BREWNODE</span>
        <h3 className={`label-beer-name${beerNameLengthClass}`}>{beerName}</h3>
        {label.style?.trim() && <p className="label-beer-style">{label.style}</p>}
        {hasIngredients && (
          <aside className="label-ingredients" aria-label="Recipe ingredients">
            {label.malts?.length > 0 && (
              <div className="label-ingredient-group">
                <strong>MALTS</strong>
                <ul>
                  {label.malts.map((malt, index) => <li key={`${malt}-${index}`}>{malt}</li>)}
                </ul>
              </div>
            )}
            {label.hops?.length > 0 && (
              <div className="label-ingredient-group">
                <strong>HOPS</strong>
                <ul>
                  {label.hops.map((hop, index) => <li key={`${hop}-${index}`}>{hop}</li>)}
                </ul>
              </div>
            )}
          </aside>
        )}
        {(label.waterChemistry || hasGravity || hasYeast) && (
          <aside
            className="label-water-panel"
            aria-label={waterPanelLabel}
          >
            <strong className="label-water-heading">
              {label.waterChemistry ? 'WATER PROFILE' : hasGravity ? 'GRAVITY' : 'YEAST'}
            </strong>
            {label.waterChemistry?.name && (
              <span className="label-water-name">{label.waterChemistry.name}</span>
            )}
            {label.waterChemistry?.ions.length > 0 && (
              <div className="label-water-ions">
                {label.waterChemistry.ions.map(({ symbol, value }) => (
                  <div key={symbol}><span>{symbol}</span><strong>{value}</strong></div>
                ))}
                <span className="label-water-unit">ppm</span>
              </div>
            )}
            {label.waterChemistry?.mashPh && (
              <span className="label-water-ph">MASH pH {label.waterChemistry.mashPh}</span>
            )}
            {hasYeast && (
              <div className="label-water-yeast">
                {(label.waterChemistry || hasGravity) && <strong>YEAST</strong>}
                <span>{label.yeast.join(', ')}</span>
              </div>
            )}
            {hasGravity && (
              <div className="label-water-gravity">
                {label.gravity.og && (
                  <div><span>OG</span><strong>{label.gravity.og}</strong></div>
                )}
                {label.gravity.fg && (
                  <div><span>FG</span><strong>{label.gravity.fg}</strong></div>
                )}
              </div>
            )}
          </aside>
        )}
        <div className="label-specs">
          <div className="label-abv">
            <span>ABV</span>
            <strong>{label.abv !== '' ? `${Number(label.abv).toFixed(1)}%` : '—'}</strong>
          </div>
          <div className="spec-separator" aria-hidden="true" />
          <div className="label-date">
            <strong>{prettyDate(label.completedDate)}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}

function App() {
  const [credentials, setCredentials] = useState({ userId: '', apiKey: '' });
  const [showApiKey, setShowApiKey] = useState(false);
  const [batches, setBatches] = useState([]);
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [label, setLabel] = useState(exampleLabel);
  const [backgroundImage, setBackgroundImage] = useState('');
  const [backgroundError, setBackgroundError] = useState('');
  const [isLabelEnlarged, setIsLabelEnlarged] = useState(false);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkingConfiguration, setCheckingConfiguration] = useState(true);
  const [usingEnvironmentCredentials, setUsingEnvironmentCredentials] = useState(false);
  const [error, setError] = useState('');
  const [connectionMessage, setConnectionMessage] = useState('');
  const backgroundInputRef = useRef(null);
  const labelZoomTriggerRef = useRef(null);
  const labelLightboxCloseRef = useRef(null);

  const selectedBatch = useMemo(
    () => batches.find((batch) => batch._id === selectedBatchId),
    [batches, selectedBatchId],
  );

  const updateCredential = (field) => (event) => {
    setCredentials((current) => ({ ...current, [field]: event.target.value }));
  };

  useEffect(() => {
    if (!backgroundImage) return undefined;
    return () => URL.revokeObjectURL(backgroundImage);
  }, [backgroundImage]);

  useEffect(() => {
    if (!isLabelEnlarged) return undefined;

    const previousOverflow = document.body.style.overflow;
    const zoomTrigger = labelZoomTriggerRef.current;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setIsLabelEnlarged(false);
      if (event.key === 'Tab') {
        event.preventDefault();
        labelLightboxCloseRef.current?.focus();
      }
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    labelLightboxCloseRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      zoomTrigger?.focus();
    };
  }, [isLabelEnlarged]);

  const updateBackgroundImage = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setBackgroundError('Choose an image file for the label background.');
      return;
    }

    setBackgroundError('');
    setBackgroundImage(URL.createObjectURL(file));
  };

  const resetBackgroundImage = () => {
    setBackgroundImage('');
    setBackgroundError('');
    if (backgroundInputRef.current) backgroundInputRef.current.value = '';
  };

  const loadBatches = useCallback(async (requestCredentials = {}, fromEnvironment = false) => {
    setError('');
    setConnectionMessage('');
    setLoading(true);
    try {
      const response = await fetch('/api/batches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestCredentials),
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Could not connect to Brewfather.');
      }

      if (!Array.isArray(result.batches)) {
        throw new Error('Brewfather returned an unexpected batch list.');
      }

      const completedBatches = result.batches.filter(
        (batch) => batch.status?.toLowerCase() === 'completed',
      ).sort((a, b) => getBatchSortTimestamp(b) - getBatchSortTimestamp(a));
      setBatches(completedBatches);
      setConnected(true);
      setUsingEnvironmentCredentials(fromEnvironment);

      if (completedBatches.length) {
        setSelectedBatchId(completedBatches[0]._id);
        setLabel(getBatchLabel(completedBatches[0]));
        setConnectionMessage(
          `${completedBatches.length} completed ${completedBatches.length === 1 ? 'batch' : 'batches'} ready. Select one to fill in its label details.`,
        );
      } else {
        setSelectedBatchId('');
        setLabel({ name: '', style: '', abv: '', completedDate: '' });
        setConnectionMessage('Connected — no completed batches found yet.');
      }
    } catch (requestError) {
      setError(requestError.message || 'Could not connect to Brewfather.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const checkServerConfiguration = async () => {
      try {
        const response = await fetch('/api/config');
        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || 'Could not check server configuration.');
        }

        if (result.credentialsConfigured && !cancelled) {
          await loadBatches({}, true);
        }
      } catch (requestError) {
        if (!cancelled) {
          setError(requestError.message || 'Could not check server configuration.');
        }
      } finally {
        if (!cancelled) setCheckingConfiguration(false);
      }
    };

    checkServerConfiguration();
    return () => {
      cancelled = true;
    };
  }, [loadBatches]);

  const connect = async (event) => {
    event.preventDefault();
    if (!credentials.userId.trim() || !credentials.apiKey.trim()) {
      setError('Enter your Brewfather User ID and API key to connect.');
      return;
    }

    await loadBatches({
      userId: credentials.userId.trim(),
      apiKey: credentials.apiKey.trim(),
    });
  };

  const refreshBatches = () =>
    loadBatches(usingEnvironmentCredentials ? {} : credentials, usingEnvironmentCredentials);

  const disconnect = () => {
    setConnected(false);
    setUsingEnvironmentCredentials(false);
    setBatches([]);
    setSelectedBatchId('');
    setCredentials({ userId: '', apiKey: '' });
    setLabel(exampleLabel);
    setError('');
    setConnectionMessage('');
  };

  const selectBatch = (event) => {
    const batchId = event.target.value;
    setSelectedBatchId(batchId);
    const batch = batches.find((item) => item._id === batchId);
    if (batch) setLabel(getBatchLabel(batch));
    setError('');
  };

  const updateLabel = (field) => (event) => {
    setLabel((current) => ({ ...current, [field]: event.target.value }));
  };

  const resetLabel = () => {
    if (selectedBatch) {
      setLabel(getBatchLabel(selectedBatch));
    } else {
      setLabel(exampleLabel);
      setSelectedBatchId('');
    }
  };

  return (
    <div className="app-shell">
      <main className="main-area" id="studio">
        <header className="topbar">
          <div className="breadcrumb">
            <a
              className="site-brand"
              href="https://brewnode.co.uk/"
              aria-label="brewnode.co.uk"
            >
              <span>brewnode</span><span className="site-brand-domain">.co.uk</span>
            </a>
            <span className="breadcrumb-slash">/</span>
            <strong>Brewlabel</strong>
          </div>
          <a
            className="help-link"
            href="https://docs.brewfather.app/api"
            target="_blank"
            rel="noreferrer"
          >
            <HelpCircle size={15} /> Help <ExternalLink size={12} />
          </a>
        </header>

        <div className="page-content">
          <div className="page-heading">
            <div>
              <div className="eyebrow"><span className="eyebrow-line" /> YOUR BREW, YOUR BRAND</div>
              <h1 aria-label="Brewlabel">Brew<span>label</span></h1>
              <p className="page-subtitle">Turn your latest batch into something worth keeping.</p>
            </div>
          </div>

          <section className={`connection-card${connected ? ' connection-card-connected' : ''}`} id="brewfather">
            <div className="connection-icon">
              {connected ? <Check size={19} /> : <ArrowDownToLine size={19} />}
            </div>
            <div className="connection-body">
              <div className="connection-title-line">
                <h2>{connected ? 'Brewfather connected' : 'Bring in a batch'}</h2>
                <span className={`connection-status${connected ? ' status-connected' : ''}`}>
                  <span /> {connected ? 'CONNECTED' : 'NOT CONNECTED'}
                </span>
              </div>
              {connected ? (
                <p className="connection-description">
                  {connectionMessage || 'Your completed batches are ready to use.'}
                </p>
              ) : checkingConfiguration ? (
                <p className="connection-description">
                  Checking for server-side Brewfather credentials…
                </p>
              ) : (
                <p className="connection-description">
                  Connect your Brewfather account to fetch completed batches and their recipes.
                </p>
              )}
              <p className="premium-requirement">
                A Brewfather Premium account is required to connect and import batches.
              </p>
              {connected ? (
                <div className="connected-controls">
                  {batches.length > 0 && (
                    <div className="batch-picker">
                      <label htmlFor="completed-batch">Completed batch</label>
                      <div className="select-wrap batch-select-wrap">
                        <select
                          id="completed-batch"
                          value={selectedBatchId}
                          onChange={selectBatch}
                        >
                          {batches.map((batch) => (
                            <option key={batch._id} value={batch._id}>
                              {getBatchName(batch) || 'Untitled batch'}
                            </option>
                          ))}
                        </select>
                        <ChevronDown size={15} />
                      </div>
                      <span className="batch-picker-hint">
                        Selecting a batch automatically fills in its name, style, ABV and bottling date.
                      </span>
                    </div>
                  )}
                  <button
                    className="button button-outline"
                    type="button"
                    onClick={refreshBatches}
                    disabled={loading}
                  >
                    <RefreshCw size={14} className={loading ? 'spin' : ''} />
                    {loading ? 'Refreshing…' : 'Refresh'}
                  </button>
                  <button className="disconnect-button" type="button" onClick={disconnect}>
                    <Unplug size={14} /> Disconnect
                  </button>
                </div>
              ) : checkingConfiguration ? (
                <div className="configuration-loading" role="status">
                  <RefreshCw size={14} className="spin" /> Checking server configuration…
                </div>
              ) : (
                <form className="credentials-form" onSubmit={connect}>
                  <label className="credential-field">
                    <span>User ID</span>
                    <input
                      type="text"
                      autoComplete="username"
                      placeholder="Your Brewfather user ID"
                      value={credentials.userId}
                      onChange={updateCredential('userId')}
                      required
                    />
                  </label>
                  <label className="credential-field api-key-field">
                    <span>API key</span>
                    <div className="password-wrap">
                      <input
                        type={showApiKey ? 'text' : 'password'}
                        autoComplete="off"
                        placeholder="Paste your API key"
                        value={credentials.apiKey}
                        onChange={updateCredential('apiKey')}
                        required
                      />
                      <button
                        type="button"
                        className="password-toggle"
                        aria-label={showApiKey ? 'Hide API key' : 'Show API key'}
                        onClick={() => setShowApiKey((visible) => !visible)}
                      >
                        {showApiKey ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </label>
                  <button className="button button-green connect-button" type="submit" disabled={loading}>
                    {loading ? <RefreshCw size={15} className="spin" /> : <Lock size={15} />}
                    {loading ? 'Connecting…' : 'Connect'}
                    {!loading && <ArrowUpRight size={14} />}
                  </button>
                </form>
              )}
              {error && <p className="form-message form-error" role="alert">{error}</p>}
              <div className="privacy-note">
                <ShieldCheck size={13} />
                <span>
                  {usingEnvironmentCredentials
                    ? 'Loaded from server configuration — your credentials never reach the browser.'
                    : 'Credentials are sent securely to the server and never stored.'}
                </span>
                {!connected && (
                  <>
                    <span className="note-divider">·</span>
                    <a href="https://docs.brewfather.app/api" target="_blank" rel="noreferrer">
                      Where do I find these? <ArrowUpRight size={11} />
                    </a>
                  </>
                )}
              </div>
            </div>
          </section>

          <div className="studio-grid">
            <section className="editor-panel" aria-labelledby="details-title">
              <div className="section-heading">
                <div>
                  <span className="section-index">01 — DETAILS</span>
                  <h2 id="details-title">Make it yours</h2>
                </div>
                <span className="live-tag"><span /> LIVE PREVIEW</span>
              </div>
              <p className="editor-intro">The essentials, straight from the brew sheet. Fine-tune anything below.</p>

              <div className="editor-fields">
                <label className="editor-field field-full">
                  <span>Beer name <span className="required-mark">*</span></span>
                  <input
                    type="text"
                    placeholder="e.g. Golden Hour"
                    value={label.name}
                    onChange={updateLabel('name')}
                    maxLength={60}
                  />
                </label>
                <label className="editor-field field-full">
                  <span>Beer style <span className="required-mark">*</span></span>
                  <input
                    type="text"
                    placeholder="e.g. West Coast Pilsner"
                    value={label.style}
                    onChange={updateLabel('style')}
                    maxLength={60}
                  />
                </label>
                <label className="editor-field">
                  <span>Alcohol by volume <span className="required-mark">*</span></span>
                  <div className="input-suffix-wrap">
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      max="30"
                      step="0.1"
                      placeholder="5.2"
                      value={label.abv}
                      onChange={updateLabel('abv')}
                    />
                    <span>%</span>
                  </div>
                </label>
                <label className="editor-field">
                  <span><Clock3 size={13} /> Completed on <span className="required-mark">*</span></span>
                  <input
                    type="date"
                    value={label.completedDate}
                    onChange={updateLabel('completedDate')}
                  />
                </label>
              </div>

              <div className="editor-footnote">
                <span className="footnote-star">*</span>
                <span>
                  {connected
                    ? 'Fill in all four details for a complete label. Changes only affect this label.'
                    : 'Fill in all four details for a complete label, or connect Brewfather to fill them in.'}
                </span>
              </div>
            </section>

            <section className="preview-panel" aria-labelledby="preview-title">
              <div className="section-heading preview-heading">
                <div>
                  <span className="section-index">02 — THE FINISH</span>
                  <h2 id="preview-title">Your label</h2>
                </div>
                <span className="preview-format">A4 <span>·</span> 3 PER PAGE <span>·</span> 7.5 × 2.5 IN</span>
              </div>
              <div className="preview-background-controls">
                <div className="preview-background-actions">
                  <label className="button button-quiet background-upload-button">
                    <Upload size={15} />
                    {backgroundImage ? 'Change background' : 'Upload background'}
                    <input
                      ref={backgroundInputRef}
                      className="sr-only"
                      type="file"
                      accept="image/*"
                      aria-label="Upload background image"
                      onChange={updateBackgroundImage}
                    />
                  </label>
                  <button
                    type="button"
                    className="button button-quiet"
                    onClick={resetLabel}
                  >
                    <RotateCcw size={15} /> Reset label
                  </button>
                  {backgroundImage && (
                    <button
                      type="button"
                      className="button button-quiet"
                      onClick={resetBackgroundImage}
                    >
                      Original background
                    </button>
                  )}
                  <button
                    type="button"
                    className="button button-dark"
                    onClick={() => window.print()}
                    title="Print the current label"
                  >
                    <Printer size={16} /> Print label
                  </button>
                </div>
                <p className="background-upload-help">
                  Best fit: 3:1 landscape (2250 × 750 px for sharp printing). Images are stretched to fill.
                </p>
                {backgroundError && (
                  <p className="form-message form-error background-upload-error" role="alert">
                    {backgroundError}
                  </p>
                )}
              </div>

              <div className="label-stage">
                <button
                  ref={labelZoomTriggerRef}
                  type="button"
                  className="label-zoom-trigger"
                  aria-label="Enlarge label preview"
                  title="Click to enlarge the label"
                  onClick={() => setIsLabelEnlarged(true)}
                >
                  <LabelArtwork label={label} backgroundImage={backgroundImage} />
                </button>
                <div className="stage-caption">
                  <span><span className="caption-dot" /> PREVIEW UPDATES AS YOU EDIT</span>
                  <span>READY TO PRINT <Printer size={12} /></span>
                </div>
              </div>
            </section>
          </div>

          <footer className="page-footer">
            <span>GOOD BEER. GOOD COMPANY. GOOD LABELS.</span>
            <span>Made for the love of the pour <span className="footer-heart">✳</span></span>
          </footer>
        </div>
      </main>
      {isLabelEnlarged && (
        <div
          className="label-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Enlarged label preview"
          onClick={(event) => {
            if (event.target === event.currentTarget) setIsLabelEnlarged(false);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Tab') {
              event.preventDefault();
              labelLightboxCloseRef.current?.focus();
            }
          }}
        >
          <button
            ref={labelLightboxCloseRef}
            className="button button-dark label-lightbox-close"
            type="button"
            aria-label="Close enlarged label preview"
            onClick={() => setIsLabelEnlarged(false)}
          >
            <X size={20} />
          </button>
          <div className="label-lightbox-artwork">
            <LabelArtwork label={label} backgroundImage={backgroundImage} />
          </div>
        </div>
      )}
      <div className="print-sheet" aria-hidden="true">
        {Array.from({ length: 3 }, (_, index) => (
          <LabelArtwork key={index} label={label} backgroundImage={backgroundImage} />
        ))}
      </div>
    </div>
  );
}

export default App;
