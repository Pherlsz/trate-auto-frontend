import {useState} from 'react';
import {Plus,ChevronRight,ShieldCheck,Eye,EyeOff,ChevronDown,UsersRound} from 'lucide-react';
import {ChoiceSelect} from './components/ui/choice-select';
import {Button} from './components/ui/button';
import {FilterTabs} from './components/ui/filter-tabs';
import {Chip} from '@/components/base/badges/chip';
import {stages,terminalVehicleStages,type Job,type User} from '../shared/domain.ts';
import {Empty,Form,useFlow,fmt,key} from './ui.tsx';
import {ManagementSearch,matchesSearch} from './management-search';
import './finance-v6.css';

const roleLabel={admin:'Gestão',tech:'Técnico'} as const;
const roleDescription={admin:'Acessa caixa, preços, equipe e links de aprovação, além da operação.',tech:'Atua na recepção, inspeções, execução e entrega. Consulta orçamentos, sem acessar caixa ou custos internos.'} as const;
function AddUser() {
  const { mutate, close } = useFlow();
  const [visible,setVisible]=useState(false);
  const [role,setRole]=useState<'tech'|'admin'>('tech');
  return (
    <Form title="Adicionar acesso" submit="Criar usuário" run={async(d)=>{await mutate('user',d);close();}}>
      <p className="management-form-note">A pessoa deverá trocar a senha temporária no primeiro acesso. Não enviamos convite nem senha por e-mail.</p>
      <label>Nome<input required minLength={2} maxLength={100} name="name" autoComplete="name" /></label>
      <label>E-mail<input type="email" required maxLength={150} name="email" autoComplete="off" /></label>
      <div className="management-password-field">
        <label htmlFor="staff-initial-password">Senha temporária (mínimo de 12 caracteres)</label>
        <div><input id="staff-initial-password" name="password" type={visible?'text':'password'} minLength={12} maxLength={128} autoComplete="new-password" required/><Button variant="ghost" type="button" aria-pressed={visible} aria-label={visible?'Ocultar senha':'Mostrar senha'} onClick={()=>setVisible(v=>!v)}>{visible?<EyeOff size={19}/>:<Eye size={19}/>}</Button></div>
      </div>
      <ChoiceSelect label="Perfil" name="role" value={role} onValueChange={v=>{if(v==='admin'||v==='tech')setRole(v)}} options={[{value:'tech',label:'Técnico'},{value:'admin',label:'Gestão'}]} required/>
      <div className="management-role-note"><ShieldCheck aria-hidden="true" size={21}/><div><strong>{roleLabel[role]}</strong><p>{roleDescription[role]}</p></div></div>
    </Form>
  );
}
const activeTeamOrder=(j:Job)=>!!j.order&&!terminalVehicleStages.includes(j.stage);
const lateTeamOrder=(j:Job)=>!!j.due&&Date.parse(j.due)<Date.now();
function WorkloadPanel(){
 const {s}=useFlow();
 const [person,setPerson]=useState('all'),[filter,setFilter]=useState<'all'|'late'|'unassigned'>('all'),[expanded,setExpanded]=useState(false);
 const jobs=s.jobs.filter(activeTeamOrder);
 const activeUsers=new Set(s.users.filter(u=>u.active).map(u=>u.id));
 const needsOwner=(j:Job)=>!j.assigned||!activeUsers.has(j.assigned);
 const late=jobs.filter(lateTeamOrder),unassigned=jobs.filter(needsOwner);
 const people=s.users.map(u=>({value:u.id,label:u.name+(u.active?'':' (inativo)'),count:jobs.filter(j=>j.assigned===u.id).length}));
 const filtered=jobs.filter(j=>(filter==='all'||(filter==='late'?lateTeamOrder(j):needsOwner(j)))&&(person==='all'||j.assigned===person)).sort((a,b)=>Number(lateTeamOrder(b))-Number(lateTeamOrder(a))||(a.due??'9999').localeCompare(b.due??'9999'));
 return <section className="card management-team-panel" aria-labelledby="team-workload-heading">
   <div className="management-team-section-heading"><div><h2 id="team-workload-heading">Ordens em andamento</h2><small>OS abertas, sem contar entregues ou canceladas.</small></div></div>
   <FilterTabs label="Filtrar ordens em andamento" value={filter} onValueChange={v=>{setFilter(v);setPerson('all');setExpanded(false)}} items={[{value:'all',label:'Todas',count:jobs.length},{value:'late',label:'Atrasadas',count:late.length},{value:'unassigned',label:'Sem responsável ativo',count:unassigned.length}]}/>
   {jobs.length>0&&<ChoiceSelect label="Responsável" value={person} onValueChange={v=>{setPerson(v);setExpanded(false)}} options={[{value:'all',label:'Todos os responsáveis'},...people.map(p=>({value:p.value,label:p.label+' · '+p.count+' OS'}))]}/>}
   <div className="management-workload-list" role="list">{(expanded?filtered:filtered.slice(0,6)).map(j=>{const user=s.users.find(u=>u.id===j.assigned);return <div role="listitem" key={j.id}><a className="management-workload-row" href={'#ficha/'+j.id}><div><strong>{j.model} · {j.plate}</strong><small>OS {key(j.order!)} · {stages[j.stage]}</small></div><div><strong>{user?.name??'Sem responsável'}</strong><small>{user&&!user.active?'Acesso inativo':j.due?fmt(j.due):'Sem previsão'}</small></div>{lateTeamOrder(j)?<Chip color="rose" variant="caption">Atrasada</Chip>:needsOwner(j)?<Chip color="yellow" variant="caption">Reatribuir</Chip>:<ChevronRight size={17} aria-hidden="true"/>}</a></div>})}</div>
   {!filtered.length&&<Empty>{jobs.length?'Nenhuma OS para os filtros escolhidos.':'Nenhuma OS em andamento.'}</Empty>}
   {filtered.length>6&&<Button variant="outline" onClick={()=>setExpanded(v=>!v)}>{expanded?'Mostrar menos':'Ver todas as '+filtered.length+' OS'}</Button>}
 </section>;
}
function ResetMemberPassword({user}:{user:User}){
 const {mutate,close}=useFlow();
 return <Form title="Redefinir senha" submit="Confirmar redefinição" destructive run={async d=>{if(d.newPassword!==d.confirmPassword)throw new Error('As senhas temporárias não coincidem.');await mutate('reset-password',{userId:user.id,currentPassword:d.currentPassword,newPassword:d.newPassword});close()}}>
  <p><strong>{user.name}</strong> · {roleLabel[user.role]}</p>
  <p>As sessões desse acesso serão encerradas. A pessoa deverá trocar a senha temporária ao entrar novamente. O sistema não envia a senha.</p>
  <label>Sua senha atual<input name="currentPassword" type="password" required maxLength={128} autoComplete="current-password"/></label>
  <label>Senha temporária (mínimo de 12 caracteres)<input name="newPassword" type="password" required minLength={12} maxLength={128} autoComplete="new-password"/></label>
  <label>Confirmar senha temporária<input name="confirmPassword" type="password" required minLength={12} maxLength={128} autoComplete="new-password"/></label>
 </Form>;
}
function TeamMemberAction({user,assigned}:{user:User;assigned:number}){
 const {open,mutate,close}=useFlow();
 return <div className="management-member-actions"><Button variant="ghost" size="sm" aria-label={'Redefinir senha de '+user.name} onClick={()=>open(<ResetMemberPassword user={user}/>)}>Redefinir senha</Button><Button variant="outline" size="sm" aria-label={(user.active?'Desativar acesso de ':'Reativar acesso de ')+user.name} onClick={()=>open(<Form title={(user.active?'Desativar':'Reativar')+' acesso'} submit={user.active?'Desativar acesso':'Reativar acesso'} destructive={!!user.active} run={async()=>{await mutate('toggle',{id:user.id,active:!user.active});close();}}><p><strong>{user.name}</strong> · {roleLabel[user.role]}</p><p>{user.active?'As sessões serão encerradas. Histórico e atribuições ficam registrados.':'A pessoa poderá entrar com as credenciais existentes.'}</p>{!!user.active&&assigned>0&&<p className="finance6-warning">{assigned} OS em andamento continuarão vinculadas a este acesso. Reatribua pela ficha se necessário.</p>}</Form>)}>{user.active?'Desativar':'Reativar'}</Button></div>;
}
export function Users() {
  const {s,open,admin}=useFlow();
  const [query,setQuery]=useState(''),[status,setStatus]=useState<'all'|'active'|'inactive'>('all');
  const [role,setRole]=useState<'all'|'admin'|'tech'>('all');
  const [showRoles,setShowRoles]=useState(false);
  const [teamView,setTeamView]=useState<'people'|'orders'>('people');
  const active=s.users.filter(u=>u.active),inactive=s.users.length-active.length;
  const filtered=s.users.filter(u=>(status==='all'||(status==='active'?!!u.active:!u.active))&&(role==='all'||u.role===role)&&matchesSearch(query,u.name,roleLabel[u.role]));
  if(!admin)return <p role="alert">Equipe disponível apenas para gestão.</p>;
  return <div className="management-team">
    <div className="management-team-header"><div className="management-team-overview"><span className="management-team-overview-icon" aria-hidden="true"><UsersRound/></span><div><small>Equipe cadastrada</small><strong>{active.length} {active.length===1?'acesso ativo':'acessos ativos'}</strong><small>{inactive} {inactive===1?'acesso inativo':'acessos inativos'}</small></div></div><Button className="primary" onClick={()=>open(<AddUser/>)}><Plus aria-hidden="true"/> Adicionar pessoa</Button></div>
    <FilterTabs label="Área da equipe" value={teamView} onValueChange={setTeamView} items={[{value:'people',label:'Pessoas',count:s.users.length},{value:'orders',label:'OS em andamento',count:s.jobs.filter(activeTeamOrder).length}]}/>
    {teamView==='orders'?<WorkloadPanel/>:<section className="card management-team-panel" aria-labelledby="team-list-heading">
      <div className="management-team-section-heading"><div><h2 id="team-list-heading">Pessoas da equipe</h2></div><Button variant="ghost" aria-expanded={showRoles} onClick={()=>setShowRoles(v=>!v)}>Permissões de acesso <ChevronDown size={16} aria-hidden="true"/></Button></div>
      {showRoles&&<div className="management-team-roles">{(['admin','tech'] as const).map(r=><div key={r}><Chip color={r==='admin'?'cyan':'neutral'}>{roleLabel[r]}</Chip><p>{roleDescription[r]}</p></div>)}</div>}
      <ManagementSearch label="Buscar pessoa" placeholder="Nome ou perfil" value={query} onChange={setQuery}/>
      <details className="management-team-filter-details"><summary>Filtros{role!=='all'||status!=='all'?` · ${role==='all'?'Todos os perfis':roleLabel[role]} · ${status==='all'?'Todos':status==='active'?'Ativos':'Inativos'}`:''}</summary>
       <div className="management-team-filters"><ChoiceSelect label="Perfil" value={role} onValueChange={v=>{if(v==='all'||v==='admin'||v==='tech')setRole(v)}} options={[{value:'all',label:'Todos os perfis'},{value:'admin',label:'Gestão'},{value:'tech',label:'Técnico'}]}/><ChoiceSelect label="Situação" value={status} onValueChange={v=>{if(v==='all'||v==='active'||v==='inactive')setStatus(v)}} options={[{value:'all',label:'Todos os acessos'},{value:'active',label:'Ativos ('+active.length+')'},{value:'inactive',label:'Inativos ('+inactive+')'}]}/></div>
      </details>
      <small role="status">{filtered.length} de {s.users.length} acessos</small>
      <div className="management-team-list" role="list">
       {filtered.map(u=><div className="management-team-person" key={u.id} role="listitem"><span className="management-avatar" aria-hidden="true">{u.name.trim().split(/\s+/).slice(0,2).map(n=>n[0]?.toLocaleUpperCase('pt-BR')).join('')}</span><div className="management-team-name"><strong>{u.name}{u.id===s.me.id&&<Chip color="neutral" variant="caption">Você</Chip>}</strong><small>{roleLabel[u.role]}</small>{u.passwordChangeRequired&&<small className="management-password-required">Troca de senha pendente</small>}</div><Chip color={u.active?'cyan':'neutral'} variant="caption">{u.active?'Ativo':'Inativo'}</Chip><div className="management-team-action">{u.id!==s.me.id?<TeamMemberAction user={u} assigned={s.jobs.filter(j=>activeTeamOrder(j)&&j.assigned===u.id).length}/>:<small>Seu acesso</small>}</div></div>)}
      </div>
      {!filtered.length&&<Empty>Nenhum acesso corresponde aos filtros.</Empty>}
    </section>}
  </div>;
}
