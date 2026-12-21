import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import type { Lugar } from '../types';

interface Props { lugares: Lugar[]; foco: { id: string } | null; previa: { latitude: number; longitude: number } | null; onPonto: (lat: number, lng: number) => void; }

const pino = (cls: string) =>
  L.divIcon({ className: '', html: `<div class="pino ${cls}"></div>`, iconSize: [28, 36], iconAnchor: [14, 34], popupAnchor: [0, -30] });
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export default function MapView({ lugares, foco, previa, onPonto }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map>();
  const camada = useRef<any>();
  const marcadores = useRef(new Map<string, L.Marker>());
  const previaRef = useRef<L.Marker>();
  const aoTocar = useRef(onPonto);
  aoTocar.current = onPonto;

  useEffect(() => {
    const m = L.map(el.current!).setView([-14.2, -51.9], 4);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; contribuidores do <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    camada.current = (L as any).markerClusterGroup({ maxClusterRadius: 50 }).addTo(m);
    m.on('contextmenu', (e: L.LeafletMouseEvent) => aoTocar.current(e.latlng.lat, e.latlng.lng)); // toque longo / botão direito
    mapa.current = m;
    return () => { m.remove(); };
  }, []);

  useEffect(() => {
    camada.current.clearLayers(); marcadores.current.clear();
    lugares.forEach((l) => {
      const mk = L.marker([l.latitude, l.longitude], { icon: pino('salvo') }).bindPopup(`<strong>${esc(l.nome)}</strong><br>${esc(l.endereco)}`);
      camada.current.addLayer(mk); marcadores.current.set(l.id, mk);
    });
    if (lugares.length) mapa.current!.fitBounds(L.latLngBounds(lugares.map((l) => [l.latitude, l.longitude])), { padding: [50, 50], maxZoom: 15 });
  }, [lugares]);

  useEffect(() => {
    const mk = foco ? marcadores.current.get(foco.id) : undefined;
    if (mk) camada.current.zoomToShowLayer(mk, () => { mapa.current!.flyTo(mk.getLatLng(), Math.max(mapa.current!.getZoom(), 16)); mk.openPopup(); });
  }, [foco]);

  useEffect(() => {
    previaRef.current?.remove(); previaRef.current = undefined;
    if (previa) {
      previaRef.current = L.marker([previa.latitude, previa.longitude], { icon: pino('previa') }).addTo(mapa.current!);
      mapa.current!.flyTo([previa.latitude, previa.longitude], 16);
    }
  }, [previa]);

  return <div ref={el} className="mapa" role="application" aria-label="Mapa de lugares" />;
}
