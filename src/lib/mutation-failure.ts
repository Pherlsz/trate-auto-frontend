import {ApiProblem} from '@/ui';

/** A lost, interrupted or transient response cannot safely settle an earlier POST attempt. */
export const isAmbiguousMutationFailure=(error:unknown)=>
  error instanceof TypeError||error instanceof ApiProblem&&(error.status>=500||error.status===408||error.status===429);
