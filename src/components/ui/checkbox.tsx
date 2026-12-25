import type {ComponentProps} from 'react';
import {Checkbox as BoardCheckbox} from '@/components/base/checkbox/checkbox';
import {cx} from '@/utils/cx';

/** BoardUI checkbox layout, independent of the app's stacked form labels. */
export function Checkbox({className,...props}:ComponentProps<typeof BoardCheckbox>){
 return <BoardCheckbox data-slot="checkbox" className={typeof className==='function'?state=>cx('ds-checkbox',className(state)):cx('ds-checkbox',className)} {...props}/>;
}
