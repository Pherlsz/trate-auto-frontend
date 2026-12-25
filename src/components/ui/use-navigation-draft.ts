import {useLayoutEffect,useRef} from 'react';
import {registerNavigationDraft,type DraftNavigationStatus,type DraftScope} from '@/navigation-draft';

/** One guard for forms, inspections and modal editors. A successful save can
 * release the guard synchronously before the route or dialog changes. */
export function useNavigationDraft({dirty,saving,scope='page',enabled=true}:{dirty:boolean;saving:boolean;scope?:DraftScope;enabled?:boolean}){
 const status=useRef<DraftNavigationStatus>('clean');
 useLayoutEffect(()=>{status.current=saving?'saving':dirty?'dirty':'clean';},[dirty,saving]);
 useLayoutEffect(()=>enabled?registerNavigationDraft(()=>status.current,scope):undefined,[enabled,scope]);
 return {
  markSaving:()=>{status.current='saving';},
  markClean:()=>{status.current='clean';},
  markDirty:()=>{status.current='dirty';},
 };
}
