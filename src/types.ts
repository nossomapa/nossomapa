// Formato de cada item de "lugares.json" (seção 5 do projeto).
export interface Lugar {
  id: string;
  nome: string;
  endereco: string;
  latitude: number;
  longitude: number;
  origem: string;
  place_id: string;
}
