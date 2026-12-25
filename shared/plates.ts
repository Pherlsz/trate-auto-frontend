// Classificação visual declarada pelo operador, não inferida da combinação alfanumérica.
export const plateStyles = [
  'mercosul-private', 'mercosul-commercial', 'mercosul-official',
  'mercosul-diplomatic', 'mercosul-special', 'mercosul-collection', 'mercosul-collection-national',
  'legacy-private', 'legacy-rental', 'legacy-learning', 'legacy-official',
  'legacy-diplomatic', 'legacy-special', 'legacy-collection', 'legacy-representation',
] as const;
export type PlateStyle = typeof plateStyles[number];
export const plateStyleLabels: Record<PlateStyle, string> = {
  'mercosul-private': 'Mercosul · particular',
  'mercosul-commercial': 'Mercosul · comercial (aluguel/aprendizagem)',
  'mercosul-official': 'Mercosul · oficial/representação',
  'mercosul-diplomatic': 'Mercosul · diplomático/consular',
  'mercosul-special': 'Mercosul · experiência/fabricante',
  'mercosul-collection': 'Mercosul · coleção (cinza-prata)',
  'mercosul-collection-national': 'Mercosul · coleção original nacional (preta)',
  'legacy-private': 'Antigo · particular (cinza)',
  'legacy-rental': 'Antigo · aluguel (vermelha)',
  'legacy-learning': 'Antigo · aprendizagem (branca/vermelha)',
  'legacy-official': 'Antigo · oficial (branca/preta)',
  'legacy-diplomatic': 'Antigo · diplomático/consular (azul)',
  'legacy-special': 'Antigo · experiência/fabricante (verde)',
  'legacy-collection': 'Antigo · coleção (preta/cinza)',
  'legacy-representation': 'Antigo · representação (preta/dourada)',
};
export const plateStyleGroups = [
  {label:'Padrão Mercosul (PIV)', styles:plateStyles.slice(0,7)},
  {label:'Padrão brasileiro antigo', styles:plateStyles.slice(7)},
];
export function isPlateStyle(value: unknown): value is PlateStyle {
  return typeof value === 'string' && plateStyles.some(style => style === value);
}
export function plateStyleMatches(value: string, style: PlateStyle) {
  const compact = value.toUpperCase().replace(/-/g, '');
  return style.startsWith('mercosul-') ? /^[A-Z]{3}[0-9][A-Z][0-9]{2}$/.test(compact) : /^[A-Z]{3}[0-9]{4}$/.test(compact);
}

