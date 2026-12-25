/** Visual reading of the fuel gauge at intake, not a volume estimate. */
export const fuelLevels=['empty','quarter','half','three-quarters','full'] as const;
export type FuelLevel=(typeof fuelLevels)[number];
const labels:Record<FuelLevel,string>={empty:'Vazio',quarter:'1/4',half:'1/2','three-quarters':'3/4',full:'Cheio'};
export function fuelLevelLabel(level:unknown):string{
 const value=fuelLevels.find(candidate=>candidate===level);
 return value?labels[value]:'Não informado';
}
