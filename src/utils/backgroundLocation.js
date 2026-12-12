import { AppState, Platform } from 'react-native';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import {
  getActiveTrip,
  saveActiveTrip,
  clearActiveTrip,
  saveCompletedTrip,
  saveRoutePoints,
  saveStops,
  getHomeLocation,
  saveHomeGeofenceState,
  getSettings
} from './db';
import {
  StopDetector,
  GEOFENCE_CONFIG,
  GEOFENCE_STATES,
  isWithinRadius,
  validateGpsQuality,
  processSpeed,
  classifyMovementState,
  estimateTravelMode,
  TRAVEL_MODES
} from './location';
import {
  notifyTrackingStarted,
  notifyLeftHome,
  notifyArrivedHome,
  notifyTripCompleted
} from './notifications';

export const BACKGROUND_LOCATION_TASK = 'TRAVEL_TRACKER_BACKGROUND_LOCATION';
export const HOME_GEOFENCE_TASK = 'TRAVEL_TRACKER_HOME_GEOFENCE';

// Internal module StopDetector instance for background processing
const backgroundStopDetector = new StopDetector();

async function areNotificationsEnabled() {
  try {
    const settings = await getSettings();
    return settings?.notificationsEnabled !== false;
  } catch {
    return true;
  }
}

async function finalizeBackgroundTrip(activeData) {
  if (!activeData || !activeData.currentTrip) return;

  const { currentTrip, routePoints = [], stops = [] } = activeData;
  const finalTravelMode = estimateTravelMode(routePoints) || currentTrip.travelMode || TRAVEL_MODES.UNKNOWN;

  const completedTrip = {
    ...currentTrip,
    endTime: Date.now(),
    stopsCount: stops.length,
    travelMode: finalTravelMode
  };

  await saveCompletedTrip(completedTrip);
  await saveRoutePoints(routePoints);
  await saveStops(stops);
  await clearActiveTrip();
  await saveHomeGeofenceState(GEOFENCE_STATES.HOME);
  backgroundStopDetector.reset();

  await stopBackgroundTracking();

  const notifEnabled = await areNotificationsEnabled();
  const home = await getHomeLocation();
  await notifyArrivedHome(home?.name || 'Home', notifEnabled);
  await notifyTripCompleted(completedTrip.id, completedTrip.totalDistance || 0, notifEnabled);
}

async function autoStartBackgroundTrip(initialCoords = null) {
  const existing = await getActiveTrip();
  if (existing && existing.currentTrip) {
    // Active trip already exists — ensure background location updates are running
    await startBackgroundTracking();
    return;
  }

  const home = await getHomeLocation();
  let startCoords = initialCoords;

  if (!startCoords) {
    try {
      const lastLoc = await Location.getLastKnownPositionAsync();
      if (lastLoc && lastLoc.coords) {
        startCoords = {
          lat: lastLoc.coords.latitude,
          lng: lastLoc.coords.longitude,
          altitude: lastLoc.coords.altitude ?? null,
          speed: (lastLoc.coords.speed && lastLoc.coords.speed >= 0) ? Math.round(lastLoc.coords.speed * 3.6 * 10) / 10 : 0,
          accuracy: lastLoc.coords.accuracy ?? null,
          timestamp: lastLoc.timestamp || Date.now()
        };
      }
    } catch (e) {
      console.warn('autoStartBackgroundTrip last known fix failed:', e);
    }
  }

  startCoords = startCoords || (home ? { lat: home.lat, lng: home.lng, altitude: null, speed: 0, accuracy: 20, timestamp: Date.now() } : null);
  if (!startCoords) return;

  const startTimestamp = Date.now();
  const tripId = `trip_${startTimestamp}`;
  const speedKmH = processSpeed(startCoords, null);
  const movementState = classifyMovementState(startCoords, speedKmH);

  const firstPoint = {
    id: `pt_${startTimestamp}`,
    tripId,
    lat: startCoords.lat,
    lng: startCoords.lng,
    altitude: startCoords.altitude ?? null,
    speed: speedKmH,
    accuracy: startCoords.accuracy ?? null,
    timestamp: startTimestamp,
    movementState
  };

  const newTrip = {
    id: tripId,
    startTime: startTimestamp,
    endTime: null,
    totalDistance: 0,
    travelMode: TRAVEL_MODES.UNKNOWN,
    movementState,
    segments: [{
      type: 'TRIP_STARTED',
      state: movementState,
      startTime: startTimestamp,
      endTime: startTimestamp,
      startCoords: { lat: firstPoint.lat, lng: firstPoint.lng },
      endCoords: { lat: firstPoint.lat, lng: firstPoint.lng },
      pointCount: 1
    }],
    homeLocation: home ? { lat: home.lat, lng: home.lng } : null
  };

  backgroundStopDetector.reset();
  await saveActiveTrip({
    currentTrip: newTrip,
    routePoints: [firstPoint],
    stops: []
  });
  await saveHomeGeofenceState(GEOFENCE_STATES.AWAY);

  await startBackgroundTracking();

  const notifEnabled = await areNotificationsEnabled();
  await notifyLeftHome(home?.name || 'Home', notifEnabled);
  await notifyTrackingStarted(tripId, notifEnabled);
}

// Define TaskManager Background Location & Home Geofencing Tasks at top-level scope
if (Platform.OS !== 'web') {
  TaskManager.defineTask(HOME_GEOFENCE_TASK, async ({ data, error }) => {
    if (error) {
      console.error('Home geofence task error:', error);
      return;
    }
    if (!data || !data.eventType) return;

    try {
      if (data.eventType === Location.GeofencingEventType.Exit) {
        await autoStartBackgroundTrip();
      } else if (data.eventType === Location.GeofencingEventType.Enter) {
        const activeData = await getActiveTrip();
        if (activeData && activeData.currentTrip) {
          const elapsedMs = Date.now() - (activeData.currentTrip.startTime || 0);
          const distKm = activeData.currentTrip.totalDistance || 0;
          if (elapsedMs > 30000 || distKm > 0.05) {
            await finalizeBackgroundTrip(activeData);
          }
        } else {
          await saveHomeGeofenceState(GEOFENCE_STATES.HOME);
        }
      }
    } catch (err) {
      console.error('Failed to handle Home geofence event:', err);
    }
  });

  TaskManager.defineTask(BACKGROUND_LOCATION_TASK, async ({ data, error }) => {
    if (error) {
      console.error('Background location task error:', error);
      return;
    }

    if (!data || !data.locations || data.locations.length === 0) {
      return;
    }

    // While app is actively in foreground, App.js foreground watcher handles updates cleanly
    if (AppState.currentState === 'active') {
      return;
    }

    try {
      // 1. Fetch current active trip state from AsyncStorage
      const activeData = await getActiveTrip();
      if (!activeData || !activeData.currentTrip) {
        const isRunning = await Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
        if (isRunning) {
          await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
        }
        return;
      }

      let { currentTrip, routePoints = [], stops = [] } = activeData;
      let tripUpdated = false;
      let lastValidCoord = routePoints.length > 0 ? routePoints[routePoints.length - 1] : null;

      // 2. Process incoming location updates
      for (const loc of data.locations) {
        const coords = loc.coords;
        const lat = coords.latitude;
        const lng = coords.longitude;
        const altitude = coords.altitude ?? null;
        const rawSpeed = coords.speed ?? null;
        const accuracy = coords.accuracy ?? null;
        const timestamp = loc.timestamp || Date.now();

        // Validate coordinate bounds
        if (
          lat === undefined || lat === null || isNaN(lat) || lat < -90 || lat > 90 ||
          lng === undefined || lng === null || isNaN(lng) || lng < -180 || lng > 180
        ) {
          continue;
        }

        // Avoid duplicate timestamps
        const isDuplicate = routePoints.some(p => Math.abs(p.timestamp - timestamp) < 1000);
        if (isDuplicate) continue;

        const currentPoint = { lat, lng, altitude, speed: rawSpeed, accuracy, timestamp };
        const lastPoint = routePoints.length > 0 ? routePoints[routePoints.length - 1] : null;

        // GPS Quality & Jump Validation
        const qualityRes = validateGpsQuality(currentPoint, lastPoint);
        if (!qualityRes.isValid) {
          continue;
        }

        // Speed processing (km/h)
        const speedKmH = processSpeed(currentPoint, lastPoint);

        // Movement state classification
        const movementState = classifyMovementState(currentPoint, speedKmH);

        const newPoint = {
          id: `pt_${timestamp}`,
          tripId: currentTrip.id,
          lat,
          lng,
          altitude,
          speed: speedKmH,
          accuracy,
          timestamp,
          movementState
        };

        routePoints.push(newPoint);
        lastValidCoord = newPoint;

        // Calculate travel mode estimation across moving points
        const travelMode = estimateTravelMode(routePoints);

        currentTrip = {
          ...currentTrip,
          endTime: timestamp,
          totalDistance: (currentTrip.totalDistance || 0) + qualityRes.distanceKm,
          travelMode: travelMode,
          movementState: movementState
        };

        // Run StopDetector state machine
        const stopResult = backgroundStopDetector.processPoint(newPoint);
        if (stopResult.action === 'STOP_CONFIRMED') {
          stops.push(stopResult.stop);
        } else if (stopResult.action === 'STOP_UPDATED') {
          const idx = stops.findIndex(s => s.id === stopResult.stop.id);
          if (idx > -1) stops[idx].durationMinutes = stopResult.stop.durationMinutes;
        } else if (stopResult.action === 'STOP_DEPARTED') {
          const idx = stops.findIndex(s => s.id === stopResult.stop.id);
          if (idx > -1) {
            stops[idx].departureTime = stopResult.stop.departureTime;
            stops[idx].durationMinutes = stopResult.stop.durationMinutes;
            stops[idx].isFinalized = true;
          }
        }

        tripUpdated = true;
      }

      // 3. Persist updated active trip back to AsyncStorage
      if (tripUpdated) {
        await saveActiveTrip({
          currentTrip,
          routePoints,
          stops
        });

        // 4. Auto-stop if user returned inside Home Geofence while running in background
        const home = await getHomeLocation();
        if (home && lastValidCoord && isWithinRadius(lastValidCoord, home, GEOFENCE_CONFIG.HOME_RADIUS_METERS)) {
          const elapsedMs = Date.now() - (currentTrip.startTime || 0);
          if ((currentTrip.totalDistance || 0) > 0.1 || elapsedMs > 120000) {
            await finalizeBackgroundTrip({ currentTrip, routePoints, stops });
          }
        }
      }
    } catch (err) {
      console.error('Failed to process background location update:', err);
    }
  });
}

/**
 * Checks whether background location tracking task is currently active.
 */
export async function isBackgroundTrackingRunning() {
  if (Platform.OS === 'web') return false;
  try {
    return await Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
  } catch {
    return false;
  }
}

/**
 * Starts background location tracking with Android foreground service.
 * Continues even if only foreground permission is granted on Android (via foregroundService),
 * while requesting background permission for locked/closed states.
 * @returns {Promise<boolean>} True if background tracking started successfully
 */
export async function startBackgroundTracking() {
  if (Platform.OS === 'web') return false;

  try {
    const { status: fgStatus } = await Location.requestForegroundPermissionsAsync();
    if (fgStatus !== 'granted') {
      console.warn('Foreground location permission denied. Cannot start background tracking.');
      return false;
    }

    // Request background permission for full closed/doze support; do not hard-block foregroundService on Android
    try {
      const { status: bgStatus } = await Location.requestBackgroundPermissionsAsync();
      if (bgStatus !== 'granted' && Platform.OS === 'ios') {
        console.warn('iOS Always background location permission not granted.');
      }
    } catch (bgErr) {
      console.warn('Background permission request notice:', bgErr);
    }

    const isAlreadyRunning = await Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
    if (isAlreadyRunning) {
      return true;
    }

    await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK, {
      accuracy: Location.Accuracy.High,
      timeInterval: 3000,   // 3 seconds interval
      distanceInterval: 5,   // 5 meters displacement
      deferredUpdatesInterval: 5000,
      showsBackgroundLocationIndicator: true, // Required for iOS status bar indicator
      foregroundService: {
        notificationTitle: 'Travel Tracker Active',
        notificationBody: 'Recording your travel route in the background.',
        notificationColor: '#3b82f6'
      }
    });

    return true;
  } catch (error) {
    console.error('Failed to start background location tracking:', error);
    return false;
  }
}

/**
 * Stops background location tracking.
 */
export async function stopBackgroundTracking() {
  if (Platform.OS === 'web') return;

  try {
    const isRunning = await Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
    if (isRunning) {
      await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
    }
  } catch (error) {
    console.error('Failed to stop background location tracking:', error);
  }
}

/**
 * Registers OS-level Home Geofence monitoring so trips auto-start when leaving Home
 * and auto-stop when arriving Home, even while the app is in the background.
 */
export async function startHomeGeofencing(homeLocation) {
  if (Platform.OS === 'web') return { started: false, reason: 'WEB_UNSUPPORTED' };
  if (!homeLocation || typeof homeLocation.lat !== 'number' || typeof homeLocation.lng !== 'number') {
    await stopHomeGeofencing();
    return { started: false, reason: 'NO_HOME' };
  }

  try {
    const { status: fgStatus } = await Location.requestForegroundPermissionsAsync();
    if (fgStatus !== 'granted') {
      return { started: false, reason: 'FG_DENIED' };
    }

    const { status: bgStatus } = await Location.requestBackgroundPermissionsAsync();
    if (bgStatus !== 'granted') {
      return { started: false, reason: 'BG_DENIED' };
    }

    await Location.startGeofencingAsync(HOME_GEOFENCE_TASK, [{
      identifier: 'home_geofence',
      latitude: homeLocation.lat,
      longitude: homeLocation.lng,
      radius: GEOFENCE_CONFIG.HOME_RADIUS_METERS,
      notifyOnEnter: true,
      notifyOnExit: true
    }]);

    return { started: true };
  } catch (error) {
    console.warn('Failed to start Home geofencing:', error);
    return { started: false, reason: 'ERROR' };
  }
}

/**
 * Stops Home Geofence monitoring.
 */
export async function stopHomeGeofencing() {
  if (Platform.OS === 'web') return;
  try {
    const isRunning = await Location.hasStartedGeofencingAsync(HOME_GEOFENCE_TASK);
    if (isRunning) {
      await Location.stopGeofencingAsync(HOME_GEOFENCE_TASK);
    }
  } catch (error) {
    console.warn('Failed to stop Home geofencing:', error);
  }
}

