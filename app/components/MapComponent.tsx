'use client';

import { useEffect, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

interface MapComponentProps {
  address: string;
}

export default function MapComponent({ address }: MapComponentProps) {
  const [coordinates, setCoordinates] = useState<[number, number] | null>(null);
  const [loading, setLoading] = useState(true);
  const [mapId] = useState(() => `map-${Math.random().toString(36).substr(2, 9)}`);

  useEffect(() => {
    if (!address) return;
    setLoading(true);

    // Free Nominatim OpenStreetMap Geocoding API
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(address)}&limit=1`;
    
    fetch(url, {
      headers: {
        'Accept-Language': 'it,en',
        'User-Agent': 'VFQ-Mobile-Outing-App' // Nominatim asks for a custom User-Agent
      }
    })
      .then(res => res.json())
      .then(data => {
        if (data && data.length > 0) {
          const lat = parseFloat(data[0].lat);
          const lon = parseFloat(data[0].lon);
          setCoordinates([lat, lon]);
        }
      })
      .catch(err => console.error('Geocoding error:', err))
      .finally(() => setLoading(false));
  }, [address]);

  useEffect(() => {
    if (!coordinates) return;

    // Fix default marker icon path issue in Leaflet + Next.js build
    const DefaultIcon = L.icon({
      iconUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon.png',
      shadowUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png',
      iconSize: [25, 41],
      iconAnchor: [12, 41],
      popupAnchor: [1, -34],
    });
    L.Marker.prototype.options.icon = DefaultIcon;

    // Initialize map
    const map = L.map(mapId, {
      zoomControl: false, // Cleaner UI, we will add zoom controls top-right
    }).setView(coordinates, 15);

    // Add beautiful dark tiles (fitting the modern liquid glass dark theme)
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
      maxZoom: 20
    }).addTo(map);

    // Add marker
    L.marker(coordinates).addTo(map);

    // Add custom zoom control top right
    L.control.zoom({ position: 'topright' }).addTo(map);

    return () => {
      map.remove();
    };
  }, [coordinates, mapId]);

  if (loading) {
    return (
      <div className="glass-card skeleton" style={{ height: '180px', borderRadius: 'var(--glass-radius-sm)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <span className="spinner" />
      </div>
    );
  }

  if (!coordinates) {
    return null;
  }

  return (
    <div 
      className="glass-card" 
      style={{ 
        height: '180px', 
        borderRadius: 'var(--glass-radius-sm)', 
        overflow: 'hidden', 
        position: 'relative',
        zIndex: 1
      }}
    >
      <div id={mapId} style={{ width: '100%', height: '100%' }} />
    </div>
  );
}
