import {useRef,useState} from 'react';
import {CheckCircle2, Circle, ClipboardCheck, Wrench, Package} from 'lucide-react';
import {Checkbox} from '@/components/ui/checkbox';
import {Progress} from '@/components/ui/progress';
import {type Job} from '../../../shared/domain.ts';
import {executionSummary,type ExecutionCheck} from '../../../shared/execution.ts';
import {fmt,useFlow} from '@/ui';
import './execution-checklist.css';

export function ExecutionChecklist({job}:{job:Job}){
  const {mutate}=useFlow();
  const {rows,done,total,pending}=executionSummary(job);
  const [working,setWorking]=useState<string|null>(null),[error,setError]=useState('');
  const lock=useRef(false);
  if(!job.order||!total)return null;
  const editable=job.stage==='working';
  const stateText=job.stage==='approved'?'Aguardando início':editable?'Em execução':job.stage==='cancelled'?'OS cancelada':'Registro de execução';
  const meta=(check?:ExecutionCheck)=>check?'Conferido por '+check.by+' · '+fmt(check.at):editable?'Pendente':'Sem apontamento';
  async function change(row:typeof rows[number],next:boolean){
    if(lock.current||!editable)return;
    lock.current=true;setWorking(row.key);setError('');
    try{await mutate('jobs/'+job.id,{action:'executionCheck',version:job.quotes.length,lineVersion:row.lineVersion,itemId:row.itemId,done:next,expectedDone:!!row.check});}
    catch(e){setError(e instanceof Error?e.message:'Não foi possível registrar o item.');}
    finally{lock.current=false;setWorking(null);}
  }
  return <section className="execution-checklist card no-print" aria-labelledby="execution-title">
    <header className="execution-heading">
      <div className="execution-title"><span className="execution-icon"><ClipboardCheck aria-hidden/></span><div><h2 id="execution-title" tabIndex={-1}>Itens da OS</h2><p>{stateText}</p></div></div>
      <div className="execution-count"><strong>{done}<span>/{total}</span></strong><small>conferidos</small></div>
    </header>
    <Progress value={Math.round(100*done/total)} aria-label="Itens conferidos" valueLabel={`${done} de ${total}`} className="execution-progress"/>
    {error&&<p className="error" role="alert">{error}</p>}
    <div className="execution-groups" aria-busy={!!working}>
    {(['service','part'] as const).map(kind=>{
      const group=rows.filter(row=>row.kind===kind);
      if(!group.length)return null;
      const Icon=kind==='service'?Wrench:Package;
      return <section className="execution-group" key={kind} aria-label={kind==='service'?'Serviços':'Peças'}>
        <h3><Icon aria-hidden size={15}/>{kind==='service'?'Serviços':'Peças'} <small>{group.length}</small></h3>
        <ul>{group.map(row=><li key={row.key} data-done={!!row.check}>
          {editable?<Checkbox isSelected={!!row.check} isReadOnly={!!working} onChange={next=>void change(row,next)} className="execution-row execution-toggle" aria-description={`Orçamento versão ${row.lineVersion}`}>
            <span className="execution-label"><strong>{row.name}</strong>{row.customerSupplied&&<span className="execution-customer-part">Peça do cliente</span>}<small>{working===row.key?'Registrando…':meta(row.check)}</small></span><span className="execution-qty">{row.qty} ×<small>v{row.lineVersion}</small></span>
          </Checkbox>:<div className="execution-row execution-readonly">
            {row.check?<CheckCircle2 aria-hidden className="execution-check-icon"/>:<Circle aria-hidden className="execution-check-icon"/>}
            <div className="execution-label"><strong>{row.name}</strong>{row.customerSupplied&&<span className="execution-customer-part">Peça do cliente</span>}<small>{meta(row.check)}</small></div><span className="execution-qty">{row.qty} ×<small>v{row.lineVersion}</small></span>
          </div>}
        </li>)}</ul>
      </section>;
    })}
    </div>
    <p className="execution-footer">{editable?(pending?`${pending} ${pending===1?'item sem conferência':'itens sem conferência'}. Marque conforme o trabalho for concluído.`:'Todos os itens autorizados foram conferidos.'):'Os apontamentos são internos e não alteram o orçamento nem o estoque.'}</p>
  </section>;
}
