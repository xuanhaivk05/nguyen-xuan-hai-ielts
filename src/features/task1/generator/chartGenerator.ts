import {
  SOURCE_NOTE_LITERAL,
  Task1PromptItemSchema,
  type ChartSeries,
  type ChartVisualData,
  type LineDashStyle,
  type SeriesPattern,
  type TableVisualData,
  type Task1PromptItem,
  type Task1Type,
  type Task1VisualData,
} from '@/types/contracts';

export type GeneratableTask1Type =
  'line_graph' | 'bar_chart' | 'pie_chart' | 'table' | 'mixed_charts';

export function isGeneratableTask1Type(type: Task1Type): type is GeneratableTask1Type {
  return (
    type === 'line_graph' ||
    type === 'bar_chart' ||
    type === 'pie_chart' ||
    type === 'table' ||
    type === 'mixed_charts'
  );
}

type TrendArchetype = 'rise' | 'fall' | 'fluctuation' | 'plateau' | 'crossover';

interface GeneratorSubjectSpec {
  key: string;
  topicTitle: string;
  nounPhrase: string;
  unit: string;
  secondaryMetric?: { label: string; unit: string; min: number; max: number };
  minVal: number;
  maxVal: number;
  decimals: 0 | 1;
  categories: string[];
  places: string[];
}

export const GENERATOR_SUBJECTS: readonly GeneratorSubjectSpec[] = [
  {
    key: 'grid-renewables',
    topicTitle: 'Electricity Generation by Renewable Source',
    nounPhrase: 'the amount of electricity generated from renewable sources',
    unit: 'terawatt-hours (TWh)',
    secondaryMetric: {
      label: 'Grid storage capacity',
      unit: 'gigawatt-hours (GWh)',
      min: 12,
      max: 85,
    },
    minVal: 18,
    maxVal: 165,
    decimals: 1,
    categories: ['Onshore wind', 'Utility solar', 'Hydroelectric', 'Biomass', 'Geothermal'],
    places: ['Norway', 'Spain', 'Vietnam', 'Chile', 'Australia'],
  },
  {
    key: 'urban-commute',
    topicTitle: 'Daily Commuter Modal Split',
    nounPhrase: 'daily passenger journeys by transport mode',
    unit: 'thousand journeys per day',
    secondaryMetric: { label: 'Average commute duration', unit: 'minutes', min: 24, max: 48 },
    minVal: 35,
    maxVal: 420,
    decimals: 0,
    categories: ['Metro rail', 'Electric bus', 'Private car', 'Cycling', 'Light tram'],
    places: ['osaka', 'Vienna', 'Melbourne', 'Toronto', 'Seoul'].map(
      (c) => c.charAt(0).toUpperCase() + c.slice(1),
    ),
  },
  {
    key: 'household-water',
    topicTitle: 'Residential Water Consumption by End Use',
    nounPhrase: 'average household water consumption across domestic activities',
    unit: 'litres per person per day',
    secondaryMetric: {
      label: 'Recycled greywater share',
      unit: '% of total supply',
      min: 6,
      max: 34,
    },
    minVal: 14,
    maxVal: 95,
    decimals: 1,
    categories: [
      'Bathing & hygiene',
      'Laundry',
      'Kitchen & drinking',
      'Garden irrigation',
      'Cleaning',
    ],
    places: ['Singapore', 'Denmark', 'Portugal', 'Morocco', 'New Zealand'],
  },
  {
    key: 'uni-enrolment',
    topicTitle: 'Postgraduate Enrolment by Discipline',
    nounPhrase: 'postgraduate university enrolments across academic fields',
    unit: 'thousand students',
    secondaryMetric: {
      label: 'International student share',
      unit: '% of cohort',
      min: 14,
      max: 42,
    },
    minVal: 22,
    maxVal: 190,
    decimals: 1,
    categories: [
      'Data & computing',
      'Health sciences',
      'Engineering',
      'Business studies',
      'Humanities',
    ],
    places: ['Canada', 'Germany', 'Netherlands', 'Japan', 'Ireland'],
  },
  {
    key: 'freight-tonnage',
    topicTitle: 'Domestic Freight Transport Volume',
    nounPhrase: 'domestic freight volume moved by transport corridor',
    unit: 'million tonne-kilometres',
    secondaryMetric: {
      label: 'Logistics carbon intensity',
      unit: 'g CO2 per t-km',
      min: 28,
      max: 92,
    },
    minVal: 40,
    maxVal: 340,
    decimals: 0,
    categories: ['Heavy rail', 'Road haulage', 'Coastal shipping', 'Inland waterways', 'Air cargo'],
    places: ['Poland', 'Sweden', 'Malaysia', 'Brazil', 'South Korea'],
  },
  {
    key: 'household-spending',
    topicTitle: 'Household Monthly Budget Allocation',
    nounPhrase: 'average monthly household expenditure by category',
    unit: 'US dollars (constant prices)',
    secondaryMetric: {
      label: 'Household savings rate',
      unit: '% of disposable income',
      min: 5,
      max: 22,
    },
    minVal: 110,
    maxVal: 980,
    decimals: 0,
    categories: [
      'Housing & utilities',
      'Food & groceries',
      'Transport',
      'Healthcare',
      'Recreation',
    ],
    places: ['Auckland', 'Dublin', 'Helsinki', 'Busan', 'Lisbon'],
  },
  {
    key: 'library-borrowing',
    topicTitle: 'Public Library Loans by Format',
    nounPhrase: 'annual public library loans across media formats',
    unit: 'thousand loans',
    secondaryMetric: {
      label: 'Active registered members',
      unit: 'thousand residents',
      min: 45,
      max: 210,
    },
    minVal: 25,
    maxVal: 310,
    decimals: 0,
    categories: ['Print fiction', 'Print non-fiction', 'E-books', 'Audiobooks', 'Children’s books'],
    places: ['Edinburgh', 'Ottawa', 'Adelaide', 'Gothenburg', 'Wellington'],
  },
  {
    key: 'ev-charging',
    topicTitle: 'Public Electric Vehicle Charging Installations',
    nounPhrase: 'installed public electric vehicle charging points by charger class',
    unit: 'thousand charging ports',
    secondaryMetric: {
      label: 'EV share of new car sales',
      unit: '% of registrations',
      min: 8,
      max: 68,
    },
    minVal: 8,
    maxVal: 145,
    decimals: 1,
    categories: [
      'Ultra-rapid highway',
      'Urban fast DC',
      'Workplace AC',
      'Residential kerbside',
      'Transit hub',
    ],
    places: ['Belgium', 'Finland', 'France', 'United Kingdom', 'China'],
  },
  {
    key: 'hospital-admissions',
    topicTitle: 'Outpatient Clinic Consultations by Delivery Channel',
    nounPhrase: 'outpatient medical consultations by delivery channel',
    unit: 'thousand appointments',
    secondaryMetric: { label: 'Median waiting time', unit: 'days', min: 4, max: 21 },
    minVal: 30,
    maxVal: 280,
    decimals: 0,
    categories: [
      'In-person hospital',
      'Community clinic',
      'Video telemedicine',
      'Nurse practitioner',
      'Mobile unit',
    ],
    places: ['Ontario', 'Scotland', 'Victoria', 'Bavaria', 'Catalonia'],
  },
  {
    key: 'agri-yields',
    topicTitle: 'Cereal and Legume Crop Yields',
    nounPhrase: 'average agricultural yield per hectare for staple crops',
    unit: 'tonnes per hectare',
    secondaryMetric: {
      label: 'Drip-irrigated farmland',
      unit: '% of arable area',
      min: 12,
      max: 58,
    },
    minVal: 2.1,
    maxVal: 9.4,
    decimals: 1,
    categories: ['Winter wheat', 'Maize', 'Barley', 'Soybeans', 'Paddy rice'],
    places: ['France', 'Argentina', 'Hungary', 'Thailand', 'Ukraine'],
  },
  {
    key: 'recycling-streams',
    topicTitle: 'Municipal Solid Waste Recovery by Material',
    nounPhrase: 'municipal waste diverted from landfill by material stream',
    unit: 'thousand tonnes',
    secondaryMetric: {
      label: 'Overall municipal recovery rate',
      unit: '% of total waste',
      min: 28,
      max: 69,
    },
    minVal: 20,
    maxVal: 240,
    decimals: 0,
    categories: [
      'Paper & card',
      'Food & organics',
      'Glass cullet',
      'Rigid plastics',
      'Scrap metals',
    ],
    places: ['Zurich', 'Ljubljana', 'Taipei', 'Vancouver', 'Copenhagen'],
  },
  {
    key: 'remote-work',
    topicTitle: 'Workforce Arrangement by Sector',
    nounPhrase: 'employees working remotely or in hybrid schedules across industries',
    unit: '% of sector workforce',
    secondaryMetric: {
      label: 'Office floor vacancy rate',
      unit: '% of commercial stock',
      min: 6,
      max: 24,
    },
    minVal: 9,
    maxVal: 68,
    decimals: 1,
    categories: [
      'Software & IT',
      'Financial services',
      'Legal & consulting',
      'Higher education',
      'Manufacturing',
    ],
    places: ['Estonia', 'Sweden', 'Ireland', 'Australia', 'Japan'],
  },
  {
    key: 'desal-supply',
    topicTitle: 'Potable Water Production by Source',
    nounPhrase: 'municipal drinking water supplied from different sources',
    unit: 'million cubic metres',
    secondaryMetric: {
      label: 'Distribution leakage rate',
      unit: '% of network volume',
      min: 5,
      max: 19,
    },
    minVal: 18,
    maxVal: 210,
    decimals: 1,
    categories: [
      'Surface reservoirs',
      'Groundwater aquifers',
      'Seawater desalination',
      'Treated reuse',
      'River intake',
    ],
    places: ['Perth', 'Tel Aviv', 'Chennai', 'Valparaíso', 'Alicante'],
  },
  {
    key: 'museum-visitors',
    topicTitle: 'Cultural Venue Attendance by Institution Type',
    nounPhrase: 'annual attendance across public cultural institutions',
    unit: 'thousand visitors',
    secondaryMetric: { label: 'Youth concession share', unit: '% of tickets', min: 18, max: 44 },
    minVal: 45,
    maxVal: 520,
    decimals: 0,
    categories: [
      'Science museums',
      'Art galleries',
      'Heritage parks',
      'Natural history',
      'Maritime centres',
    ],
    places: ['Madrid', 'Amsterdam', 'Prague', 'Montreal', 'Kyoto'],
  },
  {
    key: 'broadband-access',
    topicTitle: 'Fixed Broadband Subscriptions by Technology',
    nounPhrase: 'household broadband connections by access technology',
    unit: 'thousand subscriptions',
    secondaryMetric: { label: 'Median download speed', unit: 'Mbps', min: 55, max: 380 },
    minVal: 20,
    maxVal: 460,
    decimals: 0,
    categories: [
      'Full fibre (FTTH)',
      'Coaxial cable',
      'Fixed wireless 5G',
      'Copper DSL',
      'Low-orbit satellite',
    ],
    places: ['Romania', 'Portugal', 'Chile', 'New Zealand', 'Poland'],
  },
  {
    key: 'industrial-energy',
    topicTitle: 'Manufacturing Energy Consumption by Fuel',
    nounPhrase: 'industrial energy demand across fuel types',
    unit: 'petajoules (PJ)',
    secondaryMetric: {
      label: 'Electrification share',
      unit: '% of process heat',
      min: 15,
      max: 52,
    },
    minVal: 24,
    maxVal: 195,
    decimals: 1,
    categories: [
      'Grid electricity',
      'Natural gas',
      'Industrial bioenergy',
      'District steam',
      'Refined oil',
    ],
    places: ['Austria', 'Czechia', 'Finland', 'Turkey', 'Mexico'],
  },
  {
    key: 'protein-intake',
    topicTitle: 'Per-Capita Dietary Protein Supply',
    nounPhrase: 'average daily dietary protein intake by food group',
    unit: 'grams per person per day',
    secondaryMetric: {
      label: 'Plant-derived protein share',
      unit: '% of total protein',
      min: 32,
      max: 64,
    },
    minVal: 6.5,
    maxVal: 36.0,
    decimals: 1,
    categories: ['Poultry', 'Seafood', 'Dairy products', 'Pulses & soy', 'Grains & nuts'],
    places: ['Greece', 'South Korea', 'Brazil', 'Indonesia', 'Italy'],
  },
  {
    key: 'pharma-rd',
    topicTitle: 'Biomedical R&D Expenditure by Research Area',
    nounPhrase: 'annual biomedical research funding across therapeutic areas',
    unit: 'million euros',
    secondaryMetric: {
      label: 'Clinical trials registered',
      unit: 'trials per year',
      min: 45,
      max: 230,
    },
    minVal: 35,
    maxVal: 390,
    decimals: 0,
    categories: [
      'Oncology',
      'Infectious disease',
      'Neurology',
      'Cardiovascular',
      'Metabolic health',
    ],
    places: ['Switzerland', 'Belgium', 'Denmark', 'Singapore', 'Boston'],
  },
  {
    key: 'tourism-nights',
    topicTitle: 'Overnight Accommodation Stays by Lodging Type',
    nounPhrase: 'visitor overnight stays across accommodation categories',
    unit: 'thousand guest nights',
    secondaryMetric: { label: 'Average length of stay', unit: 'nights', min: 2.2, max: 6.4 },
    minVal: 55,
    maxVal: 610,
    decimals: 0,
    categories: [
      'City hotels',
      'Serviced apartments',
      'Boutique guesthouses',
      'Eco-lodges',
      'Youth hostels',
    ],
    places: ['Croatia', 'Portugal', 'Vietnam', 'Greece', 'Scotland'],
  },
  {
    key: 'port-containers',
    topicTitle: 'Container Port Throughput by Cargo Category',
    nounPhrase: 'maritime container volume handled across cargo classes',
    unit: 'thousand TEUs',
    secondaryMetric: { label: 'Average vessel turnaround', unit: 'hours', min: 14, max: 38 },
    minVal: 60,
    maxVal: 540,
    decimals: 0,
    categories: [
      'Machinery & parts',
      'Consumer electronics',
      'Refrigerated food',
      'Textiles',
      'Chemicals',
    ],
    places: ['Rotterdam', 'Busan', 'Valencia', 'Colombo', 'Gdansk'],
  },
  {
    key: 'adult-training',
    topicTitle: 'Adult Vocational Training Participation',
    nounPhrase: 'working-age adults enrolled in continuing skill programmes',
    unit: 'thousand learners',
    secondaryMetric: { label: 'Employer-sponsored share', unit: '% of courses', min: 35, max: 76 },
    minVal: 18,
    maxVal: 175,
    decimals: 1,
    categories: [
      'Cloud & cybersecurity',
      'Green construction',
      'Healthcare support',
      'Industrial robotics',
      'Applied languages',
    ],
    places: ['Denmark', 'Singapore', 'Germany', 'Ireland', 'Canada'],
  },
  {
    key: 'battery-minerals',
    topicTitle: 'Refined Battery Material Output',
    nounPhrase: 'annual production of refined battery-grade materials',
    unit: 'thousand metric tonnes',
    secondaryMetric: {
      label: 'Recycled feedstock ratio',
      unit: '% of total input',
      min: 7,
      max: 31,
    },
    minVal: 12,
    maxVal: 185,
    decimals: 1,
    categories: [
      'Lithium carbonate',
      'Battery nickel',
      'Synthetic graphite',
      'Manganese sulphate',
      'Recycled black mass',
    ],
    places: ['Chile', 'Indonesia', 'Finland', 'Australia', 'Morocco'],
  },
  {
    key: 'urban-canopy',
    topicTitle: 'Municipal Green Infrastructure Coverage',
    nounPhrase: 'public land dedicated to urban green infrastructure',
    unit: 'hectares',
    secondaryMetric: {
      label: 'Summer heat-island reduction',
      unit: '°C cooling effect',
      min: 0.8,
      max: 3.4,
    },
    minVal: 45,
    maxVal: 420,
    decimals: 0,
    categories: [
      'Woodland parks',
      'Riparian corridors',
      'Street tree avenues',
      'Green roofs',
      'Community allotments',
    ],
    places: ['Oslo', 'Frankfurt', 'Melbourne', 'Montreal', 'Ljubljana'],
  },
  {
    key: 'rail-punctuality',
    topicTitle: 'Passenger Rail Service Volume by Line Class',
    nounPhrase: 'annual passenger journeys across rail network tiers',
    unit: 'million passenger trips',
    secondaryMetric: {
      label: 'On-time arrival rate',
      unit: '% within 5 minutes',
      min: 78,
      max: 97,
    },
    minVal: 14,
    maxVal: 260,
    decimals: 1,
    categories: [
      'High-speed intercity',
      'Suburban commuter',
      'Regional express',
      'Airport link',
      'Cross-border rail',
    ],
    places: ['Switzerland', 'Spain', 'Japan', 'Austria', 'Sweden'],
  },
  {
    key: 'payment-methods',
    topicTitle: 'Retail Point-of-Sale Transactions by Method',
    nounPhrase: 'in-store retail transactions completed by payment instrument',
    unit: 'million transactions',
    secondaryMetric: { label: 'Average transaction value', unit: 'US dollars', min: 18, max: 62 },
    minVal: 30,
    maxVal: 490,
    decimals: 0,
    categories: [
      'Mobile wallet NFC',
      'Contactless card',
      'Chip & PIN card',
      'Instant QR transfer',
      'Cash notes & coin',
    ],
    places: ['Sweden', 'Thailand', 'Netherlands', 'United Kingdom', 'Brazil'],
  },
  {
    key: 'aquaculture-output',
    topicTitle: 'Sustainable Aquaculture Harvest by Species Group',
    nounPhrase: 'farmed seafood output across aquaculture categories',
    unit: 'thousand tonnes',
    secondaryMetric: {
      label: 'Certified low-impact feed use',
      unit: '% of farms',
      min: 25,
      max: 78,
    },
    minVal: 16,
    maxVal: 230,
    decimals: 1,
    categories: [
      'Finfish cages',
      'Bivalve shellfish',
      'Kelp & seaweed',
      'Inland recirculating',
      'Brackish crustaceans',
    ],
    places: ['Norway', 'Chile', 'Vietnam', 'Scotland', 'Tasmania'],
  },
];

const PATTERNS: readonly SeriesPattern[] = [
  'solid_black',
  'diagonal_hatch',
  'dots',
  'cross_hatch',
  'horizontal_stripe',
  'solid_mid_grey',
];

const DASH_STYLES: readonly LineDashStyle[] = ['solid', 'dashed', 'dotted', 'dash_dot'];

function hashSeed(seed: string | number): number {
  const str = String(seed);
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createMulberry32(seed: string | number): () => number {
  let a = hashSeed(seed) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundTo(val: number, decimals: 0 | 1): number {
  const factor = decimals === 1 ? 10 : 1;
  return Math.round(val * factor) / factor;
}

function generateSeriesTrajectory(
  count: number,
  minVal: number,
  maxVal: number,
  decimals: 0 | 1,
  archetype: TrendArchetype,
  rng: () => number,
): number[] {
  const span = maxVal - minVal;
  const values: number[] = [];

  let start = minVal + span * (0.2 + rng() * 0.55);
  if (archetype === 'rise') start = minVal + span * (0.12 + rng() * 0.28);
  if (archetype === 'fall') start = minVal + span * (0.62 + rng() * 0.28);
  if (archetype === 'crossover') start = minVal + span * (0.18 + rng() * 0.2);

  let current = start;
  const totalDelta =
    archetype === 'rise'
      ? span * (0.32 + rng() * 0.28)
      : archetype === 'fall'
        ? -span * (0.3 + rng() * 0.25)
        : archetype === 'crossover'
          ? span * (0.45 + rng() * 0.22)
          : 0;

  for (let i = 0; i < count; i += 1) {
    if (i > 0) {
      const stepBase = totalDelta / Math.max(1, count - 1);
      const wave =
        archetype === 'fluctuation'
          ? (i % 2 === 0 ? 1 : -1) * span * (0.08 + rng() * 0.08)
          : archetype === 'plateau'
            ? i === 1
              ? span * 0.14
              : (rng() - 0.5) * span * 0.03
            : (rng() - 0.5) * span * 0.07;

      current = Math.min(maxVal, Math.max(minVal * 0.65, current + stepBase + wave));
    }
    values.push(Math.max(decimals === 1 ? 0.5 : 1, roundTo(current, decimals)));
  }

  return values;
}

function normalizePieShares(rawWeights: number[], decimals: 0 | 1 = 0): number[] {
  const positive = rawWeights.map((w) => Math.max(4, w));
  const sum = positive.reduce((acc, v) => acc + v, 0);
  const factor = decimals === 1 ? 10 : 1;
  const targetUnits = 100 * factor;

  const scaled = positive.map((w) => Math.max(factor, Math.round((w / sum) * targetUnits)));
  const currentSum = scaled.reduce((acc, v) => acc + v, 0);
  const diff = targetUnits - currentSum;

  let largestIdx = 0;
  for (let i = 1; i < scaled.length; i += 1) {
    if (scaled[i]! > scaled[largestIdx]!) largestIdx = i;
  }
  scaled[largestIdx] = Math.max(factor, scaled[largestIdx]! + diff);

  return scaled.map((v) => v / factor);
}

/**
 * Deterministically computes ground-truth numerical facts (highest, lowest, biggest net change,
 * series crossovers, overall trends, and totals) from any Chart or Table visual so the IELTS grader
 * verifies the candidate's essay against exact numbers rather than guesses.
 */
export function computeVisualFacts(visual: Task1VisualData): string[] {
  if (visual.kind === 'line' || visual.kind === 'bar' || visual.kind === 'mixed') {
    return computeChartFacts(visual);
  }
  if (visual.kind === 'pie') {
    return computePieFacts(visual);
  }
  if (visual.kind === 'table') {
    return computeTableFacts(visual);
  }
  return [];
}

function computeChartFacts(visual: ChartVisualData): string[] {
  const notes: string[] = [];
  const { labels, series, unit, secondaryUnit } = visual;

  let globalMax = { label: '', period: '', val: -Infinity, unitStr: unit };
  let globalMin = { label: '', period: '', val: Infinity, unitStr: unit };
  let biggestChange = { label: '', delta: 0, start: 0, end: 0, unitStr: unit };

  const primarySeries = series.filter((s) => s.yAxisID !== 'y1');
  const activePool = primarySeries.length > 0 ? primarySeries : series;

  for (const s of activePool) {
    const sUnit = s.yAxisID === 'y1' && secondaryUnit ? secondaryUnit : unit;
    s.data.forEach((val, idx) => {
      const period = labels[idx] ?? `Point ${idx + 1}`;
      if (val > globalMax.val) {
        globalMax = { label: s.label, period, val, unitStr: sUnit };
      }
      if (val < globalMin.val) {
        globalMin = { label: s.label, period, val, unitStr: sUnit };
      }
    });

    if (s.data.length >= 2) {
      const start = s.data[0]!;
      const end = s.data[s.data.length - 1]!;
      const delta = Number((end - start).toFixed(2));
      if (Math.abs(delta) > Math.abs(biggestChange.delta)) {
        biggestChange = { label: s.label, delta, start, end, unitStr: sUnit };
      }
    }
  }

  notes.push(
    `Highest recorded primary figure: ${globalMax.label} at ${globalMax.val} ${globalMax.unitStr} in ${globalMax.period}; lowest figure: ${globalMin.label} at ${globalMin.val} ${globalMin.unitStr} in ${globalMin.period}.`,
  );

  if (biggestChange.label) {
    const direction = biggestChange.delta >= 0 ? 'increased' : 'declined';
    notes.push(
      `Largest overall shift: ${biggestChange.label} ${direction} by ${Math.abs(biggestChange.delta)} ${biggestChange.unitStr} (from ${biggestChange.start} in ${labels[0]} to ${biggestChange.end} in ${labels[labels.length - 1]}).`,
    );
  }

  // Detect crossovers on primary axis
  for (let i = 0; i < activePool.length; i += 1) {
    for (let j = i + 1; j < activePool.length; j += 1) {
      const a = activePool[i]!;
      const b = activePool[j]!;
      for (let k = 1; k < labels.length; k += 1) {
        const prevDiff = (a.data[k - 1] ?? 0) - (b.data[k - 1] ?? 0);
        const currDiff = (a.data[k] ?? 0) - (b.data[k] ?? 0);
        if ((prevDiff < 0 && currDiff > 0) || (prevDiff > 0 && currDiff < 0)) {
          const overtaker = currDiff > 0 ? a.label : b.label;
          const overtaken = currDiff > 0 ? b.label : a.label;
          notes.push(
            `Crossover: ${overtaker} overtook ${overtaken} between ${labels[k - 1]} and ${labels[k]}.`,
          );
          break;
        }
      }
    }
  }

  const secondarySeries = series.filter((s) => s.yAxisID === 'y1');
  if (secondarySeries.length > 0) {
    const sec = secondarySeries[0]!;
    const sStart = sec.data[0]!;
    const sEnd = sec.data[sec.data.length - 1]!;
    notes.push(
      `Secondary line (${sec.label}, ${secondaryUnit ?? unit}): moved from ${sStart} in ${labels[0]} to ${sEnd} in ${labels[labels.length - 1]}.`,
    );
  } else {
    const trajectories = activePool.map((s) => {
      const diff = (s.data[s.data.length - 1] ?? 0) - (s.data[0] ?? 0);
      const dir = Math.abs(diff) < 1.5 ? 'remained relatively stable' : diff > 0 ? 'rose' : 'fell';
      return `${s.label} ${dir} (${s.data[0]} → ${s.data[s.data.length - 1]})`;
    });
    notes.push(
      `Overall trajectories across ${labels[0]}–${labels[labels.length - 1]}: ${trajectories.join('; ')}.`,
    );
  }

  return notes;
}

function computePieFacts(visual: ChartVisualData): string[] {
  const notes: string[] = [];
  const { labels, series } = visual;

  for (const s of series) {
    const total = Number(s.data.reduce((acc, v) => acc + v, 0).toFixed(1));
    let maxIdx = 0;
    let minIdx = 0;
    s.data.forEach((v, idx) => {
      if (v > (s.data[maxIdx] ?? 0)) maxIdx = idx;
      if (v < (s.data[minIdx] ?? Infinity)) minIdx = idx;
    });
    notes.push(
      `${s.label}: total ${total}%, led by ${labels[maxIdx]} (${s.data[maxIdx]}%) while ${labels[minIdx]} accounted for the smallest share (${s.data[minIdx]}%).`,
    );
  }

  if (series.length >= 2) {
    const first = series[0]!;
    const last = series[series.length - 1]!;
    let biggestShiftIdx = 0;
    let biggestDelta = 0;
    labels.forEach((_, idx) => {
      const delta = Number(((last.data[idx] ?? 0) - (first.data[idx] ?? 0)).toFixed(1));
      if (Math.abs(delta) > Math.abs(biggestDelta)) {
        biggestDelta = delta;
        biggestShiftIdx = idx;
      }
    });
    notes.push(
      `Biggest proportional shift between ${first.label} and ${last.label}: ${labels[biggestShiftIdx]} changed by ${biggestDelta > 0 ? '+' : ''}${biggestDelta} percentage points (${first.data[biggestShiftIdx]}% → ${last.data[biggestShiftIdx]}%).`,
    );
  }

  return notes;
}

function computeTableFacts(visual: TableVisualData): string[] {
  const notes: string[] = [];
  const { headers, rows, unit } = visual;
  const unitSuffix = unit ? ` ${unit}` : '';

  let maxCell = { rowLabel: '', colLabel: '', val: -Infinity };
  let minCell = { rowLabel: '', colLabel: '', val: Infinity };
  const rowTotals: { rowLabel: string; sum: number }[] = [];

  for (const row of rows) {
    const rowLabel = String(row[0] ?? '');
    let sum = 0;
    for (let c = 1; c < row.length; c += 1) {
      const cell = row[c];
      const num = typeof cell === 'number' ? cell : Number(String(cell).replace(/[^0-9.-]/g, ''));
      if (!Number.isNaN(num)) {
        sum += num;
        const colLabel = headers[c] ?? `Column ${c}`;
        if (num > maxCell.val) maxCell = { rowLabel, colLabel, val: num };
        if (num < minCell.val) minCell = { rowLabel, colLabel, val: num };
      }
    }
    rowTotals.push({ rowLabel, sum: Number(sum.toFixed(1)) });
  }

  notes.push(
    `Highest table value: ${maxCell.rowLabel} (${maxCell.colLabel}) at ${maxCell.val}${unitSuffix}; lowest value: ${minCell.rowLabel} (${minCell.colLabel}) at ${minCell.val}${unitSuffix}.`,
  );

  if (rowTotals.length >= 2) {
    const sorted = [...rowTotals].sort((a, b) => b.sum - a.sum);
    notes.push(
      `Combined row totals: highest overall across columns is ${sorted[0]!.rowLabel} (${sorted[0]!.sum}${unitSuffix}), whereas ${sorted[sorted.length - 1]!.rowLabel} recorded the lowest aggregate (${sorted[sorted.length - 1]!.sum}${unitSuffix}).`,
    );
  }

  return notes;
}

function pickTimeLabels(rng: () => number, count: number): { labels: string[]; spanText: string } {
  const spans = [5, 10, 15, 20, 25, 30] as const;
  const span = spans[Math.floor(rng() * spans.length)]!;
  const endYear = 2024 + Math.floor(rng() * 3); // 2024..2026
  const startYear = endYear - span;
  const labels: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const year = Math.round(startYear + (span * i) / Math.max(1, count - 1));
    labels.push(String(year));
  }
  return { labels, spanText: `between ${labels[0]} and ${labels[labels.length - 1]}` };
}

export function generateTask1Variation(
  type: GeneratableTask1Type,
  seedInput: string | number = Date.now(),
): Task1PromptItem {
  const cleanSeed =
    String(seedInput)
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 32) || 'seed1';
  const rng = createMulberry32(`${type}:${cleanSeed}`);

  const subject = GENERATOR_SUBJECTS[Math.floor(rng() * GENERATOR_SUBJECTS.length)]!;
  const catCount = 3 + Math.floor(rng() * 3); // 3 to 5 categories
  const chosenCategories = subject.categories.slice(
    0,
    Math.min(catCount, subject.categories.length),
  );
  const chosenPlaces = subject.places.slice(0, Math.min(catCount, subject.places.length));

  const archetypes: TrendArchetype[] = ['rise', 'fall', 'crossover', 'fluctuation', 'plateau'];
  const id = `gen-${type}-${cleanSeed}`;

  if (type === 'line_graph') {
    const pointCount = 5 + Math.floor(rng() * 2); // 5 or 6 time points
    const { labels, spanText } = pickTimeLabels(rng, pointCount);
    const seriesCount = Math.min(4, Math.max(3, chosenCategories.length));
    const series: ChartSeries[] = chosenCategories.slice(0, seriesCount).map((label, idx) => {
      const archetype = archetypes[(idx + Math.floor(rng() * 3)) % archetypes.length]!;
      return {
        label,
        data: generateSeriesTrajectory(
          pointCount,
          subject.minVal,
          subject.maxVal,
          subject.decimals,
          archetype,
          rng,
        ),
        pattern: PATTERNS[idx % PATTERNS.length],
        dashStyle: DASH_STYLES[idx % DASH_STYLES.length],
      };
    });

    const visual: ChartVisualData = {
      kind: 'line',
      title: `${subject.topicTitle} (${labels[0]}–${labels[labels.length - 1]})`,
      unit: subject.unit,
      labels,
      series,
    };

    const item: Task1PromptItem = {
      id,
      type: 'line_graph',
      questionType: 'academic_report',
      title: `${subject.topicTitle} (${labels[0]}–${labels[labels.length - 1]})`,
      prompt: `The line graph below shows ${subject.nounPhrase} (${subject.unit}) across ${seriesCount} categories ${spanText}. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.`,
      visual,
      hiddenExaminerNotes: computeVisualFacts(visual),
      sourceNote: SOURCE_NOTE_LITERAL,
    };
    return Task1PromptItemSchema.parse(item);
  }

  if (type === 'bar_chart') {
    const usePlacesOnX = rng() > 0.45;
    const labels = usePlacesOnX ? chosenPlaces : chosenCategories;
    const seriesLabels = usePlacesOnX ? chosenCategories.slice(0, 3) : ['2014', '2024'];
    const series: ChartSeries[] = seriesLabels.map((label, idx) => ({
      label,
      data: labels.map(() =>
        roundTo(
          subject.minVal + (subject.maxVal - subject.minVal) * (0.15 + rng() * 0.8),
          subject.decimals,
        ),
      ),
      pattern: PATTERNS[idx % PATTERNS.length],
    }));

    const visual: ChartVisualData = {
      kind: 'bar',
      title: `${subject.topicTitle} Comparison`,
      unit: subject.unit,
      labels,
      series,
    };

    const scopePhrase = usePlacesOnX
      ? `in ${labels.length} selected locations across ${seriesLabels.length} categories`
      : `across ${labels.length} categories in ${seriesLabels.join(' and ')}`;

    const item: Task1PromptItem = {
      id,
      type: 'bar_chart',
      questionType: 'academic_report',
      title: visual.title,
      prompt: `The bar chart below compares ${subject.nounPhrase} (${subject.unit}) ${scopePhrase}. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.`,
      visual,
      hiddenExaminerNotes: computeVisualFacts(visual),
      sourceNote: SOURCE_NOTE_LITERAL,
    };
    return Task1PromptItemSchema.parse(item);
  }

  if (type === 'pie_chart') {
    const sliceLabels = subject.categories.slice(0, Math.max(4, catCount));
    const endYear = 2025;
    const startYear = endYear - (10 + Math.floor(rng() * 3) * 5);
    const series: ChartSeries[] = [String(startYear), String(endYear)].map((yr, sIdx) => {
      const weights = sliceLabels.map((_, idx) =>
        sIdx === 0
          ? 15 + rng() * 45 + (idx === 0 ? 25 : 0)
          : 15 + rng() * 45 + (idx === 1 ? 28 : 0),
      );
      return {
        label: yr,
        data: normalizePieShares(weights, 0),
        pattern: PATTERNS[sIdx % PATTERNS.length],
      };
    });

    const visual: ChartVisualData = {
      kind: 'pie',
      title: `Proportional Breakdown: ${subject.topicTitle} (${startYear} vs ${endYear})`,
      unit: '% of total',
      labels: sliceLabels,
      series,
    };

    const item: Task1PromptItem = {
      id,
      type: 'pie_chart',
      questionType: 'academic_report',
      title: visual.title,
      prompt: `The two pie charts below show the percentage breakdown of ${subject.nounPhrase} in ${startYear} and ${endYear}. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.`,
      visual,
      hiddenExaminerNotes: computeVisualFacts(visual),
      sourceNote: SOURCE_NOTE_LITERAL,
    };
    return Task1PromptItemSchema.parse(item);
  }

  if (type === 'mixed_charts') {
    const pointCount = 5;
    const { labels, spanText } = pickTimeLabels(rng, pointCount);
    const sec = subject.secondaryMetric ?? {
      label: 'Efficiency index',
      unit: 'index points',
      min: 40,
      max: 95,
    };

    const barCategories = chosenCategories.slice(0, 2);
    const series: ChartSeries[] = [
      ...barCategories.map((label, idx) => ({
        label,
        chartType: 'bar' as const,
        yAxisID: 'y' as const,
        pattern: PATTERNS[idx % PATTERNS.length],
        data: generateSeriesTrajectory(
          pointCount,
          subject.minVal,
          subject.maxVal,
          subject.decimals,
          idx === 0 ? 'rise' : 'fluctuation',
          rng,
        ),
      })),
      {
        label: sec.label,
        chartType: 'line',
        yAxisID: 'y1',
        dashStyle: 'dashed',
        pattern: 'solid_black',
        data: generateSeriesTrajectory(pointCount, sec.min, sec.max, 1, 'rise', rng),
      },
    ];

    const visual: ChartVisualData = {
      kind: 'mixed',
      title: `${subject.topicTitle} & ${sec.label} (${labels[0]}–${labels[labels.length - 1]})`,
      unit: subject.unit,
      secondaryUnit: sec.unit,
      labels,
      series,
    };

    const item: Task1PromptItem = {
      id,
      type: 'mixed_charts',
      questionType: 'academic_report',
      title: visual.title,
      prompt: `The chart below shows ${subject.nounPhrase} (${subject.unit}) for ${barCategories.join(' and ')}, together with ${sec.label.toLowerCase()} (${sec.unit}) ${spanText}. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.`,
      visual,
      hiddenExaminerNotes: computeVisualFacts(visual),
      sourceNote: SOURCE_NOTE_LITERAL,
    };
    return Task1PromptItemSchema.parse(item);
  }

  // Table
  const colCategories = chosenCategories.slice(0, 4);
  const headers = ['Location', ...colCategories];
  const rows: (string | number)[][] = chosenPlaces.map((place) => [
    place,
    ...colCategories.map(() =>
      roundTo(
        subject.minVal + (subject.maxVal - subject.minVal) * (0.12 + rng() * 0.82),
        subject.decimals,
      ),
    ),
  ]);

  const visual: TableVisualData = {
    kind: 'table',
    title: `${subject.topicTitle} Across ${chosenPlaces.length} Locations`,
    unit: subject.unit,
    headers,
    rows,
  };

  const item: Task1PromptItem = {
    id,
    type: 'table',
    questionType: 'academic_report',
    title: visual.title,
    prompt: `The table below gives data on ${subject.nounPhrase} (${subject.unit}) across ${colCategories.length} categories in ${chosenPlaces.length} locations. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.`,
    visual,
    hiddenExaminerNotes: computeVisualFacts(visual),
    sourceNote: SOURCE_NOTE_LITERAL,
  };
  return Task1PromptItemSchema.parse(item);
}
