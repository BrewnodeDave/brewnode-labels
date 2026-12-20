import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpRight,
  Check,
  ChevronDown,
  HelpCircle,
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

const customizationStorageKey = 'brewlabel-customization-v1';
const fontOptions = [
  { label: 'Classic serif', value: "Georgia, 'Times New Roman', serif" },
  { label: 'Clean sans serif', value: "Arial, Helvetica, sans-serif" },
  { label: 'Rounded sans serif', value: "'Trebuchet MS', sans-serif" },
  { label: 'Typewriter', value: "'Courier New', monospace" },
];
const defaultDesign = {
  backgroundMode: 'original',
  backgroundColor: '#f4d000',
  titleColor: '#174319',
  textColor: '#17140f',
  panelColor: '#5c7a55',
  panelTextColor: '#ffffff',
  titleFont: fontOptions[0].value,
  bodyFont: fontOptions[1].value,
  titleSize: 100,
  titleOffset: 0,
  titleAlignment: 'center',
  showName: true,
  showStyle: true,
  showIngredients: true,
  showMalts: true,
  showHops: true,
  showWater: true,
  showGravity: true,
  showYeast: true,
  showAbv: true,
  showDate: true,
};

function isColor(value) {
  return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value);
}

function clampNumber(value, minimum, maximum, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(maximum, Math.max(minimum, number)) : fallback;
}

function getSavedCustomizations() {
  const defaults = {
    design: { ...defaultDesign },
    backgroundImage: '',
    selectedBatchId: '',
    error: '',
  };

  try {
    const savedValue = window.localStorage.getItem(customizationStorageKey);
    if (!savedValue) return defaults;

    const saved = JSON.parse(savedValue);
    if (!saved || typeof saved !== 'object') throw new Error('Invalid saved customization.');

    const savedDesign = saved.design && typeof saved.design === 'object' ? saved.design : {};
    const design = {
      ...defaultDesign,
      ...savedDesign,
      backgroundColor: isColor(savedDesign.backgroundColor)
        ? savedDesign.backgroundColor
        : defaultDesign.backgroundColor,
      titleColor: isColor(savedDesign.titleColor) ? savedDesign.titleColor : defaultDesign.titleColor,
      textColor: isColor(savedDesign.textColor) ? savedDesign.textColor : defaultDesign.textColor,
      panelColor: isColor(savedDesign.panelColor) ? savedDesign.panelColor : defaultDesign.panelColor,
      panelTextColor: isColor(savedDesign.panelTextColor)
        ? savedDesign.panelTextColor
        : defaultDesign.panelTextColor,
      titleFont: fontOptions.some(({ value }) => value === savedDesign.titleFont)
        ? savedDesign.titleFont
        : defaultDesign.titleFont,
      bodyFont: fontOptions.some(({ value }) => value === savedDesign.bodyFont)
        ? savedDesign.bodyFont
        : defaultDesign.bodyFont,
      titleSize: clampNumber(savedDesign.titleSize, 60, 140, defaultDesign.titleSize),
      titleOffset: clampNumber(savedDesign.titleOffset, -15, 15, defaultDesign.titleOffset),
      titleAlignment: ['left', 'center', 'right'].includes(savedDesign.titleAlignment)
        ? savedDesign.titleAlignment
        : defaultDesign.titleAlignment,
      backgroundMode: ['original', 'color', 'image'].includes(savedDesign.backgroundMode)
        ? savedDesign.backgroundMode
        : defaultDesign.backgroundMode,
    };
    Object.keys(defaultDesign).forEach((field) => {
      if (field.startsWith('show') && typeof savedDesign[field] === 'boolean') {
        design[field] = savedDesign[field];
      }
    });
    if (typeof savedDesign.showIngredients === 'boolean') {
      if (typeof savedDesign.showMalts !== 'boolean') {
        design.showMalts = savedDesign.showIngredients;
      }
      if (typeof savedDesign.showHops !== 'boolean') {
        design.showHops = savedDesign.showIngredients;
      }
    }

    const backgroundImage =
      typeof saved.backgroundImage === 'string' &&
      /^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+$/i.test(saved.backgroundImage)
        ? saved.backgroundImage
        : '';
    if (design.backgroundMode === 'image' && !backgroundImage) design.backgroundMode = 'original';

    return {
      design,
      backgroundImage,
      selectedBatchId: typeof saved.selectedBatchId === 'string' ? saved.selectedBatchId : '',
      error: '',
    };
  } catch {
    return {
      ...defaults,
      error: 'Could not load saved label customizations from this browser.',
    };
  }
}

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
  return !batchName || /^batch(?:\s*#?\s*\d+)?$/i.test(batchName)
    ? recipeName || batchName
    : batchName;
}

function getBatchOptionName(batch) {
  const name = getBatchName(batch);
  const batchNumber =
    typeof batch.batchNo === 'number' && Number.isFinite(batch.batchNo)
      ? String(batch.batchNo)
      : typeof batch.batchNo === 'string'
        ? batch.batchNo.trim()
        : '';

  if (!batchNumber || !name) return name;
  const suffix = ` (#${batchNumber})`;
  return name.endsWith(suffix) ? name : `${name}${suffix}`;
}

function getFirstIngredientList(...sources) {
  return sources.find((source) =>
    Array.isArray(source)
      ? source.length > 0
      : source && typeof source === 'object' && Object.keys(source).length > 0,
  ) || [];
}

function getBatchIngredientList(batch, batchField, localBatchField, ...recipeSources) {
  const batchIngredients = [
    ...(Array.isArray(batch[batchField]) ? batch[batchField] : []),
    ...(Array.isArray(batch[localBatchField]) ? batch[localBatchField] : []),
  ];

  return batchIngredients.length ? batchIngredients : getFirstIngredientList(...recipeSources);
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
  const malts = getBatchIngredientList(
    batch,
    'batchFermentables',
    'batchFermentablesLocal',
    recipe.ingredients?.fermentable_additions,
    recipe.fermentables,
    recipe.malts,
    recipe.data?.mashFermentables,
  );
  const hops = getBatchIngredientList(
    batch,
    'batchHops',
    'batchHopsLocal',
    recipe.ingredients?.hop_additions,
    recipe.hops,
    recipe.data?.hops,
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

function LabelArtwork({ label, backgroundImage, design }) {
  const hasIngredients =
    (design.showMalts && label.malts?.length > 0) ||
    (design.showHops && label.hops?.length > 0);
  const hasWater = design.showWater && label.waterChemistry;
  const hasGravity = design.showGravity && Boolean(label.gravity?.og || label.gravity?.fg);
  const hasYeast = design.showYeast && label.yeast?.length > 0;
  const hasPanels = hasIngredients || hasWater || hasGravity || hasYeast;
  const waterPanelLabel = [
    hasWater && 'Water chemistry',
    hasGravity && (hasWater ? 'gravity' : 'Gravity'),
    hasYeast && (hasWater || hasGravity ? 'yeast' : 'Yeast'),
  ].filter(Boolean).join(' and ');
  const beerName = label.name || 'Your beer name';
  const beerNameLength = beerName.trim().length;
  const beerNameLengthClass = beerNameLength > 38
    ? ' label-beer-name-extra-long'
    : beerNameLength > 24
      ? ' label-beer-name-long'
      : '';
  const titleScale = (design.titleSize / 100) *
    (beerNameLength > 38 ? (hasPanels ? 0.62 : 0.45) : beerNameLength > 24 ? 0.8 : 1);
  const centeredTitle = design.titleAlignment === 'center';
  const titleStyle = {
    color: design.titleColor,
    fontFamily: design.titleFont,
    fontSize: `clamp(${(hasPanels ? 16 : 20) * titleScale}px, ${(hasPanels ? 5.2 : 7.2) * titleScale}cqw, ${(hasPanels ? 34 : 46) * titleScale}px)`,
    top: `${(hasPanels ? 51 : 61) + design.titleOffset}%`,
    left: centeredTitle ? '50%' : design.titleAlignment === 'left' ? (hasPanels ? '27%' : '4%') : 'auto',
    right: design.titleAlignment === 'right' ? (hasPanels ? '27%' : '4%') : 'auto',
    textAlign: design.titleAlignment,
    transform: centeredTitle ? 'translate(-50%, -50%) scaleX(0.62)' : 'translateY(-50%)',
    width: centeredTitle ? (hasPanels ? '46%' : '82%') : (hasPanels ? '46%' : '92%'),
    maxWidth: centeredTitle ? (hasPanels ? '46%' : '82%') : (hasPanels ? '46%' : '92%'),
  };
  const artworkStyle = {
    backgroundColor: design.backgroundColor,
    backgroundImage: design.backgroundMode === 'color'
      ? 'none'
      : design.backgroundMode === 'image' && backgroundImage
        ? `url("${backgroundImage}")`
        : undefined,
    '--label-title-color': design.titleColor,
    '--label-text-color': design.textColor,
    '--label-panel-color': design.panelColor,
    '--label-panel-text-color': design.panelTextColor,
    '--label-body-font': design.bodyFont,
  };

  return (
    <div
      className={`label-artwork${hasPanels ? ' label-artwork-with-panels' : ''}`}
      aria-label="Live beer label preview"
      style={artworkStyle}
    >
      <div className="label-inner" style={{ fontFamily: design.bodyFont, color: design.textColor }}>
        {design.showName && (
          <h3 className={`label-beer-name${beerNameLengthClass}`} style={titleStyle}>
            {beerName}
          </h3>
        )}
        {design.showStyle && label.style?.trim() && (
          <p className="label-beer-style">{label.style}</p>
        )}
        {hasIngredients && (
          <aside className="label-ingredients" aria-label="Recipe ingredients">
            {design.showMalts && label.malts?.length > 0 && (
              <div className="label-ingredient-group">
                <strong>MALTS</strong>
                <ul>
                  {label.malts.map((malt, index) => <li key={`${malt}-${index}`}>{malt}</li>)}
                </ul>
              </div>
            )}
            {design.showHops && label.hops?.length > 0 && (
              <div className="label-ingredient-group">
                <strong>HOPS</strong>
                <ul>
                  {label.hops.map((hop, index) => <li key={`${hop}-${index}`}>{hop}</li>)}
                </ul>
              </div>
            )}
          </aside>
        )}
        {(hasWater || hasGravity || hasYeast) && (
          <aside
            className="label-water-panel"
            aria-label={waterPanelLabel}
          >
            <strong className="label-water-heading">
              {hasWater ? 'WATER PROFILE' : hasGravity ? 'GRAVITY' : 'YEAST'}
            </strong>
            {hasWater && label.waterChemistry?.name && (
              <span className="label-water-name">{label.waterChemistry.name}</span>
            )}
            {hasWater && label.waterChemistry?.ions.length > 0 && (
              <div className="label-water-ions">
                {label.waterChemistry.ions.map(({ symbol, value }) => (
                  <div key={symbol}><span>{symbol}</span><strong>{value}</strong></div>
                ))}
                <span className="label-water-unit">ppm</span>
              </div>
            )}
            {hasWater && label.waterChemistry?.mashPh && (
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
        {(design.showAbv || design.showDate) && (
          <div className="label-specs">
            {design.showAbv && (
              <div className="label-abv">
                <span>ABV</span>
                <strong>
                  {label.abv !== '' && Number.isFinite(Number(label.abv))
                    ? `${Number(label.abv).toFixed(1)}%`
                    : '—'}
                </strong>
              </div>
            )}
            {design.showAbv && design.showDate && <div className="spec-separator" aria-hidden="true" />}
            {design.showDate && (
              <div className="label-date">
                <strong>{prettyDate(label.completedDate)}</strong>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function App() {
  const savedCustomizationRef = useRef(null);
  if (!savedCustomizationRef.current) savedCustomizationRef.current = getSavedCustomizations();
  const initialCustomization = savedCustomizationRef.current;
  const [credentials, setCredentials] = useState({ userId: '', apiKey: '' });
  const [showApiKey, setShowApiKey] = useState(false);
  const [batches, setBatches] = useState([]);
  const [selectedBatchId, setSelectedBatchId] = useState(initialCustomization.selectedBatchId);
  const [label, setLabel] = useState(exampleLabel);
  const [design, setDesign] = useState(initialCustomization.design);
  const [backgroundImage, setBackgroundImage] = useState(initialCustomization.backgroundImage);
  const [backgroundError, setBackgroundError] = useState('');
  const [persistenceError, setPersistenceError] = useState(initialCustomization.error);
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

  useEffect(() => {
    const savedCustomization = { design, backgroundImage, selectedBatchId };
    savedCustomizationRef.current = savedCustomization;

    try {
      window.localStorage.setItem(customizationStorageKey, JSON.stringify(savedCustomization));
      setPersistenceError('');
    } catch {
      setPersistenceError(
        'Customizations are active for this session, but could not be saved in this browser.',
      );
    }
  }, [design, backgroundImage, selectedBatchId]);

  const selectedBatch = useMemo(
    () => batches.find((batch) => batch._id === selectedBatchId),
    [batches, selectedBatchId],
  );

  const updateCredential = (field) => (event) => {
    setCredentials((current) => ({ ...current, [field]: event.target.value }));
  };

  const updateDesignField = (field) => (event) => {
    const value = event.target.type === 'checkbox'
      ? event.target.checked
      : event.target.type === 'range'
        ? Number(event.target.value)
        : event.target.value;
    setDesign((current) => ({ ...current, [field]: value }));
  };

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

    if (file.size > 2 * 1024 * 1024) {
      setBackgroundError('Choose an image smaller than 2 MB to save it in this browser.');
      return;
    }

    setBackgroundError('');
    const reader = new FileReader();
    reader.onerror = () => setBackgroundError('Could not read the selected background image.');
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setBackgroundError('Could not read the selected background image.');
        return;
      }
      setBackgroundImage(reader.result);
      setDesign((current) => ({ ...current, backgroundMode: 'image' }));
    };
    reader.readAsDataURL(file);
  };

  const resetBackgroundImage = () => {
    setBackgroundImage('');
    setBackgroundError('');
    setDesign((current) => ({ ...current, backgroundMode: 'original' }));
    if (backgroundInputRef.current) backgroundInputRef.current.value = '';
  };

  const resetDesign = () => {
    setDesign({ ...defaultDesign });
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
        const savedBatch = completedBatches.find(
          (batch) => batch._id === savedCustomizationRef.current.selectedBatchId,
        );
        const batch = savedBatch || completedBatches[0];
        setSelectedBatchId(batch._id);
        setLabel(getBatchLabel(batch));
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
                              {getBatchOptionName(batch) || 'Untitled batch'}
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
            <section className="preview-panel" aria-labelledby="preview-title">
              <div className="section-heading preview-heading">
                <div>
                  <span className="section-index">01 — THE FINISH</span>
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
                  Best fit: 3:1 landscape (2250 × 750 px for sharp printing). Images up to 2 MB save in this browser.
                </p>
                {backgroundError && (
                  <p className="form-message form-error background-upload-error" role="alert">
                    {backgroundError}
                  </p>
                )}
                {persistenceError && (
                  <p className="form-message form-error" role="alert">{persistenceError}</p>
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
                  <LabelArtwork label={label} backgroundImage={backgroundImage} design={design} />
                </button>
                <div className="stage-caption">
                  <span><span className="caption-dot" /> PREVIEW UPDATES WITH YOUR BATCH</span>
                  <span>READY TO PRINT <Printer size={12} /></span>
                </div>
              </div>
              <details className="appearance-settings">
                <summary>Label appearance and visibility</summary>
                <div className="appearance-settings-content">
                  <div className="appearance-settings-heading">
                    <p>Batch values stay read-only. Adjust how they appear on the label.</p>
                    <button className="button button-quiet" type="button" onClick={resetDesign}>
                      Reset appearance
                    </button>
                  </div>
                  <fieldset className="appearance-group">
                    <legend>Style</legend>
                    <div className="appearance-grid">
                      <label className="appearance-field">
                        <span>Background</span>
                        <select
                          aria-label="Background style"
                          value={design.backgroundMode}
                          onChange={updateDesignField('backgroundMode')}
                        >
                          <option value="original">Original label</option>
                          <option value="color">Solid color</option>
                          <option value="image" disabled={!backgroundImage}>Uploaded image</option>
                        </select>
                      </label>
                      <label className="appearance-field">
                        <span>Background color</span>
                        <input
                          aria-label="Background color"
                          type="color"
                          value={design.backgroundColor}
                          disabled={design.backgroundMode !== 'color'}
                          onChange={updateDesignField('backgroundColor')}
                        />
                      </label>
                      <label className="appearance-field">
                        <span>Title color</span>
                        <input
                          aria-label="Title color"
                          type="color"
                          value={design.titleColor}
                          onChange={updateDesignField('titleColor')}
                        />
                      </label>
                      <label className="appearance-field">
                        <span>Text color</span>
                        <input
                          aria-label="Text color"
                          type="color"
                          value={design.textColor}
                          onChange={updateDesignField('textColor')}
                        />
                      </label>
                      <label className="appearance-field">
                        <span>Panel color</span>
                        <input
                          aria-label="Panel color"
                          type="color"
                          value={design.panelColor}
                          onChange={updateDesignField('panelColor')}
                        />
                      </label>
                      <label className="appearance-field">
                        <span>Panel text color</span>
                        <input
                          aria-label="Panel text color"
                          type="color"
                          value={design.panelTextColor}
                          onChange={updateDesignField('panelTextColor')}
                        />
                      </label>
                      <label className="appearance-field">
                        <span>Heading font</span>
                        <select
                          aria-label="Heading font"
                          value={design.titleFont}
                          onChange={updateDesignField('titleFont')}
                        >
                          {fontOptions.map(({ label: fontLabel, value }) => (
                            <option key={value} value={value}>{fontLabel}</option>
                          ))}
                        </select>
                      </label>
                      <label className="appearance-field">
                        <span>Body font</span>
                        <select
                          aria-label="Body font"
                          value={design.bodyFont}
                          onChange={updateDesignField('bodyFont')}
                        >
                          {fontOptions.map(({ label: fontLabel, value }) => (
                            <option key={value} value={value}>{fontLabel}</option>
                          ))}
                        </select>
                      </label>
                      <label className="appearance-field appearance-field-range">
                        <span>Heading size ({design.titleSize}%)</span>
                        <input
                          aria-label="Heading size"
                          type="range"
                          min="60"
                          max="140"
                          step="5"
                          value={design.titleSize}
                          onChange={updateDesignField('titleSize')}
                        />
                      </label>
                      <label className="appearance-field appearance-field-range">
                        <span>Heading vertical position ({design.titleOffset}%)</span>
                        <input
                          aria-label="Heading vertical position"
                          type="range"
                          min="-15"
                          max="15"
                          step="1"
                          value={design.titleOffset}
                          onChange={updateDesignField('titleOffset')}
                        />
                      </label>
                      <label className="appearance-field">
                        <span>Heading alignment</span>
                        <select
                          aria-label="Heading alignment"
                          value={design.titleAlignment}
                          onChange={updateDesignField('titleAlignment')}
                        >
                          <option value="left">Left</option>
                          <option value="center">Center</option>
                          <option value="right">Right</option>
                        </select>
                      </label>
                    </div>
                  </fieldset>
                  <fieldset className="appearance-group">
                    <legend>Show on label</legend>
                    <div className="appearance-toggles">
                      {[
                        ['showName', 'Show beer name'],
                        ['showStyle', 'Show style'],
                        ['showMalts', 'Show malts'],
                        ['showHops', 'Show hops'],
                        ['showWater', 'Show water profile'],
                        ['showGravity', 'Show gravity'],
                        ['showYeast', 'Show yeast'],
                        ['showAbv', 'Show ABV'],
                        ['showDate', 'Show completion date'],
                      ].map(([field, text]) => (
                        <label className="appearance-toggle" key={field}>
                          <input
                            type="checkbox"
                            checked={design[field]}
                            onChange={updateDesignField(field)}
                          />
                          <span>{text}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <p className="appearance-settings-note">
                    Appearance and visibility settings save in this browser. Brewfather credentials are never saved here.
                  </p>
                </div>
              </details>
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
            <LabelArtwork label={label} backgroundImage={backgroundImage} design={design} />
          </div>
        </div>
      )}
      <div className="print-sheet" aria-hidden="true">
        {Array.from({ length: 3 }, (_, index) => (
          <LabelArtwork key={index} label={label} backgroundImage={backgroundImage} design={design} />
        ))}
      </div>
    </div>
  );
}

export default App;
