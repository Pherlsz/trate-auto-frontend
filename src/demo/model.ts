import type {Job,JobEventKind,State,User} from '../../shared/domain.ts';

export type DemoContext={
 state:State;actor:User;photos:Map<string,string>;now:()=>string;
};
export class DemoProblem extends Error{
 readonly status:number;
 constructor(message:string,status:number){super(message);this.status=status;}
}
export function demoEnsure(condition:unknown,message='Registro não encontrado.',status=404):asserts condition{
 if(!condition)throw new DemoProblem(message,status);
}
export function demoFind<T extends {id:string}>(list:readonly T[]|undefined,id:string):T{
 const value=list?.find(row=>row.id===id);demoEnsure(value);return value;
}
export function demoId(){return crypto.randomUUID();}
export function demoAdmin(ctx:DemoContext){demoEnsure(ctx.actor.role==='admin','Acesso reservado à gestão.',403);}
export function demoEvent(job:Job,actor:User,label:string,kind:JobEventKind,visible=false,at=new Date().toISOString()){
 job.history.push({at,by:actor.name,byId:actor.id,label,kind,visible});
}
