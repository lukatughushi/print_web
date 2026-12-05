// Sub-models (3D model ids) the customer can pick per constructor tab; the
// first is the default. Admin can rename them (settings.modelLabels), so the
// labels here are only the names used until admin sets one.
export const SUB_MODELS = {
  tshirt: [
    { id: 'male', label: 'კლასიკური' },
    { id: 'gildan', label: 'GILDAN' },
    { id: 'gildan2', label: 'GILDAN_2' },
    { id: 'gildan_hummer', label: 'GILDAN HUMMER' },
  ],
  polo: [
    { id: 'polo', label: 'კლასიკური' },
    { id: 'polo_long', label: 'გრძელი პოლო' },
  ],
  hoodie: [
    { id: 'hoodie', label: 'კლასიკური' },
    { id: 'gildan_hoodie', label: 'GILDAN' },
  ],
};

// Constructor tab id → its name in admin.
export const SUB_MODEL_TABS = [
  ['tshirt', 'მაისური'],
  ['polo', 'პოლო'],
  ['hoodie', 'ჰუდი ჯიბით'],
];

/**
 * A sub-model's name in a language. names = settings.modelLabels
 * ({ [id]: { ka, en, ru } }); t translates the built-in Georgian name.
 * Returns { text, translated } — translated=false means "run it through t".
 */
export function subModelName(model, names, lang = 'ka') {
  const custom = names?.[model.id];
  if (custom?.ka) {
    if (lang !== 'ka' && custom[lang]) return { text: custom[lang], translated: true };
    return { text: custom.ka, translated: lang === 'ka' };
  }
  return { text: model.label, translated: lang === 'ka' };
}
