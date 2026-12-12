import React, { useEffect, useRef } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Animated,
  Easing,
  useWindowDimensions,
} from 'react-native';
import Svg, {
  Defs,
  LinearGradient,
  RadialGradient,
  Stop,
  Rect,
  Path,
  Circle,
  Ellipse,
  G,
  Polygon,
} from 'react-native-svg';

function setSvgAttr(node, attrs) {
  if (!node) return;
  try {
    const domEl = node.elementRef && node.elementRef.current ? node.elementRef.current : null;
    if (domEl && typeof domEl.setAttribute === 'function') {
      Object.entries(attrs).forEach(([k, v]) => {
        const domKey = k === 'strokeDashoffset' ? 'stroke-dashoffset' : k;
        domEl.setAttribute(domKey, String(v));
      });
      return;
    }
    if (typeof node.setNativeProps === 'function') {
      node.setNativeProps(attrs);
    }
    if (typeof node.setAttribute === 'function') {
      Object.entries(attrs).forEach(([k, v]) => {
        const domKey = k === 'strokeDashoffset' ? 'stroke-dashoffset' : k;
        node.setAttribute(domKey, String(v));
      });
    }
  } catch (e) {
    // Prevent Fabric/native bridge crashes if ref updates during mount/unmount
  }
}

/**
 * Glossy crimson location pin matching the Travel Tracker app icon.
 */
function LocationPinSvg({ size = 34 }) {
  return (
    <Svg width={size} height={size * 1.25} viewBox="0 0 40 50">
      <Defs>
        <LinearGradient id="splashPinGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor="#f87171" />
          <Stop offset="48%" stopColor="#dc2626" />
          <Stop offset="100%" stopColor="#991b1b" />
        </LinearGradient>
      </Defs>
      <Ellipse cx="20" cy="46.5" rx="9" ry="2.6" fill="rgba(15, 23, 42, 0.38)" />
      <Path
        d="M20 3 C10.6 3 3 10.6 3 20 C3 31.8 18.2 44.5 19.3 45.4 C19.7 45.7 20.3 45.7 20.7 45.4 C21.8 44.5 37 31.8 37 20 C37 10.6 29.4 3 20 3 Z"
        fill="url(#splashPinGrad)"
        stroke="#ffffff"
        strokeWidth="2.2"
      />
      <Circle cx="20" cy="19.5" r="6.2" fill="#ffffff" />
      <Circle cx="20" cy="19.5" r="2.5" fill="#dc2626" opacity="0.22" />
    </Svg>
  );
}

/**
 * Vintage black-and-white VW-style camper van matching the Travel Tracker app icon.
 */
function CamperVanSvg({ width = 176 }) {
  const height = width * 0.72;
  return (
    <Svg width={width} height={height} viewBox="0 0 220 158">
      <Defs>
        <LinearGradient id="splashVanBody" x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor="#1e293b" />
          <Stop offset="55%" stopColor="#0f172a" />
          <Stop offset="100%" stopColor="#020617" />
        </LinearGradient>
        <LinearGradient id="splashVanRoof" x1="0%" y1="0%" x2="100%" y2="0%">
          <Stop offset="0%" stopColor="#ffffff" />
          <Stop offset="100%" stopColor="#cbd5e1" />
        </LinearGradient>
        <LinearGradient id="splashWindshield" x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor="#e0f2fe" />
          <Stop offset="100%" stopColor="#7dd3fc" />
        </LinearGradient>
      </Defs>

      {/* Road shadow */}
      <Ellipse cx="112" cy="146" rx="88" ry="8" fill="rgba(2, 6, 23, 0.55)" />

      {/* Roof rack & luggage */}
      <G>
        <Rect x="54" y="18" width="96" height="4" rx="2" fill="#0f172a" />
        <Rect x="62" y="6" width="28" height="13" rx="2.5" fill="#334155" stroke="#e2e8f0" strokeWidth="1.2" />
        <Rect x="93" y="4" width="32" height="15" rx="2.5" fill="#1e293b" stroke="#e2e8f0" strokeWidth="1.2" />
        <Rect x="128" y="8" width="20" height="11" rx="2" fill="#475569" stroke="#e2e8f0" strokeWidth="1.2" />
        <Path d="M52 22 L154 22 M60 22 L60 26 M146 22 L146 26" stroke="#cbd5e1" strokeWidth="2" strokeLinecap="round" />
      </G>

      {/* Upper cabin & roof */}
      <Path
        d="M46 32 C48 25 60 23 102 23 C142 23 162 27 170 38 L184 74 L32 74 Z"
        fill="url(#splashVanRoof)"
        stroke="#0f172a"
        strokeWidth="2.5"
      />

      {/* Split windshields & side windows */}
      <Path d="M40 68 L48 39 C50 35 58 34 74 34 L73 68 Z" fill="url(#splashWindshield)" stroke="#0f172a" strokeWidth="2" />
      <Path d="M78 34 L106 34 C112 34 115 37 116 42 L117 68 L78 68 Z" fill="url(#splashWindshield)" stroke="#0f172a" strokeWidth="2" />
      <Path d="M124 36 L146 37 L154 68 L125 68 Z" fill="#bae6fd" stroke="#0f172a" strokeWidth="2" />
      <Path d="M151 38 L167 41 L176 68 L158 68 Z" fill="#93c5fd" stroke="#0f172a" strokeWidth="2" />

      {/* Lower black body */}
      <Path
        d="M28 74 L184 74 L190 116 C190 123 185 127 177 127 L34 127 C27 127 23 122 23 114 Z"
        fill="url(#splashVanBody)"
        stroke="#e2e8f0"
        strokeWidth="2"
      />

      {/* Classic V-trim & emblem */}
      <Path
        d="M29 79 L76 112 L120 79"
        fill="none"
        stroke="#f8fafc"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx="76" cy="92" r="7" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.5" />

      {/* Warm headlights */}
      <Circle cx="36" cy="103" r="8.5" fill="#fef08a" stroke="#e2e8f0" strokeWidth="2" />
      <Circle cx="36" cy="103" r="4.5" fill="#ffffff" />
      <Circle cx="109" cy="103" r="8.5" fill="#fef08a" stroke="#e2e8f0" strokeWidth="2" />
      <Circle cx="109" cy="103" r="4.5" fill="#ffffff" />

      {/* Chrome front bumper */}
      <Rect x="18" y="121" width="112" height="10" rx="5" fill="#f1f5f9" stroke="#0f172a" strokeWidth="2" />
      <Path d="M124 92 L185 92" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" />

      {/* Wheels */}
      <G>
        <Circle cx="52" cy="133" r="14" fill="#0f172a" stroke="#e2e8f0" strokeWidth="2" />
        <Circle cx="52" cy="133" r="7" fill="#cbd5e1" />
        <Circle cx="114" cy="133" r="16" fill="#0f172a" stroke="#e2e8f0" strokeWidth="2.5" />
        <Circle cx="114" cy="133" r="8.5" fill="#e2e8f0" />
        <Circle cx="114" cy="133" r="3.5" fill="#334155" />
        <Circle cx="168" cy="129" r="13" fill="#0f172a" stroke="#e2e8f0" strokeWidth="2" />
        <Circle cx="168" cy="129" r="6.5" fill="#cbd5e1" />
      </G>
    </Svg>
  );
}

/**
 * Premium animated Splash Screen for Travel Tracker ("Every Journey Begins Somewhere.")
 * Matches the Travel Tracker app icon and runs a smooth 9-step sequential animation.
 */
export default function PremiumSplashScreen({
  onFinish,
  isReady = true,
  minDurationMs = 2500,
  maxDurationMs = 3500,
}) {
  const { width, height } = useWindowDimensions();

  // Transition out state
  const overlayOpacity = useRef(new Animated.Value(1)).current;
  const overlayScale = useRef(new Animated.Value(1)).current;

  // 1. Background fade
  const bgOpacity = useRef(new Animated.Value(0)).current;
  // 2. Mountain subtle scale & rise
  const mountainOpacity = useRef(new Animated.Value(0)).current;
  const mountainScale = useRef(new Animated.Value(0.93)).current;
  const mountainTranslateY = useRef(new Animated.Value(18)).current;
  // Subtle flying birds drift
  const birdsTranslateX = useRef(new Animated.Value(-10)).current;

  // 3. Winding road progressive drawing
  const roadOpacity = useRef(new Animated.Value(0)).current;
  const roadDrawAnim = useRef(new Animated.Value(0)).current;
  const roadShoulderRef = useRef(null);
  const roadSurfaceRef = useRef(null);
  const ROAD_PATH_LENGTH = 540;

  // 4. Camper van movement along road
  const vanOpacity = useRef(new Animated.Value(0)).current;
  const vanTranslateX = useRef(new Animated.Value(-84)).current;
  const vanTranslateY = useRef(new Animated.Value(38)).current;
  const vanScale = useRef(new Animated.Value(0.84)).current;

  // 5. Location pins sequential bounce
  const pin1Scale = useRef(new Animated.Value(0)).current;
  const pin2Scale = useRef(new Animated.Value(0)).current;
  const pin3Scale = useRef(new Animated.Value(0)).current;
  const titlePinScale = useRef(new Animated.Value(0)).current;

  // 6. Airplane flying across sky (GPU transform + Animated.View dashed trail reveal)
  const planeProgress = useRef(new Animated.Value(0)).current;
  const planeTrailAnim = useRef(new Animated.Value(0)).current;
  const planeOpacity = useRef(new Animated.Value(0)).current;

  // 7. "Travel Tracker" title fade + scale
  const titleOpacity = useRef(new Animated.Value(0)).current;
  const titleScale = useRef(new Animated.Value(0.86)).current;

  // 8. Tagline smooth entrance
  const taglineOpacity = useRef(new Animated.Value(0)).current;
  const taglineTranslateY = useRef(new Animated.Value(12)).current;

  // 9. Minimal loading indicator loop
  const loaderOpacity = useRef(new Animated.Value(0)).current;
  const loaderProgress = useRef(new Animated.Value(0)).current;

  // Readiness & completion refs so we transition immediately once min sequence + isReady align
  const sequenceDoneRef = useRef(false);
  const isReadyRef = useRef(isReady);
  const hasExitedRef = useRef(false);
  useEffect(() => {
    isReadyRef.current = isReady;
    if (isReady && sequenceDoneRef.current && !hasExitedRef.current) {
      triggerExit();
    }
  }, [isReady]);

  const triggerExit = () => {
    if (hasExitedRef.current) return;
    hasExitedRef.current = true;
    Animated.parallel([
      Animated.timing(overlayOpacity, {
        toValue: 0,
        duration: 400,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
      Animated.timing(overlayScale, {
        toValue: 1.04,
        duration: 400,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      if (onFinish) onFinish();
    });
  };

  useEffect(() => {
    // Progressive road drawing listener (foreground bottom-left -> horizon)
    const roadListenerId = roadDrawAnim.addListener(({ value }) => {
      const dashOffset = Math.round(ROAD_PATH_LENGTH * (1 - value));
      setSvgAttr(roadShoulderRef.current, { strokeDashoffset: dashOffset });
      setSvgAttr(roadSurfaceRef.current, { strokeDashoffset: dashOffset });
    });

    // Subtle looping animations (loading shimmer & gentle distant birds)
    const loaderLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(loaderProgress, {
          toValue: 1,
          duration: 1050,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(loaderProgress, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    );
    loaderLoop.start();

    const birdsDrift = Animated.timing(birdsTranslateX, {
      toValue: 16,
      duration: 3000,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
    });
    birdsDrift.start();

    // 9-step choreographed timeline (~2.25s core sequence, crisp & non-blocking)
    const mainSequence = Animated.parallel([
      // Step 1 (0 -> 320ms): Background fades in smoothly
      Animated.timing(bgOpacity, {
        toValue: 1,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),

      // Step 2 (140 -> 600ms): Mountain landscape appears with subtle scale & rise
      Animated.sequence([
        Animated.delay(140),
        Animated.parallel([
          Animated.timing(mountainOpacity, {
            toValue: 1,
            duration: 360,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(mountainScale, {
            toValue: 1,
            duration: 460,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(mountainTranslateY, {
            toValue: 0,
            duration: 460,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      ]),

      // Step 3 (440 -> 1120ms): Winding road progressively drawn from foreground to horizon
      Animated.sequence([
        Animated.delay(440),
        Animated.parallel([
          Animated.timing(roadOpacity, {
            toValue: 1,
            duration: 160,
            useNativeDriver: true,
          }),
          Animated.timing(roadDrawAnim, {
            toValue: 1,
            duration: 680,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: false,
          }),
        ]),
      ]),

      // Step 4 (940 -> 1560ms): Camper van moves smoothly along the road and settles
      Animated.sequence([
        Animated.delay(940),
        Animated.parallel([
          Animated.timing(vanOpacity, {
            toValue: 1,
            duration: 240,
            useNativeDriver: true,
          }),
          Animated.timing(vanTranslateX, {
            toValue: 0,
            duration: 600,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(vanTranslateY, {
            toValue: 0,
            duration: 600,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(vanScale, {
            toValue: 1,
            duration: 600,
            easing: Easing.out(Easing.back(1.15)),
            useNativeDriver: true,
          }),
        ]),
      ]),

      // Step 6 (1080 -> 1820ms): Small airplane flies across the upper sky with dashed trail
      Animated.sequence([
        Animated.delay(1080),
        Animated.parallel([
          Animated.timing(planeOpacity, {
            toValue: 1,
            duration: 180,
            useNativeDriver: true,
          }),
          Animated.timing(planeProgress, {
            toValue: 1,
            duration: 740,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(planeTrailAnim, {
            toValue: 1,
            duration: 740,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: false,
          }),
        ]),
      ]),

      // Step 5 (1340 -> 1940ms): Road location pins appear one by one with bounce
      Animated.sequence([
        Animated.delay(1340),
        Animated.stagger(130, [
          Animated.spring(pin1Scale, { toValue: 1, friction: 5, tension: 110, useNativeDriver: true }),
          Animated.spring(pin2Scale, { toValue: 1, friction: 5, tension: 110, useNativeDriver: true }),
          Animated.spring(pin3Scale, { toValue: 1, friction: 5, tension: 110, useNativeDriver: true }),
          Animated.spring(titlePinScale, { toValue: 1, friction: 5, tension: 110, useNativeDriver: true }),
        ]),
      ]),

      // Step 7 (1480 -> 1920ms): "Travel Tracker" title fades in with subtle scale
      Animated.sequence([
        Animated.delay(1480),
        Animated.parallel([
          Animated.timing(titleOpacity, {
            toValue: 1,
            duration: 360,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(titleScale, {
            toValue: 1,
            duration: 420,
            easing: Easing.out(Easing.back(1.3)),
            useNativeDriver: true,
          }),
        ]),
      ]),

      // Step 8 & 9 (1820 -> 2180ms): Tagline & minimal loading indicator appear smoothly
      Animated.sequence([
        Animated.delay(1820),
        Animated.parallel([
          Animated.timing(taglineOpacity, {
            toValue: 1,
            duration: 300,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(taglineTranslateY, {
            toValue: 0,
            duration: 300,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(loaderOpacity, {
            toValue: 1,
            duration: 280,
            useNativeDriver: true,
          }),
        ]),
      ]),
    ]);

    let minTimerDone = false;
    const minTimer = setTimeout(() => {
      minTimerDone = true;
      if (sequenceDoneRef.current && isReadyRef.current) {
        triggerExit();
      }
    }, minDurationMs);

    const maxTimer = setTimeout(() => {
      triggerExit();
    }, maxDurationMs);

    mainSequence.start(() => {
      sequenceDoneRef.current = true;
      if (minTimerDone && isReadyRef.current) {
        triggerExit();
      }
    });

    return () => {
      clearTimeout(minTimer);
      clearTimeout(maxTimer);
      roadDrawAnim.removeListener(roadListenerId);
      mainSequence.stop();
      loaderLoop.stop();
      birdsDrift.stop();
    };
  }, [minDurationMs, maxDurationMs]);

  // Responsive metrics across phones & tablets
  const safeWidth = Math.max(width || 390, 300);
  const safeHeight = Math.max(height || 844, 560);
  const isCompact = safeHeight < 680;
  const titleFontSize = Math.min(46, Math.max(30, Math.round(safeWidth * 0.11)));
  const taglineFontSize = Math.min(17, Math.max(13, Math.round(safeWidth * 0.041)));
  const vanWidth = Math.min(204, Math.max(136, Math.round(safeWidth * 0.42)));

  // Exact projection from SVG viewBox (360x640, preserveAspectRatio="xMidYMid slice") to screen px
  const svgScale = Math.max(safeWidth / 360, safeHeight / 640);
  const svgOffsetX = (safeWidth - 360 * svgScale) / 2;
  const svgOffsetY = (safeHeight - 640 * svgScale) / 2;
  const projectSvg = (xSvg, ySvg) => ({
    x: svgOffsetX + xSvg * svgScale,
    y: svgOffsetY + ySvg * svgScale,
  });

  // Pins & van aligned directly onto the winding road curve M8 640 C122 574 288 524 276 460 C266 422 222 412 242 396
  const pin1Pos = projectSvg(238, 502);
  const pin2Pos = projectSvg(276, 456);
  const pin3Pos = projectSvg(242, 396);
  const vanRoadCenter = projectSvg(146, 538);
  const vanHeight = vanWidth * 0.72;
  const roadMaxRevealHeight = Math.max(220, Math.ceil(safeHeight - projectSvg(242, 372).y));

  const roadDashRevealHeight = roadDrawAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, roadMaxRevealHeight],
  });

  // Airplane travels noticeably across the upper sky
  const planeSpan = Math.min(250, safeWidth * 0.68);
  const planeTrailClipWidth = planeTrailAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, planeSpan],
  });
  const planeTranslateX = planeProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [-planeSpan * 0.62, planeSpan * 0.34],
  });
  const planeTranslateY = planeProgress.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [18, -6, 2],
  });

  const loaderTranslateX = loaderProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [-60, 120],
  });

  return (
    <Animated.View
      style={[
        styles.overlay,
        { opacity: overlayOpacity, transform: [{ scale: overlayScale }] },
      ]}
      pointerEvents="auto"
      accessibilityLabel="Travel Tracker splash screen"
    >
      {/* 1. Sky-Blue & Cyan Watercolor Background + Warm Sunrise */}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: bgOpacity }]}>
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 360 640"
          preserveAspectRatio="xMidYMid slice"
        >
          <Defs>
            <LinearGradient id="skyWatercolor" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#e0f7ff" />
              <Stop offset="26%" stopColor="#bae6fd" />
              <Stop offset="56%" stopColor="#38bdf8" />
              <Stop offset="82%" stopColor="#0284c7" />
              <Stop offset="100%" stopColor="#082f49" />
            </LinearGradient>
            <RadialGradient id="cyanWashL" cx="20%" cy="22%" r="48%">
              <Stop offset="0%" stopColor="#06b6d4" stopOpacity="0.46" />
              <Stop offset="65%" stopColor="#38bdf8" stopOpacity="0.2" />
              <Stop offset="100%" stopColor="#e0f7ff" stopOpacity="0" />
            </RadialGradient>
            <RadialGradient id="cyanWashR" cx="84%" cy="18%" r="44%">
              <Stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.5" />
              <Stop offset="65%" stopColor="#22d3ee" stopOpacity="0.18" />
              <Stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
            </RadialGradient>
            <RadialGradient id="cloudBloom" cx="50%" cy="14%" r="46%">
              <Stop offset="0%" stopColor="#ffffff" stopOpacity="0.72" />
              <Stop offset="70%" stopColor="#f0f9ff" stopOpacity="0.22" />
              <Stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
            </RadialGradient>
            <RadialGradient id="goldenSunrise" cx="62%" cy="51%" r="34%">
              <Stop offset="0%" stopColor="#fef9c3" stopOpacity="1" />
              <Stop offset="30%" stopColor="#fde047" stopOpacity="0.92" />
              <Stop offset="58%" stopColor="#fb923c" stopOpacity="0.48" />
              <Stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
            </RadialGradient>
          </Defs>

          <Rect x="0" y="0" width="360" height="640" fill="url(#skyWatercolor)" />
          <Circle cx="74" cy="142" r="175" fill="url(#cyanWashL)" />
          <Circle cx="295" cy="120" r="165" fill="url(#cyanWashR)" />
          <Ellipse cx="180" cy="86" rx="160" ry="95" fill="url(#cloudBloom)" />
          <Ellipse cx="65" cy="240" rx="92" ry="24" fill="#ffffff" opacity="0.28" />
          <Ellipse cx="278" cy="260" rx="98" ry="26" fill="#e0f2fe" opacity="0.25" />

          {/* Subtle Centered Compass Rose Arc behind Title */}
          <G opacity="0.18">
            <Path
              d="M104 150 A76 76 0 0 1 256 150"
              fill="none"
              stroke="#0f172a"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <Polygon points="180,52 186,104 174,104" fill="#0f172a" />
          </G>

          {/* Warm Golden Sunrise behind Mountains */}
          <Circle cx="226" cy="316" r="136" fill="url(#goldenSunrise)" />
          <Circle cx="226" cy="320" r="34" fill="#fde047" opacity="0.94" />
          <Circle cx="226" cy="320" r="23" fill="#fef9c3" />
        </Svg>
      </Animated.View>

      {/* Subtle Flying Birds drifting gently in the upper sky */}
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { opacity: mountainOpacity, transform: [{ translateX: birdsTranslateX }] },
        ]}
        pointerEvents="none"
      >
        <Svg width="100%" height="100%" viewBox="0 0 360 640" preserveAspectRatio="xMidYMid slice">
          <Path
            d="M206 286 Q211 281 216 286 Q221 281 226 286 M234 278 Q238 274 242 278 Q246 274 250 278 M184 298 Q187 295 190 298 Q193 295 196 298"
            fill="none"
            stroke="#0f172a"
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.6"
          />
        </Svg>
      </Animated.View>

      {/* 2. Layered Blue Mountain Landscape + Green Pine Trees (scales smoothly in) */}
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            opacity: mountainOpacity,
            transform: [{ scale: mountainScale }, { translateY: mountainTranslateY }],
          },
        ]}
        pointerEvents="none"
      >
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 360 640"
          preserveAspectRatio="xMidYMid slice"
        >
          <Defs>
            <LinearGradient id="mtnBlueFar" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#0284c7" stopOpacity="0.78" />
              <Stop offset="100%" stopColor="#0369a1" stopOpacity="0.94" />
            </LinearGradient>
            <LinearGradient id="mtnBlueMid" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#0369a1" />
              <Stop offset="100%" stopColor="#0c4a6e" />
            </LinearGradient>
            <LinearGradient id="mtnBlueNear" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#0f3d5e" />
              <Stop offset="100%" stopColor="#071e30" />
            </LinearGradient>
          </Defs>

          {/* Layered Blue Mountains */}
          <Path
            d="M0 362 L52 314 L108 348 L168 304 L232 340 L298 308 L360 346 L360 440 L0 440 Z"
            fill="url(#mtnBlueFar)"
          />
          <Path
            d="M0 382 L44 346 L98 374 L155 336 L212 370 L276 344 L334 370 L360 356 L360 480 L0 480 Z"
            fill="url(#mtnBlueMid)"
          />
          <Path
            d="M0 412 Q85 380 180 406 Q270 382 360 408 L360 640 L0 640 Z"
            fill="url(#mtnBlueNear)"
          />

          {/* Green Pine Trees & Nature Elements */}
          <G>
            {/* Left cluster */}
            <Polygon points="14,338 2,406 26,406" fill="#064e3b" />
            <Polygon points="14,318 5,368 23,368" fill="#047857" />
            <Polygon points="34,362 20,425 48,425" fill="#065f46" />
            <Polygon points="34,342 23,388 45,388" fill="#059669" />
            <Polygon points="54,386 43,432 65,432" fill="#064e3b" />
            {/* Right cluster */}
            <Polygon points="344,354 330,418 358,418" fill="#064e3b" />
            <Polygon points="344,334 333,380 355,380" fill="#047857" />
            <Polygon points="324,376 312,428 336,428" fill="#065f46" />
            <Polygon points="324,358 315,396 333,396" fill="#10b981" opacity="0.85" />
            {/* Foreground evergreen hillside grass */}
            <Path d="M0 558 Q90 532 190 572 Q290 544 360 568 L360 640 L0 640 Z" fill="#052e26" />
            <Path d="M0 582 Q105 562 205 596 Q300 576 360 594 L360 640 L0 640 Z" fill="#031b1a" />
          </G>
        </Svg>
      </Animated.View>

      {/* 3. Winding Black Road Progressively Drawn from Foreground Towards Horizon */}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: roadOpacity }]} pointerEvents="none">
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 360 640"
          preserveAspectRatio="xMidYMid slice"
        >
          {/* Progressive Road White Border (draws from bottom-left foreground up to horizon) */}
          <Path
            ref={roadShoulderRef}
            d="M8 640 C122 574 288 524 276 460 C266 422 222 412 242 396"
            fill="none"
            stroke="#f8fafc"
            strokeWidth="50"
            strokeLinecap="round"
            strokeDasharray={`${ROAD_PATH_LENGTH}`}
            strokeDashoffset={ROAD_PATH_LENGTH}
          />

          {/* Progressive Road Dark Asphalt Surface */}
          <Path
            ref={roadSurfaceRef}
            d="M8 640 C122 574 288 524 276 460 C266 422 222 412 242 396"
            fill="none"
            stroke="#0b1120"
            strokeWidth="44"
            strokeLinecap="round"
            strokeDasharray={`${ROAD_PATH_LENGTH}`}
            strokeDashoffset={ROAD_PATH_LENGTH}
          />
        </Svg>

        {/* White Dashed Center Lane Markings (revealed upward smoothly without ClipPath mutations) */}
        <Animated.View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: roadDashRevealHeight,
            overflow: 'hidden',
          }}
        >
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: safeHeight }}>
            <Svg
              width="100%"
              height="100%"
              viewBox="0 0 360 640"
              preserveAspectRatio="xMidYMid slice"
            >
              <Path
                d="M8 640 C122 574 288 524 276 460 C266 422 222 412 242 396"
                fill="none"
                stroke="#ffffff"
                strokeWidth="3.6"
                strokeDasharray="14 12"
                strokeLinecap="round"
              />
            </Svg>
          </View>
        </Animated.View>
      </Animated.View>

      {/* TOP & CENTER BRANDING: Airplane Flying Across Sky + "Travel Tracker" Logo & Name */}
      <View style={[styles.topCenterZone, { paddingTop: isCompact ? safeHeight * 0.065 : safeHeight * 0.095 }]}>
        {/* Top Section: Dashed Sky Flight Trail + Traveling Airplane */}
        <View style={[styles.skyStage, { width: planeSpan, height: 52 }]}>
          <Animated.View
            style={{
              width: planeTrailClipWidth,
              height: 52,
              overflow: 'hidden',
              alignSelf: 'flex-start',
            }}
          >
            <Svg width={planeSpan} height={52} viewBox="0 0 260 52">
              <Path
                d="M16 42 Q120 10 228 20"
                fill="none"
                stroke="#0f172a"
                strokeWidth="2.2"
                strokeDasharray="6 6"
                strokeLinecap="round"
                opacity="0.58"
              />
            </Svg>
          </Animated.View>
          <Animated.View
            style={[
              styles.planeActor,
              {
                opacity: planeOpacity,
                transform: [
                  { translateX: planeTranslateX },
                  { translateY: planeTranslateY },
                ],
              },
            ]}
          >
            <Svg width={36} height={28} viewBox="0 0 40 28">
              <Path
                d="M2 12 L16 10 L22 1 L26 2 L22 11 L32 12 L35 8 L38 9 L35 15 L38 21 L35 22 L32 18 L22 19 L26 27 L22 28 L16 20 L2 18 Z"
                fill="#0b1b33"
              />
            </Svg>
          </Animated.View>
        </View>

        {/* Center Section: "Travel Tracker" Title + Swoosh + Pin */}
        <Animated.View
          style={[
            styles.titleContainer,
            {
              opacity: titleOpacity,
              transform: [{ scale: titleScale }],
            },
          ]}
        >
          <Text
            style={[
              styles.titlePrimary,
              { fontSize: titleFontSize, lineHeight: titleFontSize * 1.06 },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            Travel
          </Text>
          <View style={styles.trackerRow}>
            <Text
              style={[
                styles.titleSecondary,
                { fontSize: titleFontSize * 0.76, lineHeight: titleFontSize * 0.88 },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              Tracker
            </Text>
            <Animated.View style={{ marginLeft: 8, transform: [{ scale: titlePinScale }] }}>
              <LocationPinSvg size={Math.round(titleFontSize * 0.76)} />
            </Animated.View>
          </View>
          <Svg width={Math.min(230, safeWidth * 0.6)} height={14} viewBox="0 0 240 14">
            <Path
              d="M12 11 Q122 1 228 6"
              fill="none"
              stroke="#0b1b33"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          </Svg>
        </Animated.View>
      </View>

      {/* CENTER HERO ART: Sequential Road Location Pins + Vintage Camper Van */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Animated.View
          style={[
            styles.pinAnchor,
            {
              left: pin3Pos.x - 10,
              top: pin3Pos.y - 25,
              transform: [{ scale: pin3Scale }],
            },
          ]}
        >
          <LocationPinSvg size={20} />
        </Animated.View>

        <Animated.View
          style={[
            styles.pinAnchor,
            {
              left: pin2Pos.x - 14,
              top: pin2Pos.y - 35,
              transform: [{ scale: pin2Scale }],
            },
          ]}
        >
          <LocationPinSvg size={28} />
        </Animated.View>

        <Animated.View
          style={[
            styles.pinAnchor,
            {
              left: pin1Pos.x - 19,
              top: pin1Pos.y - 47,
              transform: [{ scale: pin1Scale }],
            },
          ]}
        >
          <LocationPinSvg size={38} />
        </Animated.View>

        <Animated.View
          style={[
            styles.vanAnchor,
            {
              left: Math.max(8, vanRoadCenter.x - vanWidth * 0.5),
              top: Math.min(safeHeight - vanHeight - 142, vanRoadCenter.y - vanHeight * 0.88),
              opacity: vanOpacity,
              transform: [
                { translateX: vanTranslateX },
                { translateY: vanTranslateY },
                { scale: vanScale },
              ],
            },
          ]}
        >
          <CamperVanSvg width={vanWidth} />
        </Animated.View>
      </View>

      {/* BOTTOM SECTION: Tagline + Minimal Loading Indicator + "Preparing your journey..." */}
      <View style={[styles.bottomZone, { paddingBottom: isCompact ? 20 : 34 }]} pointerEvents="none">
        <Animated.View
          style={{
            opacity: taglineOpacity,
            transform: [{ translateY: taglineTranslateY }],
            alignItems: 'center',
          }}
        >
          <Text style={[styles.tagline, { fontSize: taglineFontSize }]}>
            Your Journey, Your Story.
          </Text>
        </Animated.View>

        <Animated.View style={[styles.loaderBlock, { opacity: loaderOpacity }]}>
          <View style={styles.loaderTrack}>
            <Animated.View
              style={[
                styles.loaderShimmer,
                { transform: [{ translateX: loaderTranslateX }] },
              ]}
            />
          </View>
          <Text style={styles.preparingText}>Preparing your journey...</Text>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    zIndex: 999,
    backgroundColor: '#e0f7ff',
    overflow: 'hidden',
    justifyContent: 'space-between',
  },
  topCenterZone: {
    alignItems: 'center',
    paddingHorizontal: 24,
    zIndex: 10,
  },
  skyStage: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginBottom: -6,
  },
  planeActor: {
    position: 'absolute',
    top: 4,
  },
  titleContainer: {
    alignItems: 'center',
  },
  titlePrimary: {
    fontWeight: '900',
    fontStyle: 'italic',
    color: '#0b1b33',
    letterSpacing: -1,
    textShadowColor: 'rgba(255, 255, 255, 0.8)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 6,
  },
  trackerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: -4,
  },
  titleSecondary: {
    fontWeight: '800',
    fontStyle: 'italic',
    color: '#0b1b33',
    letterSpacing: -0.5,
    textShadowColor: 'rgba(255, 255, 255, 0.8)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 6,
  },
  pinAnchor: {
    position: 'absolute',
  },
  vanAnchor: {
    position: 'absolute',
  },
  bottomZone: {
    alignItems: 'center',
    paddingHorizontal: 24,
    zIndex: 15,
  },
  tagline: {
    fontWeight: '700',
    color: '#f8fafc',
    letterSpacing: 0.6,
    textAlign: 'center',
    backgroundColor: 'rgba(2, 18, 28, 0.88)',
    paddingHorizontal: 18,
    paddingVertical: 7,
    borderRadius: 999,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.45)',
  },
  loaderBlock: {
    alignItems: 'center',
    marginTop: 12,
    backgroundColor: 'rgba(2, 18, 28, 0.72)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
  },
  loaderTrack: {
    width: 120,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.24)',
    overflow: 'hidden',
  },
  loaderShimmer: {
    width: 52,
    height: '100%',
    borderRadius: 2,
    backgroundColor: '#38bdf8',
  },
  preparingText: {
    marginTop: 7,
    fontSize: 12,
    fontWeight: '600',
    color: '#e2e8f0',
    letterSpacing: 0.4,
  },
});
