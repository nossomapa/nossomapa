import { CLIENT_ID, NOME_PASTA } from '../config';
import type { Lugar } from '../types';
declare const google: any;

const ESCOPO = 'https://www.googleapis.com/auth/drive.file'; // só arquivos criados por este app
const API = 'https://www.googleapis.com/drive/v3';
const UP = 'https://www.googleapis.com/upload/drive/v3';

export class ErroDrive extends Error {
  constructor(msg: string, public tipo: 'auth' | 'conflito' | 'rede' | 'dados' = 'rede') { super(msg); }
}

let token = ''; let expira = 0;
const ids = { pasta: '', lugares: '', backup: '' };
let versaoLocal = ''; let conteudoAtual = '';

function carregarGIS() {
  return new Promise<void>((ok, falha) => {
    if ((window as any).google?.accounts) return ok();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.onload = () => ok();
    s.onerror = () => falha(new ErroDrive('Não foi possível carregar o login do Google. Verifique a internet.'));
    document.head.appendChild(s);
  });
}

export async function entrar(silencioso = false) {
  await carregarGIS();
  return new Promise<void>((ok, falha) => {
    const c = google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID, scope: ESCOPO,
      callback: (r: any) => {
        if (r.error || !r.access_token) return falha(new ErroDrive('Login não concluído.', 'auth'));
        token = r.access_token; expira = Date.now() + (r.expires_in - 60) * 1000;
        localStorage.setItem('logado', '1'); ok();
      },
      error_callback: () => falha(new ErroDrive('Login cancelado ou bloqueado pelo navegador.', 'auth')),
    });
    c.requestAccessToken({ prompt: silencioso ? 'none' : '' });
  });
}

export function sair() {
  if (token && (window as any).google?.accounts) google.accounts.oauth2.revoke(token, () => {});
  token = ''; localStorage.removeItem('logado');
  ids.pasta = ids.lugares = ids.backup = '';
}

async function req(url: string, init: RequestInit = {}) {
  if (Date.now() > expira) await entrar(true);
  let r: Response;
  try { r = await fetch(url, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${token}` } }); }
  catch { throw new ErroDrive('Sem conexão com o Google Drive. Verifique a internet e tente de novo.'); }
  if (r.status === 401) throw new ErroDrive('Sessão expirada. Entre novamente.', 'auth');
  if (!r.ok) throw new ErroDrive(`O Google Drive respondeu com erro ${r.status}.`);
  return r;
}

async function achar(q: string): Promise<string> {
  const r = await req(`${API}/files?q=${encodeURIComponent(q)}&fields=files(id)&spaces=drive`);
  return (await r.json()).files?.[0]?.id || '';
}

async function criarPasta(): Promise<string> {
  const r = await req(`${API}/files?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: NOME_PASTA, mimeType: 'application/vnd.google-apps.folder' }) });
  return (await r.json()).id;
}

async function criarArquivo(name: string, conteudo: string): Promise<string> {
  const b = 'mapa' + Date.now();
  const corpo = `--${b}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify({ name, parents: [ids.pasta] })}\r\n` +
    `--${b}\r\nContent-Type: application/json\r\n\r\n${conteudo}\r\n--${b}--`;
  const r = await req(`${UP}/files?uploadType=multipart&fields=id`, { method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${b}` }, body: corpo });
  return (await r.json()).id;
}

async function gravar(id: string, conteudo: string): Promise<string> {
  const r = await req(`${UP}/files/${id}?uploadType=media&fields=md5Checksum`, { method: 'PATCH',
    headers: { 'Content-Type': 'application/json' }, body: conteudo });
  return (await r.json()).md5Checksum;
}

async function versaoRemota(): Promise<string> {
  const r = await req(`${API}/files/${ids.lugares}?fields=md5Checksum`);
  return (await r.json()).md5Checksum;
}

function validar(d: any): Lugar[] {
  const ok = d && typeof d === 'object' && Array.isArray(d.lugares) && d.lugares.every((l: any) =>
    l && typeof l.id === 'string' && typeof l.nome === 'string' && typeof l.endereco === 'string' &&
    Number.isFinite(l.latitude) && Number.isFinite(l.longitude) && typeof l.origem === 'string' && typeof l.place_id === 'string');
  if (!ok) throw new ErroDrive('O arquivo lugares.json está em formato inesperado. Nada foi alterado; confira o arquivo no Drive.', 'dados');
  return d.lugares;
}

// Localiza (ou cria) a pasta e os arquivos e devolve os lugares salvos.
export async function carregar(): Promise<Lugar[]> {
  const vazio = JSON.stringify({ versao: 1, lugares: [] });
  ids.pasta = ids.pasta || (await achar(`name='${NOME_PASTA}' and mimeType='application/vnd.google-apps.folder' and trashed=false`)) || (await criarPasta());
  const nos = (n: string) => `name='${n}' and '${ids.pasta}' in parents and trashed=false`;
  ids.lugares = (await achar(nos('lugares.json'))) || (await criarArquivo('lugares.json', vazio));
  ids.backup = (await achar(nos('backup.json'))) || (await criarArquivo('backup.json', vazio));
  versaoLocal = await versaoRemota();
  const dados = await (await req(`${API}/files/${ids.lugares}?alt=media`)).json().catch(() => null);
  const lugares = validar(dados);
  conteudoAtual = JSON.stringify({ versao: 1, lugares }, null, 2);
  return lugares;
}

// Antes de gravar: confere se o arquivo mudou, copia o estado atual para o backup e só então grava.
export async function salvar(lugares: Lugar[]) {
  if ((await versaoRemota()) !== versaoLocal)
    throw new ErroDrive('O arquivo foi alterado em outro aparelho. Recarregue para ver as mudanças antes de salvar.', 'conflito');
  await gravar(ids.backup, conteudoAtual);
  const novo = JSON.stringify({ versao: 1, lugares }, null, 2);
  versaoLocal = await gravar(ids.lugares, novo);
  conteudoAtual = novo;
}
