import {useMemo,useState} from 'react';
import {ChevronRight,Wallet} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {useFlow,key} from '@/ui';
import {financeToday,prettyDay} from '../../../shared/finance-v6.ts';
import {money} from '../../../shared/domain.ts';
import {clientFinancialOverview} from '../../../shared/client-financial-overview.ts';
import './client-financial-overview.css';

export function ClientFinancialOverview({clientId}:{clientId:string}){
 const {s,admin,close}=useFlow();
 const client=admin?s.clients.find(c=>c.id===clientId):undefined;
 const today=financeToday();
 const report=useMemo(()=>client?clientFinancialOverview(s,client.id,today):undefined,[client?.id,s.jobs,s.entries,today]);
 const [showAll,setShowAll]=useState(false);
 if(!client||!report)return <div className="stack"><h2 id="dialog-title">Financeiro indisponível</h2><p>Confira o cadastro do cliente e seu acesso de gestão.</p></div>;
 const rows=showAll?report.receivables:report.receivables.slice(0,6);
 return <div className="stack client-financial-overview">
  <div className="client-financial-heading"><Wallet size={21} aria-hidden/><div><h2 id="dialog-title">Financeiro do cliente</h2><strong>{client.name}</strong><small>Histórico registrado até {prettyDay(report.asOf)}</small></div></div>
  <dl className="client-financial-totals">
   <div><dt>Saldo a receber</dt><dd><strong>{money(report.outstanding)}</strong><small>{report.receivables.length} OS em aberto</small></dd></div>
   <div><dt>Autorizado</dt><dd><strong>{money(report.authorizedTotal)}</strong><small>{report.authorizedOrders} {report.authorizedOrders===1?'OS não cancelada':'OS não canceladas'}</small></dd></div>
   <div><dt>Recebido líquido</dt><dd><strong>{money(report.netReceipts)}</strong><small>Após estornos, inclusive OS canceladas</small></dd></div>
  </dl>
  <p className="field-tip">Inclui as fichas deste cliente, mesmo quando o veículo mudou de dono. O saldo considera OS não canceladas e não compensa créditos de outras OS.</p>
  {(report.invalidMovements>0||report.paymentLedgerWarnings>0)&&<p className="warn" role="status">Há lançamentos inconsistentes neste histórico. Confira os registros antes de usar os totais; nenhuma correção automática foi realizada.</p>}
  <section className="client-financial-open" aria-labelledby="client-financial-open-heading">
   <h3 id="client-financial-open-heading">OS com saldo a receber</h3>
   {rows.length?<ul className="client-financial-orders">{rows.map(r=><li key={r.jobId}><a href={'#ficha/'+r.jobId} onClick={close}><span><strong>{r.model}</strong><small>OS {key(r.order)} · {r.plate}</small></span><ChevronRight size={18} aria-hidden/></a><div><strong>{money(r.due)}</strong><small>Autorizado {money(r.approved)}</small><small>Recebido {money(r.paid)}</small></div></li>)}</ul>:<p className="field-tip">Nenhuma OS com saldo a receber.</p>}
   {report.receivables.length>6&&<Button variant="outline" onClick={()=>setShowAll(v=>!v)}>{showAll?'Mostrar menos':'Ver todas as '+report.receivables.length+' OS'}</Button>}
  </section>
 </div>;
}
export function ClientFinancialAction({clientId,clientName}:{clientId:string;clientName:string}){
 const {admin,open}=useFlow();
 if(!admin)return null;
 return <div className="client-financial-action"><Button variant="outline" aria-label={'Financeiro do cliente '+clientName} onClick={()=>open(<ClientFinancialOverview clientId={clientId}/>)}><Wallet size={17} aria-hidden/>Financeiro do cliente <ChevronRight size={15} aria-hidden/></Button></div>;
}