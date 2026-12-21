import type { Lugar } from '../types';

export interface FontePesquisa { pesquisar(termo: string): Promise<Lugar[]>; }

const MIN_INTERVALO_MS = 1100; // política do Nominatim: no máximo 1 requisição por segundo
let ultima = 0;

async function consultar(caminho: string, params: Record<string, string>) {
  const espera = ultima + MIN_INTERVALO_MS - Date.now();
  if (espera > 0) await new Promise((r) => setTimeout(r, espera));
  ultima = Date.now();
  const url = new URL(`https://nominatim.openstreetmap.org/${caminho}`);
  url.search = new URLSearchParams({ format: 'jsonv2', 'accept-language': 'pt-BR', ...params }).toString();
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`O serviço de pesquisa respondeu com erro ${resp.status}.`);
  return resp.json();
}

export const nominatim: FontePesquisa = {
  async pesquisar(termo) {
    const dados: any[] = await consultar('search', { q: termo, limit: '8' });
    return dados.map((d) => {
      const partes = String(d.display_name).split(', ');
      return {
        id: `osm-${d.osm_type}-${d.osm_id}`, nome: d.name || partes[0], endereco: partes.slice(1).join(', ') || partes[0],
        latitude: parseFloat(d.lat), longitude: parseFloat(d.lon), origem: 'OpenStreetMap', place_id: `${d.osm_type}/${d.osm_id}`,
      };
    });
  },
};

// Sugestão de nome/endereço para um ponto tocado no mapa (só quando o usuário toca).
export async function reverso(lat: number, lon: number): Promise<{ nome: string; endereco: string }> {
  const d = await consultar('reverse', { lat: String(lat), lon: String(lon), zoom: '18' });
  return { nome: d.name || '', endereco: d.display_name || '' };
}
