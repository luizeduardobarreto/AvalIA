import {useEffect,useState,type FormEvent} from "react";
import {CheckCircle2,LogOut,Moon,Sun} from "lucide-react";
import {api,type MeuPerfil as Perfil} from "../lib/api";
import {navigate} from "../lib/router";
import "../styles/meu-perfil.css";

export function MeuPerfil({theme,onToggleTheme,onSaved}: {
  theme:"light"|"dark"; onToggleTheme:()=>void; onSaved?:()=>void;
}) {
  const [profile,setProfile] = useState<Perfil|null>(null);
  const [name,setName] = useState("");
  const [specialty,setSpecialty] = useState("");
  const [registry,setRegistry] = useState("");
  const [message,setMessage] = useState<{ok:boolean;text:string}|null>(null);
  const [saving,setSaving] = useState(false);

  function fill(value:Perfil) {
    setProfile(value);
    setName(value.user.name);
    setSpecialty(value.professional?.specialty ?? "");
    setRegistry(value.professional?.registry ?? "");
  }

  useEffect(()=>{
    let active=true;
    api.admin.meuPerfil().then(value=>{if(active)fill(value);})
      .catch(error=>{if(active)setMessage({ok:false,text:error.message});});
    return ()=>{active=false;};
  },[]);

  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);setMessage(null);
    try {
      fill(await api.admin.salvarMeuPerfil({name:name.trim(),professional:profile?.professional ? {specialty,registry}:undefined}));
      setMessage({ok:true,text:"Perfil salvo."});
      onSaved?.();
    } catch (error) {
      setMessage({ok:false,text:(error as Error).message});
    } finally {setSaving(false);}
  }

  async function logoutAll() {
    try {
      const response=await fetch("/api/auth/logout-all",{method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin"});
      if (!response.ok) throw Error("Não foi possível encerrar as sessões. Tente novamente.");
      window.location.href="/admin";
    } catch (error) {setMessage({ok:false,text:(error as Error).message});}
  }

  if (!profile) return <div className="av-workspace"><p role={message?"alert":"status"}>{message?.text ?? "Carregando perfil…"}</p></div>;

  return <div className="av-workspace av-profile">
    <header className="page-head"><div><h1 className="page-title">Meu perfil</h1>
      <p className="page-sub">Dados da conta e identificação nos documentos clínicos.</p></div></header>
    {message && <p className={message.ok?"av-profile-success":"auth-error"} role={message.ok?"status":"alert"}>
      {message.ok && <CheckCircle2 size={16}/>} {message.text}
    </p>}
    <form className="av-profile-grid" onSubmit={event=>void save(event)}>
      <section className="panel av-profile-card">
        <h2>Dados da conta</h2>
        <label className="field-label">Nome completo
          <input className="input" autoComplete="name" value={name} maxLength={120} minLength={3} required onChange={event=>setName(event.target.value)}/>
        </label>
        <label className="field-label">E-mail de acesso
          <input className="input" type="email" value={profile.user.email} readOnly/>
        </label>
      </section>
      {profile.professional && <section className="panel av-profile-card">
        <h2>Identificação profissional</h2>
        <label className="field-label">Especialidade
          <input className="input" value={specialty} maxLength={80} onChange={event=>setSpecialty(event.target.value)}/>
        </label>
        <label className="field-label">Conselho de classe e registro
          <input className="input" placeholder="Ex.: CRP 06/123456 ou CRM-SP 123456" value={registry} maxLength={80} onChange={event=>setRegistry(event.target.value)}/>
        </label>
        <small className="page-sub">O nome e o registro são usados na assinatura dos relatórios.</small>
      </section>}
      <div className="av-profile-actions">
        <button type="submit" className="btn btn-primary" disabled={saving || name.trim().length<3}>{saving?"Salvando…":"Salvar alterações"}</button>
      </div>
    </form>
    <div className="av-profile-grid">
      <section className="panel av-profile-card">
        <h2>Preferências</h2>
        <button type="button" className="btn btn-secondary" onClick={onToggleTheme}>
          {theme==="light"?<Moon size={16}/>:<Sun size={16}/>} Tema {theme==="light"?"escuro":"claro"}
        </button>
        {profile.accesses.some(access=>["gestao","profissional","enfermagem"].includes(access)) &&
          <button type="button" className="btn btn-secondary" onClick={()=>navigate("/admin/preferencias")}>Configurar aparência dos relatórios</button>}
      </section>
      <section className="panel av-profile-card">
        <h2>Segurança</h2>
        <button type="button" className="btn btn-secondary" onClick={()=>void logoutAll()}><LogOut size={16}/> Sair de todos os aparelhos</button>
      </section>
    </div>
  </div>;
}
