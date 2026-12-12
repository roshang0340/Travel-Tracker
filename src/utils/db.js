import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform, Share } from 'react-native';
import { formatDate, formatTime, formatDistance, formatDuration } from './format';
import { validateTripReport } from './comparison';

// Storage Keys
const KEYS = {
  ACTIVE_TRIP: 'travel_tracker_active_trip',
  TRIPS: 'travel_tracker_trips',
  STOPS: 'travel_tracker_stops',
  ROUTE_POINTS: 'travel_tracker_route_points',
  SETTINGS: 'travel_tracker_settings',
  HOME_LOCATION: 'travel_tracker_home_location',
  HOME_GEOFENCE_STATE: 'travel_tracker_home_geofence_state',
  GOALS: 'travel_tracker_goals'
};

/**
 * Safely parses JSON data from AsyncStorage.
 * Returns fallback object/array if parsing fails or data is null.
 */
function safeParseJSON(jsonString, fallback = null) {
  if (!jsonString) return fallback;
  try {
    return JSON.parse(jsonString);
  } catch (e) {
    console.error('Failed to parse AsyncStorage JSON:', e);
    return fallback;
  }
}

// ==========================================
// 1. ACTIVE TRIP MANAGEMENT
// ==========================================

export async function saveActiveTrip(trip) {
  try {
    if (trip) {
      const payload = {
        ...trip,
        lastUpdated: Date.now()
      };
      await AsyncStorage.setItem(KEYS.ACTIVE_TRIP, JSON.stringify(payload));
    } else {
      await clearActiveTrip();
    }
  } catch (error) {
    console.error('Failed to save active trip:', error);
  }
}

export async function getActiveTrip() {
  try {
    const raw = await AsyncStorage.getItem(KEYS.ACTIVE_TRIP);
    return safeParseJSON(raw, null);
  } catch (error) {
    console.error('Failed to retrieve active trip:', error);
    return null;
  }
}

export async function clearActiveTrip() {
  try {
    await AsyncStorage.removeItem(KEYS.ACTIVE_TRIP);
  } catch (error) {
    console.error('Failed to clear active trip:', error);
  }
}

// ==========================================
// 2. COMPLETED TRIPS MANAGEMENT
// ==========================================

export async function saveCompletedTrip(trip) {
  if (!trip || !trip.id) {
    console.warn('Attempted to save invalid completed trip:', trip);
    return;
  }
  try {
    const trips = await getTrips();
    const existingIndex = trips.findIndex(t => t.id === trip.id);

    if (existingIndex > -1) {
      trips[existingIndex] = { ...trips[existingIndex], ...trip };
    } else {
      trips.push(trip);
    }

    await AsyncStorage.setItem(KEYS.TRIPS, JSON.stringify(trips));
    
    const active = await getActiveTrip();
    if (active && active.currentTrip && active.currentTrip.id === trip.id) {
      await clearActiveTrip();
    }
  } catch (error) {
    console.error('Failed to save completed trip:', error);
  }
}

export async function saveTrip(trip) {
  return saveCompletedTrip(trip);
}

export async function getTrips() {
  try {
    const raw = await AsyncStorage.getItem(KEYS.TRIPS);
    const trips = safeParseJSON(raw, []);
    if (!Array.isArray(trips)) return [];
    return trips.sort((a, b) => (b.startTime || 0) - (a.startTime || 0));
  } catch (error) {
    console.error('Failed to retrieve completed trips:', error);
    return [];
  }
}

export async function deleteTrip(tripId) {
  if (!tripId) return;
  try {
    const trips = await getTrips();
    const updatedTrips = trips.filter(t => t.id !== tripId);
    await AsyncStorage.setItem(KEYS.TRIPS, JSON.stringify(updatedTrips));

    const allStops = await getAllStops();
    const updatedStops = allStops.filter(s => s.tripId !== tripId);
    await AsyncStorage.setItem(KEYS.STOPS, JSON.stringify(updatedStops));

    const allPoints = await getAllRoutePoints();
    const updatedPoints = allPoints.filter(p => p.tripId !== tripId);
    await AsyncStorage.setItem(KEYS.ROUTE_POINTS, JSON.stringify(updatedPoints));

    const active = await getActiveTrip();
    if (active && active.currentTrip && active.currentTrip.id === tripId) {
      await clearActiveTrip();
    }
  } catch (error) {
    console.error('Failed to delete trip:', error);
  }
}

// ==========================================
// 3. SETTINGS & HOME LOCATION MANAGEMENT
// ==========================================

export async function saveSettings(settings) {
  try {
    const existing = await getSettings();
    const updated = { ...existing, ...settings };
    await AsyncStorage.setItem(KEYS.SETTINGS, JSON.stringify(updated));
    
    if (settings && settings.homeLocation !== undefined) {
      await saveHomeLocation(settings.homeLocation);
    }
  } catch (error) {
    console.error('Failed to save settings:', error);
  }
}

export async function getSettings() {
  try {
    const raw = await AsyncStorage.getItem(KEYS.SETTINGS);
    return safeParseJSON(raw, { notificationsEnabled: true });
  } catch (error) {
    console.error('Failed to retrieve settings:', error);
    return { notificationsEnabled: true };
  }
}

export async function saveHomeLocation(location) {
  try {
    if (location) {
      await AsyncStorage.setItem(KEYS.HOME_LOCATION, JSON.stringify(location));
    } else {
      await AsyncStorage.removeItem(KEYS.HOME_LOCATION);
    }
  } catch (error) {
    console.error('Failed to save home location:', error);
  }
}

export async function getHomeLocation() {
  try {
    const raw = await AsyncStorage.getItem(KEYS.HOME_LOCATION);
    return safeParseJSON(raw, null);
  } catch (error) {
    console.error('Failed to retrieve home location:', error);
    return null;
  }
}

/**
 * Saves the current Home geofence state ('HOME' | 'AWAY' | 'UNKNOWN')
 */
export async function saveHomeGeofenceState(state) {
  try {
    if (state) {
      await AsyncStorage.setItem(KEYS.HOME_GEOFENCE_STATE, state);
    } else {
      await AsyncStorage.removeItem(KEYS.HOME_GEOFENCE_STATE);
    }
  } catch (error) {
    console.error('Failed to save home geofence state:', error);
  }
}

/**
 * Retrieves the saved Home geofence state ('HOME' | 'AWAY' | 'UNKNOWN')
 */
export async function getHomeGeofenceState() {
  try {
    const state = await AsyncStorage.getItem(KEYS.HOME_GEOFENCE_STATE);
    return state || 'UNKNOWN';
  } catch (error) {
    console.error('Failed to retrieve home geofence state:', error);
    return 'UNKNOWN';
  }
}

// ==========================================
// 3.5. PERSONAL GOALS STORAGE
// ==========================================

export async function getGoals() {
  try {
    const raw = await AsyncStorage.getItem(KEYS.GOALS);
    const goals = safeParseJSON(raw, []);
    if (!Array.isArray(goals)) return [];
    return goals;
  } catch (error) {
    console.error('Failed to retrieve goals:', error);
    return [];
  }
}

export async function saveGoal(goal) {
  if (!goal || !goal.id) return;
  try {
    const goals = await getGoals();
    const existingIndex = goals.findIndex(g => g.id === goal.id);

    if (existingIndex > -1) {
      goals[existingIndex] = { ...goals[existingIndex], ...goal };
    } else {
      goals.push(goal);
    }

    await AsyncStorage.setItem(KEYS.GOALS, JSON.stringify(goals));
  } catch (error) {
    console.error('Failed to save goal:', error);
  }
}

export async function deleteGoal(goalId) {
  if (!goalId) return;
  try {
    const goals = await getGoals();
    const updated = goals.filter(g => g.id !== goalId);
    await AsyncStorage.setItem(KEYS.GOALS, JSON.stringify(updated));
  } catch (error) {
    console.error('Failed to delete goal:', error);
  }
}

// ==========================================
// 4. ROUTE POINTS AND STOPS STORAGE
// ==========================================

async function getAllStops() {
  try {
    const raw = await AsyncStorage.getItem(KEYS.STOPS);
    return safeParseJSON(raw, []);
  } catch (error) {
    console.error('Failed to retrieve stops:', error);
    return [];
  }
}

export async function saveStops(newStops) {
  if (!newStops || !Array.isArray(newStops) || newStops.length === 0) return;
  try {
    const allStops = await getAllStops();
    const newStopIds = new Set(newStops.map(s => s.id));
    const filteredStops = allStops.filter(s => !newStopIds.has(s.id));

    filteredStops.push(...newStops);
    await AsyncStorage.setItem(KEYS.STOPS, JSON.stringify(filteredStops));
  } catch (error) {
    console.error('Failed to save stops:', error);
  }
}

export async function getStopsForTrip(tripId) {
  if (!tripId) return [];
  try {
    const allStops = await getAllStops();
    return allStops
      .filter(s => s.tripId === tripId)
      .sort((a, b) => (a.arrivalTime || 0) - (b.arrivalTime || 0));
  } catch (error) {
    console.error('Failed to retrieve stops for trip:', error);
    return [];
  }
}

async function getAllRoutePoints() {
  try {
    const raw = await AsyncStorage.getItem(KEYS.ROUTE_POINTS);
    return safeParseJSON(raw, []);
  } catch (error) {
    console.error('Failed to retrieve route points:', error);
    return [];
  }
}

export async function saveRoutePoints(newPoints) {
  if (!newPoints || !Array.isArray(newPoints) || newPoints.length === 0) return;
  try {
    const allPoints = await getAllRoutePoints();
    const newPointIds = new Set(newPoints.map(p => p.id));
    const filteredPoints = allPoints.filter(p => !newPointIds.has(p.id));

    filteredPoints.push(...newPoints);
    await AsyncStorage.setItem(KEYS.ROUTE_POINTS, JSON.stringify(filteredPoints));
  } catch (error) {
    console.error('Failed to save route points:', error);
  }
}

export async function getRoutePointsForTrip(tripId) {
  if (!tripId) return [];
  try {
    const allPoints = await getAllRoutePoints();
    return allPoints
      .filter(p => p.tripId === tripId)
      .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
  } catch (error) {
    console.error('Failed to retrieve route points for trip:', error);
    return [];
  }
}

// ==========================================
// 5. GLOBAL DATA RESET & EXPORT HELPERS
// ==========================================

export async function clearAllData() {
  try {
    const keys = Object.values(KEYS);
    await AsyncStorage.multiRemove(keys);
  } catch (error) {
    console.error('Failed to clear all application data:', error);
  }
}

export async function getTotalPointsCount() {
  try {
    const allPoints = await getAllRoutePoints();
    return allPoints ? allPoints.length : 0;
  } catch (e) {
    return 0;
  }
}

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeCsv(val) {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatModeReadable(mode) {
  if (mode === 'WALKING') return 'Walking';
  if (mode === 'CYCLING') return 'Cycling';
  if (mode === 'VEHICLE') return 'Vehicle';
  return 'Travel';
}

async function getEnrichedTripsForExport() {
  const trips = await getTrips();
  if (!trips || trips.length === 0) return [];

  const enriched = [];
  for (const trip of trips) {
    const stops = await getStopsForTrip(trip.id);
    const points = await getRoutePointsForTrip(trip.id);
    const report = validateTripReport(trip, stops, points);
    enriched.push({
      trip,
      stops: stops || [],
      points: points || [],
      report
    });
  }
  return enriched;
}

function buildCSVReport(enrichedTrips) {
  const headers = [
    'Trip #',
    'Date',
    'Start Time',
    'End Time',
    'Duration',
    'Distance (km)',
    'Distance Formatted',
    'Avg Speed (km/h)',
    'Max Speed (km/h)',
    'Travel Mode',
    'Stops Count',
    'Total Stop Time',
    'Stops Visited',
    'GPS Points'
  ];

  const rows = [headers.map(escapeCsv).join(',')];

  enrichedTrips.forEach((item, index) => {
    const { trip, stops, points, report } = item;
    const dateStr = report.isValid ? report.dateStr : formatDate(trip.startTime);
    const startStr = report.isValid ? report.startTimeStr : formatTime(trip.startTime);
    const endStr = report.isValid ? report.endTimeStr : (trip.endTime ? formatTime(trip.endTime) : 'In Progress');
    const durStr = report.isValid ? report.durationStr : '0m';
    const distKm = report.isValid ? report.distanceKm.toFixed(2) : (trip.totalDistance || 0).toFixed(2);
    const distFmt = report.isValid ? report.distanceStr : formatDistance(trip.totalDistance || 0);
    const avgSpd = report.isValid ? report.avgSpeedKmH.toFixed(1) : '0.0';
    const maxSpd = report.isValid ? report.maxSpeedKmH.toFixed(1) : '0.0';
    const mode = formatModeReadable(report.isValid ? report.travelMode : trip.travelMode);
    const stopsCount = report.isValid ? report.stopsCount : stops.length;
    const stopDur = report.isValid ? report.totalStopDurationStr : '0m';
    const stopsSummary = stops.length > 0
      ? stops.map(s => `${s.placeName || 'Stop'} (${formatDuration(s.durationMinutes || 0)})`).join(' | ')
      : 'None';
    const ptsCount = report.isValid ? report.pointCount : points.length;

    const row = [
      index + 1,
      dateStr,
      startStr,
      endStr,
      durStr,
      distKm,
      distFmt,
      avgSpd,
      maxSpd,
      mode,
      stopsCount,
      stopDur,
      stopsSummary,
      ptsCount
    ];
    rows.push(row.map(escapeCsv).join(','));
  });

  return rows.join('\n');
}

function buildPlainTextReport(enrichedTrips) {
  const totalDistanceKm = enrichedTrips.reduce((sum, item) => sum + (item.report.isValid ? item.report.distanceKm : (item.trip.totalDistance || 0)), 0);
  const totalDurationMins = enrichedTrips.reduce((sum, item) => sum + (item.report.isValid ? item.report.durationMins : 0), 0);
  const totalStops = enrichedTrips.reduce((sum, item) => sum + (item.report.isValid ? item.report.stopsCount : item.stops.length), 0);

  const lines = [
    '====================================================',
    '           TRAVEL TRACKER - TRIP HISTORY            ',
    '====================================================',
    `Generated On   : ${formatDate(Date.now())} at ${formatTime(Date.now())}`,
    `Total Trips    : ${enrichedTrips.length}`,
    `Total Distance : ${formatDistance(totalDistanceKm)}`,
    `Total Duration : ${formatDuration(totalDurationMins)}`,
    `Total Stops    : ${totalStops}`,
    '====================================================',
    ''
  ];

  enrichedTrips.forEach((item, index) => {
    const { trip, stops, points, report } = item;
    const dateStr = report.isValid ? report.dateStr : formatDate(trip.startTime);
    const startStr = report.isValid ? report.startTimeStr : formatTime(trip.startTime);
    const endStr = report.isValid ? report.endTimeStr : (trip.endTime ? formatTime(trip.endTime) : 'In Progress');
    const durStr = report.isValid ? report.durationStr : '0m';
    const distFmt = report.isValid ? report.distanceStr : formatDistance(trip.totalDistance || 0);
    const avgSpd = report.isValid ? report.avgSpeedStr : '0.0 km/h';
    const maxSpd = report.isValid ? report.maxSpeedStr : '0.0 km/h';
    const mode = formatModeReadable(report.isValid ? report.travelMode : trip.travelMode);
    const stopsCount = report.isValid ? report.stopsCount : stops.length;
    const ptsCount = report.isValid ? report.pointCount : points.length;

    lines.push(`TRIP #${index + 1} - ${dateStr}`);
    lines.push(`  Time       : ${startStr} to ${endStr} (${durStr})`);
    lines.push(`  Mode       : ${mode}`);
    lines.push(`  Distance   : ${distFmt}`);
    lines.push(`  Speed      : Avg ${avgSpd} | Max ${maxSpd}`);
    lines.push(`  Stops      : ${stopsCount} | GPS Points: ${ptsCount}`);

    if (stops.length > 0) {
      lines.push('  Stops Visited:');
      stops.forEach((s, sIdx) => {
        const sArr = s.arrivalTime ? formatTime(s.arrivalTime) : '--';
        const sDep = s.departureTime ? formatTime(s.departureTime) : 'Ongoing';
        lines.push(`    ${sIdx + 1}. ${s.placeName || 'Stop'} (${s.placeType || 'general'}) - ${formatDuration(s.durationMinutes || 0)} [${sArr} - ${sDep}]`);
      });
    }
    lines.push('----------------------------------------------------');
  });

  return lines.join('\n');
}

function buildReadableHTMLReport(enrichedTrips) {
  const totalDistanceKm = enrichedTrips.reduce((sum, item) => sum + (item.report.isValid ? item.report.distanceKm : (item.trip.totalDistance || 0)), 0);
  const totalDurationMins = enrichedTrips.reduce((sum, item) => sum + (item.report.isValid ? item.report.durationMins : 0), 0);
  const totalStops = enrichedTrips.reduce((sum, item) => sum + (item.report.isValid ? item.report.stopsCount : item.stops.length), 0);
  const generatedStr = `${formatDate(Date.now())} at ${formatTime(Date.now())}`;

  const tripCardsHtml = enrichedTrips.map((item, index) => {
    const { trip, stops, points, report } = item;
    const dateStr = report.isValid ? report.dateStr : formatDate(trip.startTime);
    const startStr = report.isValid ? report.startTimeStr : formatTime(trip.startTime);
    const endStr = report.isValid ? report.endTimeStr : (trip.endTime ? formatTime(trip.endTime) : 'In Progress');
    const durStr = report.isValid ? report.durationStr : '0m';
    const distFmt = report.isValid ? report.distanceStr : formatDistance(trip.totalDistance || 0);
    const avgSpd = report.isValid ? report.avgSpeedStr : '0.0 km/h';
    const maxSpd = report.isValid ? report.maxSpeedStr : '0.0 km/h';
    const mode = formatModeReadable(report.isValid ? report.travelMode : trip.travelMode);
    const stopsCount = report.isValid ? report.stopsCount : stops.length;
    const dwellStr = report.isValid ? report.totalStopDurationStr : '0m';
    const ptsCount = report.isValid ? report.pointCount : points.length;

    const stopsHtml = stops.length > 0
      ? `
        <div class="stops-section">
          <div class="stops-title">Stops Visited (${stops.length})</div>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Place</th>
                <th>Category</th>
                <th>Arrival - Departure</th>
                <th>Duration</th>
              </tr>
            </thead>
            <tbody>
              ${stops.map((s, sIdx) => `
                <tr>
                  <td>${sIdx + 1}</td>
                  <td>${escapeHtml(s.placeName || 'Unknown Place')}</td>
                  <td>${escapeHtml((s.placeType || 'general').toUpperCase())}</td>
                  <td>${escapeHtml(s.arrivalTime ? formatTime(s.arrivalTime) : '--')} - ${escapeHtml(s.departureTime ? formatTime(s.departureTime) : 'Ongoing')}</td>
                  <td>${escapeHtml(formatDuration(s.durationMinutes || 0))}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `
      : '<div class="no-stops">No long stops recorded during this journey.</div>';

    return `
      <div class="trip-card">
        <div class="trip-header">
          <div>
            <span class="trip-num">Trip #${index + 1}</span>
            <span class="trip-date">${escapeHtml(dateStr)}</span>
          </div>
          <span class="mode-badge">${escapeHtml(mode)}</span>
        </div>
        <div class="trip-time">${escapeHtml(startStr)} &ndash; ${escapeHtml(endStr)} &bull; Duration: <strong>${escapeHtml(durStr)}</strong></div>
        <div class="metrics-grid">
          <div class="metric-box"><div class="m-label">Distance</div><div class="m-val">${escapeHtml(distFmt)}</div></div>
          <div class="metric-box"><div class="m-label">Avg Speed</div><div class="m-val">${escapeHtml(avgSpd)}</div></div>
          <div class="metric-box"><div class="m-label">Max Speed</div><div class="m-val">${escapeHtml(maxSpd)}</div></div>
          <div class="metric-box"><div class="m-label">Stops / Dwell</div><div class="m-val">${stopsCount} (${escapeHtml(dwellStr)})</div></div>
          <div class="metric-box"><div class="m-label">GPS Points</div><div class="m-val">${ptsCount}</div></div>
        </div>
        ${stopsHtml}
      </div>
    `;
  }).join('');

  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>Travel Tracker - Trip History Report</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #0f172a; background: #f8fafc; margin: 0; padding: 24px; }
        .report-wrap { max-width: 820px; margin: 0 auto; }
        .header { background: #0f172a; color: #f8fafc; padding: 20px 24px; border-radius: 10px; margin-bottom: 18px; }
        .header h1 { margin: 0 0 4px 0; font-size: 22px; }
        .header p { margin: 0; font-size: 12px; color: #94a3b8; }
        .summary-row { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 20px; }
        .summary-box { flex: 1; min-width: 130px; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; }
        .summary-label { font-size: 11px; color: #64748b; text-transform: uppercase; font-weight: 600; }
        .summary-val { font-size: 18px; font-weight: 700; color: #0f172a; margin-top: 4px; }
        .trip-card { background: #ffffff; border: 1px solid #cbd5e1; border-radius: 10px; padding: 16px; margin-bottom: 14px; page-break-inside: avoid; }
        .trip-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
        .trip-num { font-size: 12px; font-weight: 700; color: #2563eb; background: #eff6ff; padding: 3px 8px; border-radius: 4px; margin-right: 8px; }
        .trip-date { font-size: 16px; font-weight: 700; color: #0f172a; }
        .mode-badge { font-size: 12px; font-weight: 600; color: #0f172a; background: #e2e8f0; padding: 3px 10px; border-radius: 12px; }
        .trip-time { font-size: 13px; color: #475569; margin-bottom: 12px; }
        .metrics-grid { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; }
        .metric-box { flex: 1; min-width: 110px; background: #f1f5f9; border-radius: 6px; padding: 8px 10px; }
        .m-label { font-size: 10px; color: #64748b; text-transform: uppercase; font-weight: 600; }
        .m-val { font-size: 13px; font-weight: 700; color: #0f172a; margin-top: 2px; }
        .stops-section { margin-top: 10px; }
        .stops-title { font-size: 12px; font-weight: 700; color: #334155; margin-bottom: 6px; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; }
        th, td { border: 1px solid #e2e8f0; padding: 6px 8px; text-align: left; }
        th { background: #f1f5f9; color: #334155; font-weight: 600; }
        .no-stops { font-size: 12px; color: #64748b; font-style: italic; margin-top: 4px; }
      </style>
    </head>
    <body>
      <div class="report-wrap">
        <div class="header">
          <h1>Travel Tracker &mdash; Trip History Report</h1>
          <p>Generated on ${escapeHtml(generatedStr)}</p>
        </div>
        <div class="summary-row">
          <div class="summary-box"><div class="summary-label">Total Trips</div><div class="summary-val">${enrichedTrips.length}</div></div>
          <div class="summary-box"><div class="summary-label">Total Distance</div><div class="summary-val">${escapeHtml(formatDistance(totalDistanceKm))}</div></div>
          <div class="summary-box"><div class="summary-label">Total Duration</div><div class="summary-val">${escapeHtml(formatDuration(totalDurationMins))}</div></div>
          <div class="summary-box"><div class="summary-label">Total Stops</div><div class="summary-val">${totalStops}</div></div>
        </div>
        ${tripCardsHtml}
      </div>
    </body>
    </html>
  `;
}

async function deliverExportFile({ content, filename, mimeType, uti, dialogTitle }) {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.document) {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
    return { delivered: true };
  }

  const { File, Paths } = require('expo-file-system');
  const Sharing = require('expo-sharing');
  const file = new File(Paths.cache, filename);
  file.create({ overwrite: true });
  file.write(content);

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(file.uri, {
      mimeType,
      UTI: uti,
      dialogTitle
    });
    return { delivered: true, uri: file.uri };
  }

  if (mimeType.startsWith('text/')) {
    await Share.share({ message: content, title: dialogTitle });
    return { delivered: true, uri: file.uri };
  }

  return { delivered: false, uri: file.uri };
}

/**
 * Exports trip history in human-readable formats ('pdf' | 'csv' | 'txt' | 'json').
 */
export async function exportTripDataReadable(format = 'pdf') {
  try {
    const enrichedTrips = await getEnrichedTripsForExport();
    if (!enrichedTrips || enrichedTrips.length === 0) {
      return { success: false, reason: 'NO_TRIPS', message: 'No trip data available to export.' };
    }

    const timestamp = Date.now();
    const normalized = String(format || 'pdf').toLowerCase();

    if (normalized === 'pdf') {
      const html = buildReadableHTMLReport(enrichedTrips);
      if (Platform.OS === 'web') {
        await deliverExportFile({
          content: html,
          filename: `travel_tracker_report_${timestamp}.html`,
          mimeType: 'text/html;charset=utf-8',
          dialogTitle: 'Download Travel Report'
        });
        return { success: true, format: 'HTML', count: enrichedTrips.length };
      } else {
        const Print = require('expo-print');
        const Sharing = require('expo-sharing');
        const { uri } = await Print.printToFileAsync({ html });
        const canShare = await Sharing.isAvailableAsync();
        if (canShare) {
          await Sharing.shareAsync(uri, {
            mimeType: 'application/pdf',
            UTI: '.pdf',
            dialogTitle: 'Save or Share Trip History Report (PDF)'
          });
        } else {
          await Print.printAsync({ html });
        }
        return { success: true, format: 'PDF', count: enrichedTrips.length, uri };
      }
    }

    if (normalized === 'csv') {
      const csv = buildCSVReport(enrichedTrips);
      const res = await deliverExportFile({
        content: csv,
        filename: `travel_tracker_history_${timestamp}.csv`,
        mimeType: 'text/csv;charset=utf-8',
        uti: 'public.comma-separated-values-text',
        dialogTitle: 'Save or Share Trip History (CSV)'
      });
      return { success: true, format: 'CSV', count: enrichedTrips.length, uri: res.uri };
    }

    if (normalized === 'txt') {
      const txt = buildPlainTextReport(enrichedTrips);
      const res = await deliverExportFile({
        content: txt,
        filename: `travel_tracker_summary_${timestamp}.txt`,
        mimeType: 'text/plain;charset=utf-8',
        uti: 'public.plain-text',
        dialogTitle: 'Save or Share Trip Summary (TXT)'
      });
      return { success: true, format: 'TXT', count: enrichedTrips.length, uri: res.uri };
    }

    // Fallback: JSON raw backup
    return await exportTripDataJSON();
  } catch (error) {
    console.error(`Failed to export trip history (${format}):`, error);
    return { success: false, reason: 'ERROR', message: 'Failed to generate export file.' };
  }
}

/**
 * Exports complete trip history into a sanitized local JSON file.
 */
export async function exportTripDataJSON() {
  try {
    const enrichedTrips = await getEnrichedTripsForExport();
    if (!enrichedTrips || enrichedTrips.length === 0) {
      return { success: false, reason: 'NO_TRIPS', message: 'No trip data available to export.' };
    }

    const exportedTrips = enrichedTrips.map(({ trip, stops, points }) => ({
      ...trip,
      stops,
      routePoints: points,
      segments: trip.segments || []
    }));

    const exportPayload = {
      appName: 'Travel Tracker',
      exportVersion: '1.0.0',
      exportedAt: new Date().toISOString(),
      totalTrips: exportedTrips.length,
      trips: exportedTrips
    };

    const jsonString = JSON.stringify(exportPayload, null, 2);

    const res = await deliverExportFile({
      content: jsonString,
      filename: `travel_tracker_export_${Date.now()}.json`,
      mimeType: 'application/json',
      uti: 'public.json',
      dialogTitle: 'Save or Share Trip Backup (JSON)'
    });

    return {
      success: true,
      format: 'JSON',
      count: exportedTrips.length,
      jsonPayload: Platform.OS === 'web' ? undefined : jsonString,
      uri: res.uri
    };
  } catch (error) {
    console.error('Failed to export trip history JSON:', error);
    return { success: false, reason: 'ERROR', message: 'Failed to generate export file.' };
  }
}
