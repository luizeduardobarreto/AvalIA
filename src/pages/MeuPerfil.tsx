import {useEffect,useState,type FormEvent} from "react";
import {CheckCircle2,LogOut,Moon,Sun} from "lucide-react";
import {api,type MeuPerfil as Perfil} from "../lib/api";
import {navigate} from "../lib/router";
import "../styles/meu-perfil.css";

const councils = ["CRP", "CRM", "COREN", "CREFITO", "CRFa", "CRN", "CRO", "CRF", "CREF", "CRESS", "CRBM", "CRBio", "CRMV"];
const states = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"];

export function MeuPerfil({theme,onToggleTheme,onSaved}: {
  theme:"light"|"dark"; onToggleTheme:()=>void; onSaved?:()=>void;
}) {
  const [profile,setProfile] = useState<Perfil|null>(null);
  const [name,setName] = useState("");
  const [specialty,setSpecialty] = useState("");
  const [council,setCouncil] = useState("");
  const [state,setState] = useState("");
  const [number,setNumber] = useState("");
  const [legacyRegistry,setLegacyRegistry] = useState("");
  const [message,setMessage] = useState<{ok:boolean;text:string}|null>(null);
  const [saving,setSaving] = useState(false);
  const [uploadingPhoto,setUploadingPhoto] = useState(false);

  function fill(value:Perfil) {
    setProfile(value);
    setName(value.user.name);
    setSpecialty(value.professional?.specialty ?? "");
    const registry = value.professional?.registry ?? "";
    const parts = /^([A-Za-z]+)-([A-Z]{2}) (.+)$/.exec(registry);
    const knownCouncil = councils.find(item=>item.toUpperCase()===parts?.[1].toUpperCase());
    const recognized = Boolean(parts && knownCouncil && states.includes(parts[2]));
    setCouncil(recognized ? knownCouncil ?? "" : "");
    setState(recognized && parts ? parts[2] : "");
    setNumber(recognized && parts ? parts[3] : "");
    setLegacyRegistry(recognized ? "" : registry);
  }

  useEffect(()=>{
    let active=true;
    api.admin.meuPerfil().then(value=>{if(active)fill(value);})
      .catch(error=>{if(active)setMessage({ok:false,text:error.message});});
    return ()=>{active=false;};
  },[]);

  const editingRegistry = Boolean(council || state || number);
  const registryReady = Boolean(council && state && number.trim());
  const registry = registryReady ? `${council}-${state} ${number.trim()}` : legacyRegistry;

  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (editingRegistry && !registryReady) {
      setMessage({ok:false,text:"Selecione o conselho e a UF e informe o número do registro."});
      return;
    }
    setSaving(true);setMessage(null);
    try {
      fill(await api.admin.salvarMeuPerfil({name:name.trim(),professional:profile?.professional ? {specialty,registry}:undefined}));
      setMessage({ok:true,text:"Perfil salvo."});
      onSaved?.();
    } catch (error) {
      setMessage({ok:false,text:(error as Error).message});
    } finally {setSaving(false);}
  }

  async function uploadPhoto(file?: File) {
    if (!file || uploadingPhoto) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || !file.size || file.size>5*1024*1024) {
      setMessage({ok:false,text:"Escolha uma foto JPG, PNG ou WebP de até 5 MB."});
      return;
    }
    setUploadingPhoto(true);
    setMessage(null);
    try {
      const dataBase64 = await new Promise<string>((resolve,reject)=>{
        const reader = new FileReader();
        reader.onload = ()=>resolve(String(reader.result).split(",")[1] || "");
        reader.onerror = ()=>reject(new Error("Não foi possível ler a foto."));
        reader.readAsDataURL(file);
      });
      const {avatarUrl} = await api.admin.minhaFoto({name:file.name,mime:file.type,dataBase64});
      setProfile(current=>current ? {...current,user:{...current.user,avatarUrl}} : current);
      setMessage({ok:true,text:"Foto do perfil salva."});
      onSaved?.();
    } catch (error) {
      setMessage({ok:false,text:(error as Error).message});
    } finally {setUploadingPhoto(false);}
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
        <div className="av-profile-photo">
          {profile.user.avatarUrl && <img src={profile.user.avatarUrl} alt="Foto do perfil"/>}
          <label className="field-label">
            {uploadingPhoto ? "Enviando foto…" : "Foto do perfil"}
            <input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadingPhoto}
              onChange={event=>{
                void uploadPhoto(event.target.files?.[0]);
                event.target.value="";
              }}/>
          </label>
        </div>
        <label className="field-label">Nome completo
          <input className="input" autoComplete="name" value={name} maxLength={120} minLength={3} required onChange={event=>setName(event.target.value)}/>
        </label>
        <label className="field-label">E-mail de acesso
          <input className="input" type="email" value={profile.user.email} readOnly/>
        </label>
      </section>
      <section className="panel av-profile-card">
        <h2>Identificação profissional</h2>
        {profile.professional ? <>
          <label className="field-label">Especialidade
            <input className="input" value={specialty} maxLength={80} onChange={event=>setSpecialty(event.target.value)}/>
          </label>
          <div className="av-profile-registry">
            <label className="field-label">Conselho de classe
              <select className="input" value={council} required={editingRegistry} onChange={event=>setCouncil(event.target.value)}>
                <option value="">Selecione</option>
                {councils.map(item=><option key={item}>{item}</option>)}
              </select>
            </label>
            <label className="field-label">Estado (UF)
              <select className="input" value={state} required={editingRegistry} onChange={event=>setState(event.target.value)}>
                <option value="">Selecione</option>
                {states.map(item=><option key={item}>{item}</option>)}
              </select>
            </label>
            <label className="field-label">Número do conselho
              <input className="input" value={number} maxLength={68} required={editingRegistry}
                placeholder={council==="CRP" ? "Ex.: 06/123456" : "Como consta no registro"}
                onChange={event=>setNumber(event.target.value)}/>
            </label>
          </div>
          {registry && <div className="av-profile-signature">
            <small className="page-sub">{legacyRegistry && !registryReady ? "Registro cadastrado" : "Prévia da assinatura"}</small>
            <strong>{name}</strong>
            <span>{registry}</span>
          </div>}
          <small className="page-sub">O nome e o registro aparecem nos relatórios ao incluir a assinatura profissional.</small>
        </> : <>
          <p className="page-sub">Vincule esta conta a um profissional em Equipe e acessos para preencher o conselho e assinar relatórios.</p>
          {profile.accesses.includes("gestao") && <button type="button" className="btn btn-secondary" onClick={()=>navigate("/admin/configuracoes")}>Abrir Equipe e acessos</button>}
        </>}
      </section>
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
