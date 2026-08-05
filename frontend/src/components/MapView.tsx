import React, { useEffect } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import type { Pole, PoleState } from '../types/schema';
import type { IncidentDetail } from '../types/api';

interface Props {
  poles: Array<Pole & { state?: PoleState }>;
  selectedIncident: IncidentDetail | null;
}

const MapUpdater: React.FC<{ selectedIncident: IncidentDetail | null }> = ({ selectedIncident }) => {
  const map = useMap();
  useEffect(() => {
    if (selectedIncident) {
      map.setView([selectedIncident.lat, selectedIncident.lon], 16, { animate: true });
    }
  }, [selectedIncident, map]);
  return null;
};

export const MapView: React.FC<Props> = ({ poles, selectedIncident }) => {
  const getFillColor = (pole: Pole & { state?: PoleState }) => {
    if (pole.state && pole.state.energized === false) {
      return '#ef4444'; // Dark pole = Red
    }
    return '#22c55e'; // Live pole = Green
  };

  const getWeight = (poleId: string) => {
    if (selectedIncident?.boundary_pole_id === poleId) return 4;
    return 1;
  };

  const getColor = (poleId: string) => {
    if (selectedIncident?.boundary_pole_id === poleId) return '#3b82f6'; // Highlight boundary
    return '#333';
  };

  const getDashArray = () => {
    if (selectedIncident?.topology_basis === 'inferred') return '5, 5';
    return undefined;
  };

  return (
    <div className="map-container">
      <MapContainer center={[12.001, 77.001]} zoom={14} scrollWheelZoom={true} style={{ height: '100%', width: '100%', background: '#000' }}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
        />
        <MapUpdater selectedIncident={selectedIncident} />
        
        {poles.map(pole => {
          const isSelectedIncidentPole = selectedIncident?.poles?.some(p => p.pole_id === pole.pole_id);
          // Highlight poles that are part of the selected incident
          const opacity = selectedIncident && !isSelectedIncidentPole ? 0.3 : 1.0;
          
          return (
            <CircleMarker
              key={pole.pole_id}
              center={[pole.lat, pole.lon]}
              radius={isSelectedIncidentPole ? 8 : 4}
              fillColor={getFillColor(pole)}
              fillOpacity={opacity}
              color={getColor(pole.pole_id)}
              weight={getWeight(pole.pole_id)}
              dashArray={isSelectedIncidentPole ? getDashArray() : undefined}
            >
              <Popup>
                <strong>Pole: {pole.pole_id}</strong><br />
                Type: {pole.pole_type}<br />
                Energized: {pole.state?.energized ? 'Yes' : 'No'}<br />
                Device: {pole.current_device_id || 'None'}
              </Popup>
            </CircleMarker>
          );
        })}
      </MapContainer>
    </div>
  );
};
