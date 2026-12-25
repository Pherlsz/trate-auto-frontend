import {useEffect,useId,useRef,useState,type FormEvent} from 'react';
import {Eye,EyeOff,LockKeyhole,LoaderCircle} from 'lucide-react';
import {I18nProvider} from 'react-aria-components';
import {Input} from '@/components/base/input/input';
import {Button} from '@/components/ui/button';
import {useNavigationDraft} from '@/components/ui/use-navigation-draft';
import {ApiProblem,SessionEnd,Logo,api} from '@/ui';
import {appName} from '../../../shared/domain.ts';
import './change-password.css';

type Props={required?:boolean;onSuccess:()=>void;onExpired?:()=>void;onSignOut?:()=>void|Promise<void>};
type PasswordFieldProps={name:string;label:string;autoComplete:'current-password'|'new-password';busy:boolean;hint?:string;invalid?:boolean};
function PasswordField({name,label,autoComplete,busy,hint,invalid}:PasswordFieldProps){
 const [visible,setVisible]=useState(false);
 const inputRef=useRef<HTMLInputElement>(null);
 const id=useId();
 const [inputId,setInputId]=useState(id);
 useEffect(()=>{if(inputRef.current?.id)setInputId(inputRef.current.id);},[]);
 return <Input id={id} ref={inputRef} label={label} name={name}
   type={visible?'text':'password'} autoComplete={autoComplete}
   autoCapitalize="none" spellCheck="false" maxLength={128}
   isRequired isDisabled={busy} isInvalid={invalid} validationBehavior="aria"
   fieldClassName="ds-board-field change-password-field" hint={hint}
   trailingAddon={<Button type="button" variant="ghost" size="icon" className="change-password-eye"
     aria-controls={inputId} aria-label={(visible?'Ocultar ':'Mostrar ')+label.toLowerCase()}
     disabled={busy} onClick={()=>setVisible(v=>!v)}>{visible?<EyeOff size={18} aria-hidden/>:<Eye size={18} aria-hidden/>}</Button>}/>;
}

export function ChangePassword({required=false,onSuccess,onExpired,onSignOut}:Props){
 const [busy,setBusy]=useState(false),[signingOut,setSigningOut]=useState(false),[error,setError]=useState('');
 const [invalid,setInvalid]=useState<'currentPassword'|'newPassword'|'confirmPassword'>();
 const flight=useRef(false),errorRef=useRef<HTMLParagraphElement>(null),formRef=useRef<HTMLFormElement>(null);
 const guard=useNavigationDraft({dirty:false,saving:busy||signingOut,scope:required?'page':'dialog'});
 const titleId=required?'change-password-title':'dialog-title';
 useEffect(()=>{
   if(!required)return;
   document.title='Definir nova senha | '+appName;
   document.getElementById(titleId)?.focus({preventScroll:true});
   return()=>{document.title=appName+' | Gestão de oficinas';};
 },[required,titleId]);
 function fail(text:string,field?:typeof invalid){setError(text);setInvalid(field);requestAnimationFrame(()=>errorRef.current?.focus());}
 async function submit(event:FormEvent<HTMLFormElement>){
   event.preventDefault();if(flight.current)return;
   const form=event.currentTarget;
   const values=new FormData(form);
   const currentPassword=String(values.get('currentPassword')??'');
   const newPassword=String(values.get('newPassword')??'');
   const confirmPassword=String(values.get('confirmPassword')??'');
   if(!currentPassword||currentPassword.length>128)return fail('Informe a senha atual.','currentPassword');
   if(newPassword.length<12||newPassword.length>128)return fail('A nova senha precisa ter entre 12 e 128 caracteres.','newPassword');
   if(newPassword===currentPassword)return fail('Escolha uma senha diferente da atual.','newPassword');
   if(newPassword!==confirmPassword)return fail('As senhas novas não coincidem. Confira a confirmação.','confirmPassword');
   flight.current=true;guard.markSaving();setBusy(true);setError('');setInvalid(undefined);
   let changed=false,expired=false;
   try{
     await api('change-password',{currentPassword,newPassword});
     changed=true;
   }catch(e){
     // Do not echo submitted credentials or arbitrary service text.
     if(e instanceof SessionEnd){expired=true;if(!onExpired)fail('Sua sessão expirou. Recarregue a página e entre novamente.');}
     else if(e instanceof ApiProblem&&e.status===429)fail('Muitas tentativas. Aguarde um momento e tente novamente.');
     else if(e instanceof ApiProblem&&[400,403].includes(e.status))fail('Não foi possível alterar a senha. Confira a senha atual e escolha uma nova senha válida.','currentPassword');
     else if(e instanceof ApiProblem&&e.status===409)fail('A conta mudou. Recarregue a página antes de tentar novamente.');
     else fail('Não foi possível confirmar a alteração. Se a conexão falhou, confira se consegue entrar com a nova senha antes de repetir.');
   }finally{
     flight.current=false;guard.markClean();setBusy(false);
   }
   if(changed){formRef.current?.reset();onSuccess();}
   else if(expired&&onExpired){formRef.current?.reset();onExpired();}
 }
 async function signOut(){
   if(!required||!onSignOut||flight.current)return;
   flight.current=true;setSigningOut(true);setError('');setInvalid(undefined);
   guard.markSaving();
   try{await onSignOut();}
   catch(e){
     if(e instanceof SessionEnd&&onExpired){formRef.current?.reset();guard.markClean();onExpired();}
     else fail('Não foi possível sair com segurança. Verifique a conexão e tente novamente.');
   }finally{flight.current=false;guard.markClean();setSigningOut(false);}
 }
 const editor=<section className="change-password-editor no-print" aria-labelledby={titleId}>
   <div className="change-password-intro">
     <span className="change-password-icon"><LockKeyhole size={23} aria-hidden/></span>
     {required?<h1 id={titleId} tabIndex={-1}>Defina sua nova senha</h1>:<h2 id={titleId} tabIndex={-1}>Alterar senha</h2>}
     <p>{required?'Troque a senha temporária para acessar a oficina.':'Confirme sua senha atual e escolha uma senha nova para proteger sua conta.'}</p>
   </div>
   <I18nProvider locale="pt-BR">
   <form noValidate className="change-password-form" ref={formRef} onSubmit={submit} aria-busy={busy||signingOut}
     onChange={()=>{if(error){setError('');setInvalid(undefined);}}}>
     <PasswordField name="currentPassword" label={required?'Senha temporária':'Senha atual'} autoComplete="current-password" busy={busy||signingOut} invalid={invalid==='currentPassword'}/>
     <PasswordField name="newPassword" label="Nova senha" autoComplete="new-password" busy={busy||signingOut} invalid={invalid==='newPassword'} hint="No mínimo 12 caracteres. Não reutilize senhas."/>
     <PasswordField name="confirmPassword" label="Confirmar nova senha" autoComplete="new-password" busy={busy||signingOut} invalid={invalid==='confirmPassword'}/>
     {error&&<p className="error change-password-error" ref={errorRef} tabIndex={-1} role="alert">{error}</p>}
     <p className="change-password-session-note"><LockKeyhole size={15} aria-hidden/><span>Todas as sessões serão encerradas. Entre novamente com a nova senha.</span></p>
     <Button type="submit" disabled={busy||signingOut} className="change-password-submit">{busy&&<LoaderCircle size={18} className="change-password-spinner" aria-hidden/>}{busy?'Alterando…':'Alterar senha'}</Button>
     {required&&onSignOut&&<Button type="button" variant="outline" disabled={busy||signingOut} className="change-password-signout" onClick={signOut}>{signingOut?'Saindo…':'Sair e entrar com outra conta'}</Button>}
     <span className="sr-only" role="status">{busy?'Aguarde. Alterando sua senha.':signingOut?'Aguarde. Encerrando sua sessão.':''}</span>
   </form>
   </I18nProvider>
 </section>;
 return required?<main className="change-password-page"><header><Logo/></header>{editor}<footer>Se não tiver sua senha temporária, fale com a gestão da oficina.</footer></main>:editor;
}
