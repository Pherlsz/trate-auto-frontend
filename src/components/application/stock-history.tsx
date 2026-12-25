import {useEffect,useRef,useState} from 'react';
import {Clock3,ArrowUpRight} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {api,fmt,key} from '@/ui';
import {stockMovementLabels,type StockMovement,type StockMovementPage} from '../../../shared/stock.ts';
import type {Item} from '../../../shared/domain.ts';

export function StockHistory({item,movements,count}:{item:Item;movements?:StockMovement[];count?:number}){
  const [open,setOpen]=useState(false);
  const [limit,setLimit]=useState(8);
  const [page,setPage]=useState<StockMovementPage>();
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  const generation=useRef(0),inFlight=useRef(false);
  const remote=movements===undefined&&count!==undefined;
  const available=movements!==undefined||remote;

  function loadPage(cursor?:string,token=generation.current){
    if(inFlight.current)return;
    inFlight.current=true;setLoading(true);setError('');
    const route='stock-movements/'+encodeURIComponent(item.id)+'?limit=8'+(cursor?'&cursor='+encodeURIComponent(cursor):'');
    void api<StockMovementPage>(route).then(result=>{
      if(generation.current!==token)return;
      setPage(previous=>{
        if(!cursor||!previous)return result;
        const seen=new Set(previous.items.map(m=>m.id));
        return {...result,items:[...previous.items,...result.items.filter(m=>!seen.has(m.id))]};
      });
    }).catch(()=>{
      if(generation.current===token)setError('Não foi possível carregar as movimentações. Tente novamente.');
    }).finally(()=>{
      if(generation.current===token){inFlight.current=false;setLoading(false);}
    });
  }
  useEffect(()=>{
    const token=++generation.current;
    inFlight.current=false;setPage(undefined);setError('');setLoading(false);
    if(remote&&open)loadPage(undefined,token);
    return ()=>{
      if(generation.current===token){generation.current++;inFlight.current=false;}
    };
    // A shift in revision or count invalidates the cursor; reopen from newest.
  },[remote,open,item.id,item.revision,count]);

  const rows=movements??page?.items??[];
  const visible=movements===undefined?rows:rows.slice(0,limit);
  const totalCount=movements?.length??page?.total??count;
  const complete=movements!==undefined||!!page&&!page.nextCursor;
  const hasInitial=rows.some(m=>m.kind==='initial');
  const more=movements===undefined?!!page?.nextCursor:rows.length>limit;
  return <details className="crm-stock-history" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary><Clock3 aria-hidden size={15}/> Movimentações{totalCount!==undefined?' ('+totalCount+')':''}</summary>
    <div className="crm-stock-history-body" aria-busy={loading}>
      <div className="crm-stock-history-head"><h4>Movimentações de estoque</h4><small>Saldo atual: {item.stock} un.</small></div>
      {!available?<p>Histórico indisponível nesta sessão.</p>:complete&&rows.length===0?<p>Nenhuma movimentação registrada para esta peça. Não há histórico anterior comprovado.</p>:<>
        {complete&&rows.length>0&&!hasInitial&&<p className="crm-stock-history-note">Registros disponíveis desde {fmt(rows[rows.length-1].at)}. O saldo inicial anterior não foi registrado.</p>}
        {visible.length>0&&<ol className="crm-stock-history-list">{visible.map(m=><li key={m.id}>
          <div className="crm-movement-information"><strong>{stockMovementLabels[m.kind]}</strong><small>{fmt(m.at)} · {m.by}</small><span>{m.reason}</span>{m.purchaseOrderId&&<small>Pedido de compra {key(m.purchaseOrderId)}</small>}{m.jobId&&<a href={'#ficha/'+m.jobId}>{m.orderId?'OS '+key(m.orderId):'Ficha '+key(m.jobId)}{m.quoteVersion!==undefined?' · orçamento v'+m.quoteVersion:''}<ArrowUpRight size={13} aria-hidden/></a>}</div>
          <div className="crm-movement-values"><strong className={m.delta>0?'crm-movement-positive':m.delta<0?'crm-movement-negative':''}>{m.delta>0?'+':''}{m.delta} un.</strong><small>{m.before} → {m.after} un.</small></div>
        </li>)}</ol>}
        {loading&&<p role="status">Carregando movimentações…</p>}
        {error&&<div className="stack"><p role="alert" className="warn">{error}</p><Button variant="outline" onClick={()=>loadPage(page?.nextCursor)}>Tentar novamente</Button></div>}
        {more&&!error&&<Button variant="outline" type="button" disabled={loading} onClick={()=>movements===undefined?loadPage(page?.nextCursor):setLimit(n=>n+8)}>Mostrar movimentações anteriores ({Math.max(0,(totalCount??0)-visible.length)})</Button>}
      </>}
    </div>
  </details>;
}
