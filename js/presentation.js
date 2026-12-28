/**
 * How each portal is presented on the page: a plain-language line, a preview image, and where it
 * sits on the 3D stage. The canonical facts (URLs, categories, technical summaries) stay in portalData.js.
 *
 * mni:  approximate MNI-152 position in millimetres [x right, y anterior, z superior], illustrative only
 * geo:  position on the relief model of Nepal [east, south] in stage units, from the real coordinates
 * No position means the tool has no single anatomical home, so it is placed on the frame around the head.
 */

export const SUPPORT = Object.freeze({
  coffee: 'https://buymeacoffee.com/PrajwalGhimire',
  repositories: 'https://github.com/prazg?tab=repositories',
  issues: 'https://github.com/prazg/prazg.github.io/issues/new'
});

export const APP_VIEWS = Object.freeze({
  'open-cranio-plan': { plain: 'Plan a cranial trajectory or ventricular drain from a CT with a ruler, then print the sheet for theatre.', mni: [27, 24, 58], place: "Kocher's point" },
  'open-awake-map': { plain: 'Run language and cognitive mapping during awake craniotomy, in 52 languages.', mni: [-52, 18, 16], place: "Broca's area" },
  'open-neurophys': { plain: 'Set up intraoperative monitoring, map the corticospinal tract and rehearse signal changes.', mni: [-38, -26, 60], place: 'Motor cortex, hand area' },
  'open-neuroonc': { plain: 'Tell viable tumour from radiation necrosis, plan radiosurgery dose and grade 5-ALA margins.', mni: [40, 40, 14], place: 'The glioblastoma' },
  'open-skullbase': { plain: 'Plan endonasal and lateral skull-base corridors, flap reach and pituitary aftercare.', mni: [0, 2, -36], place: 'Pituitary fossa' },
  'open-pedineuro': { plain: 'Measure skull shape, score hydrocephalus surgery and follow spina bifida in children.', mni: [0, -64, -36], place: 'Posterior fossa' },
  'open-functional-neuro': { plain: 'Convert deep-brain targets to frame coordinates, and compare stimulation with a lesion.', mni: [-12, -13, -7], place: 'Subthalamic nucleus' },
  'open-neurotrauma-icu': { plain: 'Find the best perfusion pressure after head injury, and print a mould for cranioplasty.', mni: [-30, 52, -12], place: 'Orbitofrontal contusion site' },
  'open-spine-suite': { plain: 'Measure spinal balance on a radiograph, simulate an osteotomy, score trauma and spinal TB.', mni: [0, -46, -68], place: 'Craniocervical junction' },
  'open-neurovascular': { plain: 'Size flow diverters and coils, grade AVMs four ways and model a bypass.', mni: [-42, 2, -16], place: 'Middle cerebral artery' },
  'open-neuroir-stroke': { plain: 'Score an acute stroke CT, route the patient for thrombectomy and match catheters.', mni: [46, -4, 6], place: 'Insula, right MCA territory' },
  'open-neuroscores': { plain: '42 neurosurgical scores in one offline reference, with bundles for on-call.' },
  'slide-to-variant': { plain: 'Move between a virtual slide and its genome for 15 rare and paediatric brain tumours.' },
  'neuro-vus-explorer': { plain: 'Check where and when a gene is expressed in the brain before you call a variant.', mni: [-11, -18, 9], place: 'Thalamus' },
  'neuropath-signout-sim': { plain: 'Practise signing out a brain tumour, with stains, probes, cost and turnaround to weigh up.' },
  'neuroscope-rano': { plain: 'Measure tumour volume and response on MRI in the browser. The scan never leaves your computer.', mni: [28, 8, 42], place: 'Right frontal white matter' },
  'openneuroatlas': { plain: 'A catalogue of open neurosurgery and neuro-oncology data, models, toolkits and challenges, with the gaps mapped.' },
  'cns5-audit': { plain: 'Classify a tumour under WHO CNS5, or audit an imaging AI study for data leakage.' },
  'neurocorridor-3d': { plain: 'Rehearse a stereotactic corridor past 11 critical structures and 10 fibre tracts.', mni: [30, -52, 58], place: 'Superior parietal corridor' },
  '3d-neurosurgical-atlas': { plain: 'Turn, dissect and learn brain and spine anatomy in 3D, step by step through each approach.' },
  'brain-trials-finder': { plain: 'Find brain tumour trials that are recruiting now, and print a sheet to discuss in clinic.' },
  'brain-radiology-fm-portal': { plain: 'Compare and run open foundation models for brain MRI, CT, PET and functional MRI.' },
  'lung-radiology-fm-portal': { plain: 'Compare and run open foundation models for chest CT and X-ray, with datasets and leaderboards.' },
  'histology-fm-portal': { plain: 'Compare and run open foundation models for tissue slides on your own GPU.' },
  'animal-pathology-fm-portal': { plain: 'Open models for mouse, rat and preclinical pathology, matched to your hardware.' },
  'remote-dicom-viewer': { plain: 'Open a DICOM folder, reslice it and measure in the browser, with nothing uploaded.' },
  'gbm-radiogenomics-hub': { plain: 'Explore glioblastoma from scan to transcriptome: habitats, dose, cohorts and benchmarks.', mni: [50, 26, -4], place: 'Beside the glioblastoma' }
});

export const NEPAL_VIEWS = Object.freeze({
  'nepal-living-heritage': { plain: 'Water spouts, monuments, scripts, languages and festivals, recorded where they still live.', ne: 'धरोहर नेपाल', geo: [-0.339, 0.429], place: 'Lumbini', lead: true },
  'nepal-open-observatory': { plain: 'Crops, market prices, monsoon, landslides, birds and butterflies, from the plains to the summit.', ne: 'प्रकृति नेपाल', geo: [0.092, 0.401], place: 'Chitwan', lead: true },
  'nepal-traya': { plain: 'Earthquake, flood and landslide risk across Nepal on one screen.', ne: 'त्राय', geo: [-1.129, -0.099], place: 'Karnali at Chisapani' },
  'nepal-quake-watch': { plain: 'Recent earthquakes, how hard the ground shook, and who and which hospitals were exposed.', geo: [0.24, 0.086], place: 'Gorkha, 2015 epicentre' },
  'nepal-cryosphere-inventory': { plain: '4,480 glaciers and 1,429 glacial lakes, with ice speed and flood records.', geo: [1.113, 0.195], place: 'Sagarmatha (Everest)' },
  'nepal-heritage-catalogue': { plain: 'Nepali objects, manuscripts and archives held in collections abroad.', ne: 'विदेशमा रहेका नेपाली सम्पदा', geo: [-0.068, -0.346], place: 'Lo Manthang, Mustang' },
  'hma-glof-dashboard': { plain: 'Every recorded glacial lake outburst flood in High Mountain Asia, mapped and checked.', geo: [-1.066, -0.84], place: 'Limi valley, Humla' },
  'naamii-grants-radar': { plain: 'Open funding calls and compute grants that researchers in Nepal can apply for.', geo: [0.476, 0.317], place: 'Kathmandu' }
});

/** Short, task-led wording for the six workflow goals. */
export const GOAL_LABELS = Object.freeze({
  'goal-nifti-rano': 'Measure a tumour on MRI',
  'goal-foundation-models': 'Run an open foundation model',
  'goal-surgical-corridors': 'Plan a surgical approach',
  'goal-datasets-benchmarks': 'Find open datasets',
  'goal-cns5-audit': 'Classify a tumour or audit an AI study',
  'goal-clinical-trials': 'Find a recruiting trial'
});

export const RUNTIME_LABELS = Object.freeze({
  'browser-local': 'Runs in your browser',
  'gpu-portal': 'Pairs with your own GPU',
  'registry-web': 'Open registry'
});

/** Research repositories placed on the path from scan to patient. */
export const RESEARCH_PATH = Object.freeze([
  { id: 'scan', title: 'The scan', text: 'A brain MRI, taken before any tissue is.', repos: ['precise-gan'] },
  { id: 'features', title: 'What the pixels hold', text: 'Shape, texture and deep features pulled from the segmented tumour.', repos: ['deep-features-nifti-network-den'] },
  { id: 'immune', title: 'The immune state', text: 'Features matched to gene expression, to predict which immune cells are in the tumour.', repos: ['precise-gbm', 'decipher-gbm'] },
  { id: 'patient', title: 'The person', text: 'What patients say about their symptoms and their care.', repos: ['neuroonc-proms'] }
]);

/** Counts shown in the "open models and data" figure. Totals match ECOSYSTEM_KPIS in portalData.js. */
export const MODEL_FIGURE = Object.freeze({
  models: [
    { label: 'Brain scans', count: 28, app: 'brain-radiology-fm-portal' },
    { label: 'Lung scans', count: 33, app: 'lung-radiology-fm-portal' },
    { label: 'Tissue slides', count: 64, app: 'histology-fm-portal' },
    { label: 'Animal pathology', count: 13, app: 'animal-pathology-fm-portal' }
  ],
  datasets: [
    { label: 'Neuro', count: 30, app: 'openneuroatlas' },
    { label: 'Thoracic', count: 18, app: 'lung-radiology-fm-portal' },
    { label: 'Cancer histology', count: 44, app: 'histology-fm-portal' }
  ]
});

export function previewPath(liveUrl) {
  const slug = liveUrl.replace(/\/$/, '').split('/').pop().toLowerCase();
  return `assets/previews/${slug}.webp`;
}
