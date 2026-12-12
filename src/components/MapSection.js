import React, { useEffect, useRef } from 'react';
import { StyleSheet, Text, View, Platform } from 'react-native';
import { Home, MapPin, Eye } from 'lucide-react-native';

// Try to import native maps, fall back if on web
let MapView, Marker, Polyline;
if (Platform.OS !== 'web') {
  try {
    const Maps = require('react-native-maps');
    MapView = Maps.default;
    Marker = Maps.Marker;
    Polyline = Maps.Polyline;
  } catch (e) {
    console.warn('Native react-native-maps could not be loaded. Falling back to Web Leaflet map.', e);
  }
}

const isValidCoord = (pt) => (
  Boolean(pt && typeof pt.lat === 'number' && !isNaN(pt.lat) && typeof pt.lng === 'number' && !isNaN(pt.lng))
);

export default function MapSection({
  homeLocation,
  currentLocation,
  routePoints = [],
  stops = [],
  isTracking,
  replayMode = false, // true when viewing past trip detail
  replayCurrentIndex = 0,
  followMarker = true
}) {
  const mapRef = useRef(null);
  const safeHomeLocation = isValidCoord(homeLocation) ? homeLocation : null;
  const safeCurrentLocation = isValidCoord(currentLocation) ? currentLocation : null;
  const safeRoutePoints = Array.isArray(routePoints) ? routePoints.filter(isValidCoord) : [];
  const safeStops = Array.isArray(stops) ? stops.filter(isValidCoord) : [];

  // Web Leaflet map states
  const mapContainerId = useRef(`map_${Math.floor(Math.random() * 1000000)}`).current;
  const leafletMapRef = useRef(null);
  const markerGroupRef = useRef(null);
  const polylineFullRef = useRef(null);
  const polylineProgressRef = useRef(null);
  const replayMarkerRef = useRef(null);

  // Auto-center map on location changes or replay follow marker (Native only)
  useEffect(() => {
    if (Platform.OS !== 'web' && MapView && mapRef.current) {
      try {
        if (replayMode && safeRoutePoints.length > 0 && followMarker) {
          const idx = Math.max(0, Math.min(replayCurrentIndex, safeRoutePoints.length - 1));
          const target = safeRoutePoints[idx];
          if (isValidCoord(target)) {
            mapRef.current.animateToRegion({
              latitude: target.lat,
              longitude: target.lng,
              latitudeDelta: 0.008,
              longitudeDelta: 0.008,
            }, 300);
          }
        } else if (!replayMode) {
          const target = safeCurrentLocation || safeHomeLocation;
          if (isValidCoord(target)) {
            mapRef.current.animateToRegion({
              latitude: target.lat,
              longitude: target.lng,
              latitudeDelta: 0.01,
              longitudeDelta: 0.01,
            }, 1000);
          }
        }
      } catch (e) {
        console.warn('Map animateToRegion notice:', e);
      }
    }
  }, [currentLocation, homeLocation, replayMode, replayCurrentIndex, followMarker, routePoints]);

  // LEAFLET MAP INTEGRATION FOR WEB
  useEffect(() => {
    if (Platform.OS !== 'web') return;

    // Inject Leaflet CSS
    if (!document.getElementById('leaflet-css')) {
      const link = document.createElement('link');
      link.id = 'leaflet-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    // Inject Leaflet JS
    if (!document.getElementById('leaflet-js')) {
      const script = document.createElement('script');
      script.id = 'leaflet-js';
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      script.onload = () => {
        setupLeafletMap();
      };
      document.head.appendChild(script);
    } else if (window.L) {
      setupLeafletMap();
    }

    // Injected Keyframe Styles for Blinking dot
    if (!document.getElementById('leaflet-blinking-styles')) {
      const style = document.createElement('style');
      style.id = 'leaflet-blinking-styles';
      style.innerHTML = `
        @keyframes pulse-live {
          0% { transform: scale(0.9); opacity: 1; box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.7); }
          70% { transform: scale(1.1); opacity: 0.9; box-shadow: 0 0 0 6px rgba(239, 68, 68, 0); }
          100% { transform: scale(0.9); opacity: 1; box-shadow: 0 0 0 0 rgba(239, 68, 68, 0); }
        }
        @keyframes pulse-replay {
          0% { transform: scale(1.0); opacity: 1; box-shadow: 0 0 0 0 rgba(6, 182, 212, 0.8); }
          70% { transform: scale(1.2); opacity: 0.9; box-shadow: 0 0 0 8px rgba(6, 182, 212, 0); }
          100% { transform: scale(1.0); opacity: 1; box-shadow: 0 0 0 0 rgba(6, 182, 212, 0); }
        }
        .custom-live-dot { animation: pulse-live 1.8s infinite; }
        .custom-replay-dot { animation: pulse-replay 1.5s infinite; }
      `;
      document.head.appendChild(style);
    }

    function setupLeafletMap() {
      const L = window.L;
      if (!L) return;

      const container = document.getElementById(mapContainerId);
      if (!container) return;

      // Initialize map instance if not already done
      if (!leafletMapRef.current) {
        const map = L.map(container, {
          zoomControl: true,
          attributionControl: false
        });
        leafletMapRef.current = map;

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; OpenStreetMap contributors'
        }).addTo(map);

        markerGroupRef.current = L.layerGroup().addTo(map);
      }

      const map = leafletMapRef.current;
      const markerGroup = markerGroupRef.current;

      // Clear old markers
      markerGroup.clearLayers();

      const fitPoints = [];

      // Add Home Location (Green Pin)
      if (safeHomeLocation) {
        fitPoints.push([safeHomeLocation.lat, safeHomeLocation.lng]);
        const homeIcon = L.divIcon({
          html: `<div style="background-color: #10b981; border: 2px solid #0f172a; border-radius: 50%; width: 22px; height: 22px; display: flex; align-items: center; justify-content: center; color: white; font-weight: bold; font-size: 10px; box-shadow: 0 2px 4px rgba(0,0,0,0.5);">H</div>`,
          className: 'leaflet-custom-home',
          iconSize: [22, 22]
        });
        L.marker([safeHomeLocation.lat, safeHomeLocation.lng], { icon: homeIcon })
          .bindPopup(`<b>Home Location</b><br/>${safeHomeLocation.name || 'Saved Home'}`)
          .addTo(markerGroup);
      }

      // Add Stops (Blue Pins)
      safeStops.forEach(stop => {
        fitPoints.push([stop.lat, stop.lng]);
        const stopIcon = L.divIcon({
          html: `<div style="background-color: #3b82f6; border: 2px solid #0f172a; border-radius: 50%; width: 20px; height: 20px; display: flex; align-items: center; justify-content: center; color: white; font-weight: bold; font-size: 9px; box-shadow: 0 2px 4px rgba(0,0,0,0.5);">S</div>`,
          className: 'leaflet-custom-stop',
          iconSize: [20, 20]
        });
        L.marker([stop.lat, stop.lng], { icon: stopIcon })
          .bindPopup(`<b>${stop.placeName || 'Stop'}</b><br/>Duration: ${stop.durationMinutes || 0} mins<br/>Type: ${stop.placeType || 'general'}`)
          .addTo(markerGroup);
      });

      // Add Start & Finish Markers in Replay Mode
      if (replayMode && safeRoutePoints.length > 0) {
        const startPt = safeRoutePoints[0];
        const finishPt = safeRoutePoints[safeRoutePoints.length - 1];

        fitPoints.push([startPt.lat, startPt.lng]);
        const startIcon = L.divIcon({
          html: `<div style="background-color: #10b981; border: 2px solid #ffffff; border-radius: 50%; width: 20px; height: 20px; display: flex; align-items: center; justify-content: center; color: white; font-weight: bold; font-size: 9px;">A</div>`,
          className: 'leaflet-start-icon',
          iconSize: [20, 20]
        });
        L.marker([startPt.lat, startPt.lng], { icon: startIcon })
          .bindPopup('<b>Start Position</b>')
          .addTo(markerGroup);

        if (safeRoutePoints.length > 1) {
          fitPoints.push([finishPt.lat, finishPt.lng]);
          const finishIcon = L.divIcon({
            html: `<div style="background-color: #ef4444; border: 2px solid #ffffff; border-radius: 50%; width: 20px; height: 20px; display: flex; align-items: center; justify-content: center; color: white; font-weight: bold; font-size: 9px;">B</div>`,
            className: 'leaflet-finish-icon',
            iconSize: [20, 20]
          });
          L.marker([finishPt.lat, finishPt.lng], { icon: finishIcon })
            .bindPopup('<b>Finish Position</b>')
            .addTo(markerGroup);
        }
      }

      // Add Replay Moving Marker
      if (replayMode && safeRoutePoints.length > 0) {
        const idx = Math.max(0, Math.min(replayCurrentIndex, safeRoutePoints.length - 1));
        const activePt = safeRoutePoints[idx];

        if (isValidCoord(activePt)) {
          const activeIcon = L.divIcon({
            html: `<div class="custom-replay-dot" style="background-color: #06b6d4; border: 2.5px solid #ffffff; border-radius: 50%; width: 18px; height: 18px; box-shadow: 0 0 10px #06b6d4;"></div>`,
            className: 'leaflet-custom-replay',
            iconSize: [18, 18],
            iconAnchor: [9, 9]
          });

          const speedLabel = typeof activePt.speed === 'number' && !isNaN(activePt.speed)
            ? `${activePt.speed.toFixed(1)} km/h`
            : '0 km/h';
          L.marker([activePt.lat, activePt.lng], { icon: activeIcon })
            .bindPopup(`<b>Replay Marker</b><br/>Speed: ${speedLabel}`)
            .addTo(markerGroup);

          if (followMarker) {
            map.panTo([activePt.lat, activePt.lng], { animate: true, duration: 0.3 });
          }
        }
      }

      // Add Current Live Location (Red Pulse Pin)
      if (!replayMode && safeCurrentLocation) {
        fitPoints.push([safeCurrentLocation.lat, safeCurrentLocation.lng]);
        const liveIcon = L.divIcon({
          html: `<div class="custom-live-dot" style="background-color: #ef4444; border: 2px solid #ffffff; border-radius: 50%; width: 14px; height: 14px;"></div>`,
          className: 'leaflet-custom-live',
          iconSize: [14, 14],
          iconAnchor: [7, 7]
        });
        L.marker([safeCurrentLocation.lat, safeCurrentLocation.lng], { icon: liveIcon })
          .bindPopup('<b>Current Location</b>')
          .addTo(markerGroup);
      }

      // Draw Route Polylines
      if (polylineFullRef.current) {
        map.removeLayer(polylineFullRef.current);
        polylineFullRef.current = null;
      }
      if (polylineProgressRef.current) {
        map.removeLayer(polylineProgressRef.current);
        polylineProgressRef.current = null;
      }

      if (safeRoutePoints.length > 1) {
        const fullCoords = safeRoutePoints.map(p => {
          fitPoints.push([p.lat, p.lng]);
          return [p.lat, p.lng];
        });

        // 1. Background full faint polyline guide
        polylineFullRef.current = L.polyline(fullCoords, {
          color: '#3b82f6',
          weight: 4,
          opacity: replayMode ? 0.35 : 0.85,
          lineJoin: 'round',
          lineCap: 'round'
        }).addTo(map);

        // 2. Traveled active progress polyline
        if (replayMode) {
          const progressCoords = safeRoutePoints.slice(0, Math.min(replayCurrentIndex + 1, safeRoutePoints.length)).map(p => [p.lat, p.lng]);
          if (progressCoords.length > 1) {
            polylineProgressRef.current = L.polyline(progressCoords, {
              color: '#06b6d4',
              weight: 6,
              opacity: 0.95,
              lineJoin: 'round',
              lineCap: 'round'
            }).addTo(map);
          }
        }
      }

      // Auto fit map bounds initial setup
      if (!replayMode && fitPoints.length > 0) {
        const bounds = L.latLngBounds(fitPoints);
        map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
      } else if (replayMode && replayCurrentIndex === 0 && fitPoints.length > 0 && !followMarker) {
        const bounds = L.latLngBounds(fitPoints);
        map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
      } else {
        const initialLat = (replayMode ? safeRoutePoints[0]?.lat : null) || safeCurrentLocation?.lat || safeHomeLocation?.lat || 12.9716;
        const initialLng = (replayMode ? safeRoutePoints[0]?.lng : null) || safeCurrentLocation?.lng || safeHomeLocation?.lng || 77.5946;
        map.setView([initialLat, initialLng], 14);
      }

      // Force Leaflet map tile recalculation on render
      setTimeout(() => {
        if (leafletMapRef.current) {
          leafletMapRef.current.invalidateSize();
        }
      }, 100);
      setTimeout(() => {
        if (leafletMapRef.current) {
          leafletMapRef.current.invalidateSize();
        }
      }, 500);
    }
  }, [currentLocation, homeLocation, routePoints, stops, replayMode, replayCurrentIndex, followMarker]);

  // Clean up Leaflet map instance on unmount
  useEffect(() => {
    return () => {
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
      }
    };
  }, []);

  if (Platform.OS !== 'web' && MapView) {
    // NATIVE GOOGLE MAPS
    const initialRegion = (replayMode && safeRoutePoints.length > 0 ? safeRoutePoints[0] : null)
      || safeCurrentLocation
      || safeHomeLocation
      || { lat: 12.9716, lng: 77.5946 };

    const polylineCoords = safeRoutePoints.map(p => ({
      latitude: p.lat,
      longitude: p.lng
    }));

    const safeReplayIdx = safeRoutePoints.length > 0
      ? Math.max(0, Math.min(replayCurrentIndex, safeRoutePoints.length - 1))
      : 0;
    const activeReplayPoint = safeRoutePoints[safeReplayIdx] || null;
    const progressPolylineCoords = replayMode && polylineCoords.length > 1
      ? polylineCoords.slice(0, safeReplayIdx + 1)
      : [];

    return (
      <View style={styles.container}>
        <MapView
          ref={mapRef}
          style={styles.map}
          initialRegion={{
            latitude: initialRegion.lat,
            longitude: initialRegion.lng,
            latitudeDelta: 0.015,
            longitudeDelta: 0.015,
          }}
          userInterfaceStyle="dark"
        >
          {safeHomeLocation && (
            <Marker
              coordinate={{ latitude: safeHomeLocation.lat, longitude: safeHomeLocation.lng }}
              title="Home"
              description="Your saved home location"
            >
              <View style={[styles.markerContainer, styles.homeMarker]}>
                <Home size={16} color="#fff" />
              </View>
            </Marker>
          )}

          {safeStops.map((stop, idx) => (
            <Marker
              key={stop.id || idx}
              coordinate={{ latitude: stop.lat, longitude: stop.lng }}
              title={stop.placeName || 'Stop'}
              description={`Spent: ${stop.durationMinutes || 0} mins`}
            >
              <View style={[styles.markerContainer, styles.stopMarker]}>
                <MapPin size={16} color="#fff" />
              </View>
            </Marker>
          ))}

          {/* Replay Start & Finish Markers */}
          {replayMode && safeRoutePoints.length > 0 && (
            <>
              <Marker
                coordinate={{ latitude: safeRoutePoints[0].lat, longitude: safeRoutePoints[0].lng }}
                title="Start Position"
              >
                <View style={[styles.markerContainer, styles.startMarker]}>
                  <Text style={styles.startMarkerText}>A</Text>
                </View>
              </Marker>

              {safeRoutePoints.length > 1 && (
                <Marker
                  coordinate={{
                    latitude: safeRoutePoints[safeRoutePoints.length - 1].lat,
                    longitude: safeRoutePoints[safeRoutePoints.length - 1].lng
                  }}
                  title="Finish Position"
                >
                  <View style={[styles.markerContainer, styles.finishMarker]}>
                    <Text style={styles.startMarkerText}>B</Text>
                  </View>
                </Marker>
              )}

              {/* Animated Replay Moving Marker */}
              {activeReplayPoint && (
                <Marker
                  coordinate={{
                    latitude: activeReplayPoint.lat,
                    longitude: activeReplayPoint.lng
                  }}
                  title="Replay Position"
                  description={typeof activeReplayPoint.speed === 'number' && !isNaN(activeReplayPoint.speed) ? `${activeReplayPoint.speed.toFixed(1)} km/h` : '0 km/h'}
                >
                  <View style={styles.replayMarkerOuter}>
                    <View style={styles.replayMarkerInner} />
                  </View>
                </Marker>
              )}
            </>
          )}

          {!replayMode && safeCurrentLocation && (
            <Marker
              coordinate={{ latitude: safeCurrentLocation.lat, longitude: safeCurrentLocation.lng }}
              title="You Are Here"
            >
              <View style={styles.liveMarkerOuter}>
                <View style={styles.liveMarkerInner} />
              </View>
            </Marker>
          )}

          {/* Background Full Polyline */}
          {polylineCoords.length > 1 && (
            <Polyline
              coordinates={polylineCoords}
              strokeColor={replayMode ? 'rgba(59, 130, 246, 0.35)' : '#2563eb'}
              strokeWidth={4}
            />
          )}

          {/* Active Replay Traveled Polyline (must have >= 2 coordinates) */}
          {progressPolylineCoords.length > 1 && (
            <Polyline
              coordinates={progressPolylineCoords}
              strokeColor="#06b6d4"
              strokeWidth={6}
            />
          )}
        </MapView>
      </View>
    );
  }

  // WEB INTERACTIVE LEAFLET OPENSTREETMAP PREVIEW
  return (
    <View style={styles.webContainer}>
      <View style={styles.webMapHeader}>
        <Eye size={14} color="#94a3b8" />
        <Text style={styles.webMapHeaderTitle}>
          {replayMode ? 'Journey Replay Map (OpenStreetMap)' : 'Live Interactive Map (OpenStreetMap)'}
        </Text>
      </View>
      <View style={styles.mapContainerOuter}>
        {/* Leaflet map container div */}
        <div id={mapContainerId} style={{ width: '100%', height: '100%', outline: 'none' }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
  },
  map: {
    width: '100%',
    height: '100%',
  },
  markerContainer: {
    padding: 6,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#0f172a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  homeMarker: {
    backgroundColor: '#10b981',
  },
  stopMarker: {
    backgroundColor: '#3b82f6',
  },
  startMarker: {
    backgroundColor: '#10b981',
    width: 22,
    height: 22,
    borderRadius: 11,
  },
  finishMarker: {
    backgroundColor: '#ef4444',
    width: 22,
    height: 22,
    borderRadius: 11,
  },
  startMarkerText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: 'bold',
  },
  replayMarkerOuter: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(6, 182, 212, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  replayMarkerInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#06b6d4',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  liveMarkerOuter: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(239, 68, 68, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveMarkerInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#ef4444',
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
  webContainer: {
    flex: 1,
    backgroundColor: '#1e293b',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
    marginHorizontal: 16,
    marginVertical: 12,
    overflow: 'hidden',
  },
  webMapHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    backgroundColor: '#0f172a',
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
    gap: 8,
  },
  webMapHeaderTitle: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: 'bold',
  },
  mapContainerOuter: {
    flex: 1,
    position: 'relative',
    minHeight: 250,
    backgroundColor: '#0f172a',
  }
});
