import React, { useEffect, useRef, useState, useMemo } from 'react';
import { StyleSheet, Text, View, Platform, Image, TouchableOpacity, PanResponder, ActivityIndicator } from 'react-native';
import { Home, MapPin, Eye, Plus, Minus, Crosshair } from 'lucide-react-native';
import Svg, { Polyline as SvgPolyline } from 'react-native-svg';
import * as Location from 'expo-location';
import { ensureLocationServicesReady } from '../utils/location';

// Try to import native maps, fall back if unavailable or unconfigured on Android
let MapView, Marker, Polyline;
if (Platform.OS !== 'web') {
  try {
    const Maps = require('react-native-maps');
    MapView = Maps.default;
    Marker = Maps.Marker;
    Polyline = Maps.Polyline;
  } catch (e) {
    console.warn('Native react-native-maps could not be loaded. Using OpenStreetMap fallback.', e);
  }
}

let Constants = null;
try {
  Constants = require('expo-constants').default;
} catch {}

function hasAndroidGoogleMapsKey() {
  try {
    const cfg = Constants?.expoConfig || Constants?.manifest2?.extra?.expoClient || Constants?.manifest;
    return Boolean(cfg?.android?.config?.googleMaps?.apiKey);
  } catch {
    return false;
  }
}

class MapErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error) {
    console.warn('Native MapView crashed, switching to OpenStreetMap fallback:', error);
  }
  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

const TILE_SIZE = 256;

function latLngToWorldPx(lat, lng, zoom) {
  const safeLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * scale;
  const sinLat = Math.sin((safeLat * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function worldPxToLatLng(px, py, zoom) {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const lng = (px / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * py) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return {
    lat: Math.max(-85.0511, Math.min(85.0511, lat)),
    lng: ((lng + 540) % 360) - 180,
  };
}

const isValidCoord = (pt) => (
  Boolean(pt && typeof pt.lat === 'number' && !isNaN(pt.lat) && typeof pt.lng === 'number' && !isNaN(pt.lng))
);

function NativeOsmTileMap({
  homeLocation,
  currentLocation,
  routePoints,
  stops,
  replayMode,
  replayCurrentIndex,
  followMarker,
  onLocationFound,
}) {
  const defaultTarget = (replayMode && routePoints.length > 0 ? routePoints[0] : null)
    || currentLocation
    || homeLocation
    || { lat: 12.9716, lng: 77.5946 };

  const [zoom, setZoom] = useState(14);
  const [center, setCenter] = useState({ lat: defaultTarget.lat, lng: defaultTarget.lng });
  const [viewSize, setViewSize] = useState({ width: 340, height: 340 });
  const [isLocating, setIsLocating] = useState(false);
  const hasCenteredRef = useRef(false);
  const panStartPxRef = useRef(null);
  const centerRef = useRef(center);
  const zoomRef = useRef(zoom);

  useEffect(() => { centerRef.current = center; }, [center]);
  useEffect(() => { zoomRef.current = zoom; }, [zoom]);

  // Auto-follow live GPS on first fix or replay active point
  useEffect(() => {
    if (replayMode && routePoints.length > 0 && followMarker) {
      const idx = Math.max(0, Math.min(replayCurrentIndex, routePoints.length - 1));
      const target = routePoints[idx];
      if (isValidCoord(target)) {
        setCenter({ lat: target.lat, lng: target.lng });
      }
      return;
    }
    if (!hasCenteredRef.current && (currentLocation || homeLocation || routePoints.length > 0)) {
      const target = currentLocation || routePoints[0] || homeLocation;
      if (isValidCoord(target)) {
        hasCenteredRef.current = true;
        setCenter({ lat: target.lat, lng: target.lng });
      }
    }
  }, [currentLocation, homeLocation, routePoints, replayMode, replayCurrentIndex, followMarker]);

  const panResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_, gs) => Math.abs(gs.dx) > 4 || Math.abs(gs.dy) > 4,
    onPanResponderGrant: () => {
      panStartPxRef.current = latLngToWorldPx(centerRef.current.lat, centerRef.current.lng, zoomRef.current);
    },
    onPanResponderMove: (_, gestureState) => {
      if (!panStartPxRef.current) return;
      const next = worldPxToLatLng(
        panStartPxRef.current.x - gestureState.dx,
        panStartPxRef.current.y - gestureState.dy,
        zoomRef.current
      );
      setCenter(next);
    },
    onPanResponderRelease: () => {
      panStartPxRef.current = null;
    },
  }), []);

  const viewW = Math.max(100, viewSize.width);
  const viewH = Math.max(100, viewSize.height);
  const centerPx = latLngToWorldPx(center.lat, center.lng, zoom);
  const originX = centerPx.x - viewW / 2;
  const originY = centerPx.y - viewH / 2;

  const projectPoint = (pt) => {
    const wp = latLngToWorldPx(pt.lat, pt.lng, zoom);
    return { x: wp.x - originX, y: wp.y - originY };
  };

  // Build visible street map tiles (ArcGIS World Street Map allows mobile clients cleanly)
  const nTiles = Math.pow(2, zoom);
  const minTx = Math.floor(originX / TILE_SIZE);
  const maxTx = Math.floor((originX + viewW) / TILE_SIZE);
  const minTy = Math.floor(originY / TILE_SIZE);
  const maxTy = Math.floor((originY + viewH) / TILE_SIZE);
  const tiles = [];
  for (let tx = minTx; tx <= maxTx; tx++) {
    for (let ty = minTy; ty <= maxTy; ty++) {
      if (ty < 0 || ty >= nTiles) continue;
      const wrappedTx = ((tx % nTiles) + nTiles) % nTiles;
      tiles.push({
        key: `${zoom}_${tx}_${ty}`,
        left: tx * TILE_SIZE - originX,
        top: ty * TILE_SIZE - originY,
        uri: `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${zoom}/${ty}/${wrappedTx}`,
      });
    }
  }

  const fullSvgPoints = routePoints
    .map(projectPoint)
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');

  const safeReplayIdx = routePoints.length > 0
    ? Math.max(0, Math.min(replayCurrentIndex, routePoints.length - 1))
    : 0;
  const activeReplayPoint = replayMode && routePoints.length > 0 ? routePoints[safeReplayIdx] : null;
  const progressSvgPoints = replayMode && routePoints.length > 1
    ? routePoints.slice(0, safeReplayIdx + 1).map(projectPoint).map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
    : '';

  const recenterMap = async () => {
    if (replayMode && activeReplayPoint) {
      setCenter({ lat: activeReplayPoint.lat, lng: activeReplayPoint.lng });
      return;
    }

    if (isLocating) return;
    setIsLocating(true);
    try {
      const gpsCheck = await ensureLocationServicesReady();
      if (gpsCheck && gpsCheck.ready) {
        let pos = null;
        try {
          pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        } catch {
          pos = await Location.getLastKnownPositionAsync();
        }
        if (pos && pos.coords && typeof pos.coords.latitude === 'number' && typeof pos.coords.longitude === 'number') {
          const resolved = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          setCenter(resolved);
          setZoom((z) => Math.max(z, 15));
          if (typeof onLocationFound === 'function') {
            onLocationFound(resolved);
          }
          return;
        }
      }
      const fallback = activeReplayPoint || currentLocation || routePoints[0] || homeLocation;
      if (isValidCoord(fallback)) {
        setCenter({ lat: fallback.lat, lng: fallback.lng });
      }
    } catch (e) {
      console.warn('Map recenter location error:', e);
    } finally {
      setIsLocating(false);
    }
  };

  return (
    <View style={styles.webContainer}>
      <View style={styles.webMapHeader}>
        <Eye size={14} color="#94a3b8" />
        <Text style={styles.webMapHeaderTitle}>
          {replayMode ? 'Journey Replay Map (OpenStreetMap)' : 'Live Interactive Map (OpenStreetMap)'}
        </Text>
      </View>
      <View
        style={styles.mapContainerOuter}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          if (width > 0 && height > 0) setViewSize({ width, height });
        }}
      >
        <View style={StyleSheet.absoluteFill} {...panResponder.panHandlers}>
          {tiles.map((t) => (
            <Image
              key={t.key}
              source={{ uri: t.uri }}
              style={{
                position: 'absolute',
                left: t.left,
                top: t.top,
                width: TILE_SIZE,
                height: TILE_SIZE,
              }}
              resizeMode="cover"
            />
          ))}

          {/* Route & Replay Polylines */}
          {(routePoints.length > 1) && (
            <Svg width={viewW} height={viewH} style={StyleSheet.absoluteFill} pointerEvents="none">
              <SvgPolyline
                points={fullSvgPoints}
                fill="none"
                stroke={replayMode ? 'rgba(59, 130, 246, 0.55)' : '#2563eb'}
                strokeWidth={4}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {replayMode && safeReplayIdx > 0 && progressSvgPoints.length > 0 && (
                <SvgPolyline
                  points={progressSvgPoints}
                  fill="none"
                  stroke="#06b6d4"
                  strokeWidth={5.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </Svg>
          )}

          {/* Home Pin */}
          {homeLocation && (() => {
            const p = projectPoint(homeLocation);
            return (
              <View style={[styles.nativePinAnchor, { left: p.x - 14, top: p.y - 14 }]} pointerEvents="none">
                <View style={[styles.markerContainer, styles.homeMarker, { padding: 4 }]}>
                  <Home size={13} color="#fff" />
                </View>
              </View>
            );
          })()}

          {/* Stops Pins */}
          {stops.map((stop, idx) => {
            const p = projectPoint(stop);
            return (
              <View key={stop.id || idx} style={[styles.nativePinAnchor, { left: p.x - 12, top: p.y - 12 }]} pointerEvents="none">
                <View style={[styles.markerContainer, styles.stopMarker, { padding: 3 }]}>
                  <MapPin size={12} color="#fff" />
                </View>
              </View>
            );
          })}

          {/* Replay Start / Finish / Moving Marker */}
          {replayMode && routePoints.length > 0 && (() => {
            const sp = projectPoint(routePoints[0]);
            const fp = routePoints.length > 1 ? projectPoint(routePoints[routePoints.length - 1]) : null;
            const rp = activeReplayPoint ? projectPoint(activeReplayPoint) : null;
            return (
              <>
                <View style={[styles.nativePinAnchor, { left: sp.x - 11, top: sp.y - 11 }]} pointerEvents="none">
                  <View style={[styles.markerContainer, styles.startMarker]}>
                    <Text style={styles.startMarkerText}>A</Text>
                  </View>
                </View>
                {fp && (
                  <View style={[styles.nativePinAnchor, { left: fp.x - 11, top: fp.y - 11 }]} pointerEvents="none">
                    <View style={[styles.markerContainer, styles.finishMarker]}>
                      <Text style={styles.startMarkerText}>B</Text>
                    </View>
                  </View>
                )}
                {rp && (
                  <View style={[styles.nativePinAnchor, { left: rp.x - 13, top: rp.y - 13 }]} pointerEvents="none">
                    <View style={styles.replayMarkerOuter}>
                      <View style={styles.replayMarkerInner} />
                    </View>
                  </View>
                )}
              </>
            );
          })()}

          {/* Live GPS Dot */}
          {!replayMode && currentLocation && (() => {
            const lp = projectPoint(currentLocation);
            return (
              <View style={[styles.nativePinAnchor, { left: lp.x - 12, top: lp.y - 12 }]} pointerEvents="none">
                <View style={styles.liveMarkerOuter}>
                  <View style={styles.liveMarkerInner} />
                </View>
              </View>
            );
          })()}
        </View>

        {/* Zoom & Location Controls (outside PanResponder layer so taps always fire cleanly) */}
        <View style={styles.nativeMapControls} pointerEvents="box-none">
          <TouchableOpacity style={styles.nativeMapBtn} onPress={() => setZoom((z) => Math.min(18, z + 1))} activeOpacity={0.8}>
            <Plus size={16} color="#f8fafc" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.nativeMapBtn} onPress={() => setZoom((z) => Math.max(3, z - 1))} activeOpacity={0.8}>
            <Minus size={16} color="#f8fafc" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.nativeMapBtn}
            onPress={recenterMap}
            disabled={isLocating}
            activeOpacity={0.8}
            accessibilityLabel="Center on my location"
          >
            {isLocating ? (
              <ActivityIndicator size="small" color="#38bdf8" />
            ) : (
              <Crosshair size={15} color="#38bdf8" />
            )}
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

export default function MapSection({
  homeLocation,
  currentLocation,
  routePoints = [],
  stops = [],
  isTracking,
  replayMode = false, // true when viewing past trip detail
  replayCurrentIndex = 0,
  followMarker = true,
  onLocationFound,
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

  if (Platform.OS !== 'web') {
    const fallbackOsmMap = (
      <NativeOsmTileMap
        homeLocation={safeHomeLocation}
        currentLocation={safeCurrentLocation}
        routePoints={safeRoutePoints}
        stops={safeStops}
        replayMode={replayMode}
        replayCurrentIndex={replayCurrentIndex}
        followMarker={followMarker}
        onLocationFound={onLocationFound}
      />
    );

    const canUseNativeMapView = Boolean(
      MapView && (Platform.OS === 'ios' || hasAndroidGoogleMapsKey())
    );

    if (!canUseNativeMapView) {
      return fallbackOsmMap;
    }

    // NATIVE APPLE/GOOGLE MAPS (only when API key / Apple Maps provider is available)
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
      <MapErrorBoundary fallback={fallbackOsmMap}>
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
      </MapErrorBoundary>
    );
  }

  // WEB INTERACTIVE LEAFLET OPENSTREETMAP PREVIEW
  const handleWebLocate = () => {
    if (replayMode && safeRoutePoints.length > 0 && leafletMapRef.current) {
      const idx = Math.max(0, Math.min(replayCurrentIndex, safeRoutePoints.length - 1));
      const target = safeRoutePoints[idx];
      if (isValidCoord(target)) {
        leafletMapRef.current.setView([target.lat, target.lng], 15);
      }
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const resolved = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          if (leafletMapRef.current) {
            leafletMapRef.current.setView([resolved.lat, resolved.lng], 15);
          }
          if (typeof onLocationFound === 'function') {
            onLocationFound(resolved);
          }
        },
        () => {
          if (typeof window !== 'undefined' && window.alert) {
            window.alert('Please turn on Location permissions in your browser to center on your current position.');
          }
        },
        { enableHighAccuracy: true, timeout: 8000 }
      );
    }
  };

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
        <View style={styles.nativeMapControls}>
          <TouchableOpacity
            style={styles.nativeMapBtn}
            onPress={handleWebLocate}
            activeOpacity={0.8}
            accessibilityLabel="Center on my location"
          >
            <Crosshair size={15} color="#38bdf8" />
          </TouchableOpacity>
        </View>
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
    overflow: 'hidden',
  },
  nativePinAnchor: {
    position: 'absolute',
    zIndex: 5,
  },
  nativeMapControls: {
    position: 'absolute',
    right: 12,
    top: 12,
    zIndex: 10,
    gap: 8,
  },
  nativeMapBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
