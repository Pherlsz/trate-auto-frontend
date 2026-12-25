import {useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import {printDocument,clearPrintDocument} from '@/lib/print-document';
import {Printer,CheckCircle2,Undo2,RefreshCw} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Logo,api,ApiProblem,SessionEnd,fmt,key} from '@/ui';
import {money} from '../../../shared/domain.ts';
import type {PaymentReceiptData} from '../../../shared/payments.ts';
import './payment-receipt.css';

function ReceiptDocument({data}:{data:PaymentReceiptData}){
 return <article className="payment-receipt-document">
  <header className="payment-receipt-brand"><Logo/><div><small>Oficina</small><strong>{data.shop}</strong></div></header>
  <div className="payment-receipt-title"><h3>Comprovante de recebimento</h3><small>Registro {key(data.id)} · OS {key(data.order)}</small></div>
  <div className="payment-receipt-amount" data-reversed={!!data.reversedAt}><span>{data.reversedAt?<Undo2 aria-hidden/>:<CheckCircle2 aria-hidden/>}{data.reversedAt?'Recebimento estornado':'Recebimento registrado'}</span><strong>{money(data.amount)}</strong></div>
  <dl className="payment-receipt-details">
   <div><dt>Cliente</dt><dd>{data.customer}</dd></div>
   <div><dt>Veículo</dt><dd>{data.model} · {data.plate}</dd></div>
   <div><dt>Forma de pagamento</dt><dd>{data.method}</dd></div>
   <div><dt>Recebido em</dt><dd>{fmt(data.receivedAt)}</dd></div>
   {data.reversedAt&&<div><dt>Estornado em</dt><dd>{fmt(data.reversedAt)}</dd></div>}
  </dl>
  {data.reversedAt&&<p className="payment-receipt-reversed">O recebimento foi estornado. Este comprovante registra o histórico, não um pagamento vigente.</p>}
  <footer>Dados cadastrais atuais. Registro de recebimento, não substitui nota fiscal.</footer>
 </article>;
}
export function PaymentReceipt({entryId}:{entryId:string}){
 const [data,setData]=useState<PaymentReceiptData>();
 const [error,setError]=useState(''),[loading,setLoading]=useState(true),[retry,setRetry]=useState(0);
 useEffect(()=>{
  let active=true;setLoading(true);setData(undefined);setError('');
  api<PaymentReceiptData>('payment-receipts/'+entryId).then(result=>{if(active)setData(result);}).catch(err=>{
    if(!active)return;
    setError(err instanceof SessionEnd?'Sua sessão expirou. Entre novamente.':err instanceof ApiProblem&&err.status===404?'Comprovante indisponível.':'Não foi possível consultar o comprovante.');
  }).finally(()=>{if(active)setLoading(false);});
  return ()=>{active=false;};
 },[entryId,retry]);
 useEffect(()=>()=>clearPrintDocument('payment'),[]);
 function print(){
  if(!data)return;
  try{printDocument('payment');}catch{setError('Não foi possível abrir a impressão.');}
 }
 return <section className="stack payment-receipt-modal">
  <h2 id="dialog-title">Comprovante</h2>
  {loading?<p role="status">Consultando recebimento…</p>:null}
  {error&&<p className="error" role="alert">{error}</p>}
  {data&&<>
    <ReceiptDocument data={data}/>
    <div className="row no-print"><Button variant="outline" onClick={()=>setRetry(n=>n+1)}><RefreshCw aria-hidden size={16}/>Atualizar</Button><Button onClick={print}><Printer aria-hidden size={16}/>Imprimir / PDF</Button></div>
    {createPortal(<div className="payment-receipt-print" aria-hidden="true"><ReceiptDocument data={data}/></div>,document.body)}
  </>}
  {!loading&&!data&&<Button variant="outline" onClick={()=>setRetry(n=>n+1)}>Tentar novamente</Button>}
 </section>;
}
