/** Classification of standalone recorded expenses, not stock or fiscal accounting. */
export const expenseCategories = ['premises','team','third-party','parts-purchase','workshop-supplies','equipment','taxes-fees','other'] as const;
export type ExpenseCategory = (typeof expenseCategories)[number];

const labels:Record<ExpenseCategory,string>={
  premises:'Aluguel e contas',
  team:'Equipe',
  'third-party':'Serviços de terceiros',
  'parts-purchase':'Compra de peças',
  'workshop-supplies':'Materiais de consumo',
  equipment:'Ferramentas e equipamentos',
  'taxes-fees':'Impostos e taxas',
  other:'Outros',
};

export function normalizeExpenseCategory(category:unknown):ExpenseCategory|undefined{
  return expenseCategories.find(value=>value===category);
}

export function expenseCategoryLabel(category:unknown):string{
  const normalized=normalizeExpenseCategory(category);
  return normalized?labels[normalized]:'Sem categoria';
}
