import type {ComponentProps} from 'react';
import {Chip,type ChipColor} from '@/components/base/badges/chip';
type Variant='default'|'secondary'|'destructive'|'outline'|'ghost'|'link';
const colors:Record<Variant,ChipColor>={default:'cyan',secondary:'gray',destructive:'rose',outline:'gray',ghost:'soft',link:'cyan'};
/** Domain-neutral chip adapter; StageBadge supplies its own stage-specific class. */
export function Badge({variant='default',className,...props}:Omit<ComponentProps<'span'>,'color'>&{variant?:Variant}){
 return <Chip variant="caption" color={colors[variant]} data-slot="badge" data-variant={variant} className={className} {...props}/>;
}

