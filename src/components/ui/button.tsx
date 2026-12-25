import type { ComponentProps } from 'react';
import {Button as BoardButton} from '@/components/base/buttons/button';
import {cx} from '@/utils/cx';

type Variant='default'|'destructive'|'outline'|'secondary'|'ghost'|'link';
type Size='default'|'xs'|'sm'|'lg'|'icon'|'icon-xs'|'icon-sm'|'icon-lg';
const variantMap={default:'primary',destructive:'danger',outline:'secondary',secondary:'secondary',ghost:'ghost',link:'ghost'} as const;
const sizeMap={default:'medium',xs:'xs',sm:'small',lg:'medium',icon:'medium','icon-xs':'xs','icon-sm':'small','icon-lg':'medium'} as const;
/** Stable app API over the actual free BoardUI Button; form submitters specify type explicitly. */
export function Button({variant='default',size='default',className,type='button',...props}:ComponentProps<'button'>&{variant?:Variant;size?:Size}){
 return <BoardButton variant={variantMap[variant]} size={sizeMap[size]} type={type} data-slot="button" data-variant={variant} data-size={size} className={cx('ds-button',className)} {...props}/>;
}
