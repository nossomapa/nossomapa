import { useEffect, useState, FormEvent } from 'react';
import MapView from './components/MapView';
import type { Lugar } from './types';
import { nominatim, reverso } from './services/nominatim';
import * as Drive from './services/drive';

type Novo = { latitude: number; longitude: number; nome: string; endereco: string; buscando: boolean };

export default function App() {
  const [fase, setFase] = useState<'inicio' | 'login' | 'ok'>('inicio');
  const [sinc, setSinc] = useState<'ok' | 'ocupado' | 'erro'>('ocupado');
  const [lugares, setLugares] = useState<Lugar[]>([]);
  const [termo, setTermo] = useState('');
  const [filtro, setFiltro] = useState('');
  const [resultados, setResultados] = useState<Lugar[] | null>(null);
  const [escolhido, setEscolhido] = useState<Lugar | null>(null);
  const [listaAberta, setListaAberta] = useState(false);
  const [nomeEdit, setNomeEdit] = useState('');
  const [novo, setNovo] = useState<Novo | null>(null);
  const [erro, setErro] = useState('');
  const [foco, setFoco] = useState<{ id: string } | null>(null);
  const [painel, setPainel] = useState(false);

  function tratar(e: unknown) {
    const d = e instanceof Drive.ErroDrive ? e : null;
    setSinc('erro'); setErro(d ? d.message : e instanceof Error ? e.message : 'Algo deu errado. Tente novamente.');
    if (d?.tipo === 'auth') setFase('login');
  }

  async function conectar(silencioso = false) {
    setErro(''); setSinc('ocupado');
    try { await Drive.entrar(silencioso); setFase('ok'); setLugares(await Drive.carregar()); setSinc('ok'); }
    catch (e) { if (silencioso && e instanceof Drive.ErroDrive && e.tipo === 'auth') { setFase('login'); setErro(''); setSinc('ok'); } else tratar(e); }
  }

  async function recarregar() {
    setErro(''); setSinc('ocupado');
    try { setLugares(await Drive.carregar()); setSinc('ok'); } catch (e) { tratar(e); }
  }

  useEffect(() => { if (localStorage.getItem('logado')) conectar(true); else setFase('login'); }, []);

  async function persistir(nova: Lugar[]) {
    setSinc('ocupado'); setErro('');
    try { await Drive.salvar(nova); setLugares(nova); setSinc('ok'); return true; } catch (e) { tratar(e); return false; }
  }

  const jaExiste = (l: Lugar) => lugares.some((x) => x.origem === l.origem && x.place_id === l.place_id);

  async function pesquisar(e: FormEvent) {
    e.preventDefault();
    if (!termo.trim() || sinc === 'ocupado') return;
    setErro(''); setEscolhido(null); setNovo(null); setPainel(true); setListaAberta(false);
    try { setResultados(await nominatim.pesquisar(termo.trim())); } catch (err) { tratar(err); setResultados(null); }
  }

  async function adicionar(l: Lugar) {
    if (jaExiste(l) || !(await persistir([...lugares, l]))) return;
    setFoco({ id: l.id }); setEscolhido(null); setNovo(null); setResultados(null); setTermo(''); setPainel(false);
  }

  async function aoTocarMapa(latitude: number, longitude: number) {
    setNovo({ latitude, longitude, nome: '', endereco: '', buscando: true }); setEscolhido(null); setResultados(null); setPainel(true); setListaAberta(false);
    try { const s = await reverso(latitude, longitude); setNovo((n) => n && { ...n, nome: n.nome || s.nome, endereco: s.endereco, buscando: false }); }
    catch { setNovo((n) => n && { ...n, buscando: false }); }
  }

  function salvarNovo(e: FormEvent) {
    e.preventDefault();
    if (!novo || !novo.nome.trim()) return;
    const id = `manual-${Date.now()}`;
    adicionar({ id, nome: novo.nome.trim(), endereco: novo.endereco || `${novo.latitude.toFixed(5)}, ${novo.longitude.toFixed(5)}`,
      latitude: novo.latitude, longitude: novo.longitude, origem: 'Manual', place_id: id });
  }

  function excluir(l: Lugar) { if (window.confirm(`Excluir "${l.nome}" dos seus lugares?`)) persistir(lugares.filter((x) => x.id !== l.id)); }

  function renomear(l: Lugar) {
    const nome = window.prompt('Novo nome do lugar:', l.nome)?.trim();
    if (nome && nome !== l.nome) persistir(lugares.map((x) => (x.id === l.id ? { ...x, nome } : x)));
  }

  function exportar() {
    const blob = new Blob([JSON.stringify({ versao: 1, lugares }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'lugares-backup.json'; a.click(); URL.revokeObjectURL(a.href);
  }

  if (fase !== 'ok') return (
    <main className="entrada">
      <h1>NossoMapa</h1>
      <p>Seus lugares ficam salvos no seu Google Drive, em uma pasta só deste app.</p>
      {fase === 'inicio' ? <p>Conectando…</p> : <button className="primario" onClick={() => conectar()}>Entrar com Google</button>}
      {erro && <p className="erro" role="alert">{erro}</p>}
    </main>
  );

  const q = filtro.trim().toLowerCase();
  const lista = lugares.filter((l) => !q || `${l.nome} ${l.endereco}`.toLowerCase().includes(q));
  const previa = novo ?? escolhido;
  const aberta = listaAberta || lugares.length === 0;

  return (
    <div className="app">
      <header className="topo">
        <h1>NossoMapa</h1>
        <form onSubmit={pesquisar} className="busca">
          <input value={termo} onChange={(e) => setTermo(e.target.value)} placeholder="Digite o nome do lugar que deseja adicionar..." aria-label="Nome do lugar" />
          <button className="primario" disabled={sinc === 'ocupado'}>Pesquisar</button>
        </form>
        <span className={`status ${sinc}`} role="status">{sinc === 'ocupado' ? 'Sincronizando…' : sinc === 'ok' ? 'Sincronizado' : 'Erro'}</span>
        <button className="sair" onClick={() => { Drive.sair(); setLugares([]); setFase('login'); }}>Sair</button>
      </header>

      <MapView lugares={lugares} foco={foco} previa={previa} onPonto={aoTocarMapa} />

      <button className="abrir" onClick={() => setPainel((p) => !p)}>{painel ? 'Ver mapa' : `Meus lugares (${lugares.length})`}</button>

      <aside className={`lateral ${painel ? 'aberta' : ''}`}>
        {erro && <div className="banner" role="alert">{erro} <button onClick={recarregar}>Tentar novamente</button></div>}
        {novo && (
          <section>
            <h2>Novo lugar</h2>
            <form onSubmit={salvarNovo} className="campo">
              <label>Nome do lugar (obrigatório)
                <input value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} placeholder={novo.buscando ? 'Buscando sugestão…' : 'Ex.: Padaria do seu Zé'} required autoFocus />
              </label>
              <p className="vazio">{novo.endereco || 'Endereço não encontrado; será salvo com as coordenadas.'}</p>
              <button className="primario" disabled={!novo.nome.trim() || sinc === 'ocupado'}>Adicionar aos meus lugares</button>
              <button type="button" onClick={() => setNovo(null)}>Cancelar</button>
            </form>
          </section>
        )}
        {resultados && (
          <section>
            <h2>Resultados</h2>
            {resultados.length === 0 && <p className="vazio">Nada encontrado. Tente incluir a cidade ou toque e segure no mapa para marcar o local.</p>}
            <ul>
              {resultados.map((r) => (
                <li key={r.id} className={escolhido?.id === r.id ? 'sel' : ''}>
                  <button className="item" onClick={() => { setEscolhido(r); setNomeEdit(r.nome); }}><strong>{r.nome}</strong><span>{r.endereco}</span></button>
                  {escolhido?.id === r.id && (jaExiste(r) ? <p className="vazio">Este lugar já está nos seus lugares.</p>
                    : <div className="campo">
                        <label>Nome do lugar (você pode alterar)
                          <input value={nomeEdit} onChange={(e) => setNomeEdit(e.target.value)} placeholder="Ex.: Padaria do seu Zé" />
                        </label>
                        <button className="primario" disabled={sinc === 'ocupado' || !nomeEdit.trim()} onClick={() => adicionar({ ...r, nome: nomeEdit.trim() })}>Adicionar aos meus lugares</button>
                      </div>)}
                </li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <button className="cabecalho" aria-expanded={aberta} onClick={() => setListaAberta(!listaAberta)}>
            <span>Meus Lugares ({lugares.length})</span><span aria-hidden="true">{aberta ? '▾' : '▸'}</span>
          </button>
          {aberta && (<>
          <input className="filtro" value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Filtrar por nome ou endereço" aria-label="Filtrar lugares" />
          {lugares.length === 0 && <p className="vazio">Pesquise um lugar acima, ou toque e segure no mapa, para começar.</p>}
          <ul>
            {lista.map((l) => (
              <li key={l.id}>
                <div className="item"><strong>{l.nome}</strong><span>{l.endereco}</span></div>
                <div className="acoes">
                  <button onClick={() => { setFoco({ id: l.id }); setPainel(false); }}>Localizar no mapa</button>
                  <button disabled={sinc === 'ocupado'} onClick={() => renomear(l)}>Renomear</button>
                  <button className="perigo" disabled={sinc === 'ocupado'} onClick={() => excluir(l)}>Excluir</button>
                </div>
              </li>
            ))}
          </ul>
          <button className="exportar" onClick={exportar}>Exportar backup (JSON)</button>
          </>)}
        </section>
      </aside>
    </div>
  );
}
