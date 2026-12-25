import type {ComponentProps} from 'react';
import {ProgressBar} from '@/components/base/progress/progress';
export function Progress({value=0,...props}:ComponentProps<typeof ProgressBar>){return <ProgressBar data-slot="progress" value={value} size="lg" showValueLabel={false} {...props}/>;}

