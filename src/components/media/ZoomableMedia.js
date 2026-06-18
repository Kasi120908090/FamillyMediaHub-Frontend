import React, { memo, useCallback, useEffect, useMemo, useRef } from "react";
import { Animated, StyleSheet, View } from "react-native";
import {
  PanGestureHandler,
  PinchGestureHandler,
  TapGestureHandler,
  State,
} from "react-native-gesture-handler";

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;
const SWIPE_DOWN_THRESHOLD = 150;
const SWIPE_DOWN_MAX_X_DELTA = 100;
const ACTIVE_OFFSET = [-10, 10];

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

function ZoomableMedia({
  children,
  style,
  contentStyle,
  resetKey,
  onZoomChange,
  onSwipeDown,
  controls = true,
}) {
  const baseScale = useRef(new Animated.Value(1)).current;
  const pinchScale = useRef(new Animated.Value(1)).current;
  const scale = useRef(
    Animated.multiply(baseScale, pinchScale).interpolate({
      inputRange: [MIN_SCALE, MAX_SCALE],
      outputRange: [MIN_SCALE, MAX_SCALE],
      extrapolate: "clamp",
    })
  ).current;
  const pan = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const lastScale = useRef(1);
  const lastPan = useRef({ x: 0, y: 0 });
  const containerSize = useRef({ width: 0, height: 0 }).current;
  const panRef = useRef(null);
  const pinchRef = useRef(null);
  const doubleTapRef = useRef(null);
  const isZoomed = useRef(false);
  const onZoomChangeRef = useRef(onZoomChange);
  const lastReportedScaleRef = useRef(1);
  const pinchSimultaneousHandlers = useMemo(() => [panRef, doubleTapRef], []);
  const panSimultaneousHandlers = useMemo(() => [pinchRef, doubleTapRef], []);
  const tapSimultaneousHandlers = useMemo(() => [pinchRef, panRef], []);

  useEffect(() => {
    onZoomChangeRef.current = onZoomChange;
  }, [onZoomChange]);

  const reportZoomChange = useCallback((nextScale) => {
    if (Object.is(lastReportedScaleRef.current, nextScale)) {
      return;
    }

    lastReportedScaleRef.current = nextScale;
    onZoomChangeRef.current?.(nextScale);
  }, []);

  useEffect(() => {
    baseScale.setValue(1);
    pinchScale.setValue(1);
    lastScale.current = 1;
    lastPan.current = { x: 0, y: 0 };
    isZoomed.current = false;

    Animated.parallel([
      Animated.spring(pan.x, { toValue: 0, useNativeDriver: true }),
      Animated.spring(pan.y, { toValue: 0, useNativeDriver: true }),
    ]).start(() => {
      pan.setOffset({ x: 0, y: 0 });
      pan.setValue({ x: 0, y: 0 });
    });

    reportZoomChange(1);
  }, [baseScale, pan, pinchScale, reportZoomChange, resetKey]);

  useEffect(() => {
    return () => {
      baseScale.stopAnimation();
      pinchScale.stopAnimation();
      pan.x.stopAnimation();
      pan.y.stopAnimation();
    };
  }, [baseScale, pan.x, pan.y, pinchScale]);

  const onLayout = useCallback((event) => {
    const { width, height } = event.nativeEvent.layout;
    containerSize.width = width;
    containerSize.height = height;
  }, [containerSize]);

  const onPinchEvent = useMemo(
    () => Animated.event(
      [{ nativeEvent: { scale: pinchScale } }],
      { useNativeDriver: true }
    ),
    [pinchScale]
  );

  const onPinchStateChange = useCallback(({ nativeEvent }) => {
    if (nativeEvent.oldState !== State.ACTIVE) {
      return;
    }

    const { focalX, focalY, scale: gestureScale } = nativeEvent;
    const nextScale = clamp(lastScale.current * gestureScale, MIN_SCALE, MAX_SCALE);

    if (nextScale > MIN_SCALE && containerSize.width > 0 && focalX !== undefined) {
      const centerX = containerSize.width / 2;
      const centerY = containerSize.height / 2;

      lastPan.current.x += (focalX - centerX) * (1 - gestureScale);
      lastPan.current.y += (focalY - centerY) * (1 - gestureScale);

      pan.setOffset(lastPan.current);
      pan.setValue({ x: 0, y: 0 });
    }

    lastScale.current = nextScale;
    baseScale.setValue(nextScale);
    pinchScale.setValue(1);
    isZoomed.current = nextScale > MIN_SCALE;
    reportZoomChange(nextScale);

    if (nextScale <= MIN_SCALE) {
      lastPan.current = { x: 0, y: 0 };
      pan.flattenOffset();
      Animated.spring(pan, {
        toValue: { x: 0, y: 0 },
        useNativeDriver: true,
      }).start();
    }
  }, [baseScale, containerSize, pan, pinchScale, reportZoomChange]);

  const onPanEvent = useMemo(
    () => Animated.event(
      [{ nativeEvent: { translationX: pan.x, translationY: pan.y } }],
      { useNativeDriver: true }
    ),
    [pan.x, pan.y]
  );

  const onPanStateChange = useCallback(({ nativeEvent }) => {
    if (nativeEvent.state === State.BEGAN) {
      pan.setOffset(lastPan.current);
      pan.setValue({ x: 0, y: 0 });
    }

    if (nativeEvent.oldState !== State.ACTIVE) {
      return;
    }

    const translationX = nativeEvent.translationX;
    const translationY = nativeEvent.translationY;
    const totalX = lastPan.current.x + translationX;
    const totalY = lastPan.current.y + translationY;

    if (lastScale.current <= MIN_SCALE) {
      if (
        onSwipeDown &&
        translationY > SWIPE_DOWN_THRESHOLD &&
        Math.abs(translationX) < SWIPE_DOWN_MAX_X_DELTA
      ) {
        onSwipeDown();
        return;
      }

      lastPan.current = { x: 0, y: 0 };
      Animated.parallel([
        Animated.spring(pan.x, { toValue: 0, useNativeDriver: true }),
        Animated.spring(pan.y, { toValue: 0, useNativeDriver: true }),
      ]).start(() => {
        pan.setOffset({ x: 0, y: 0 });
        pan.setValue({ x: 0, y: 0 });
      });
      return;
    }

    lastPan.current = { x: totalX, y: totalY };
    pan.setOffset(lastPan.current);
    pan.setValue({ x: 0, y: 0 });
  }, [onSwipeDown, pan]);

  const onDoubleTapStateChange = useCallback(({ nativeEvent }) => {
    if (nativeEvent.state !== State.ACTIVE) {
      return;
    }

    const nextScale = lastScale.current > MIN_SCALE ? MIN_SCALE : DOUBLE_TAP_SCALE;
    lastScale.current = nextScale;
    isZoomed.current = nextScale > MIN_SCALE;
    reportZoomChange(nextScale);

    Animated.spring(baseScale, { toValue: nextScale, useNativeDriver: true }).start(() => {
      if (nextScale <= MIN_SCALE) {
        lastPan.current = { x: 0, y: 0 };
        pan.flattenOffset();
        Animated.spring(pan, {
          toValue: { x: 0, y: 0 },
          useNativeDriver: true,
        }).start();
      }
    });
  }, [baseScale, pan, reportZoomChange]);

  const animatedStyle = useMemo(() => ({
    transform: [
      { translateX: pan.x },
      { translateY: pan.y },
      { scale },
    ],
  }), [pan.x, pan.y, scale]);

  return (
    <View style={[styles.container, style]} onLayout={onLayout}>
      <PinchGestureHandler
        ref={pinchRef}
        simultaneousHandlers={pinchSimultaneousHandlers}
        onGestureEvent={onPinchEvent}
        onHandlerStateChange={onPinchStateChange}
        minPointers={2}
      >
        <Animated.View style={styles.fill}>
          <PanGestureHandler
            ref={panRef}
            simultaneousHandlers={panSimultaneousHandlers}
            onGestureEvent={onPanEvent}
            onHandlerStateChange={onPanStateChange}
            enabled
            minPointers={1}
            maxPointers={2}
            activeOffsetX={ACTIVE_OFFSET}
            activeOffsetY={ACTIVE_OFFSET}
          >
            <Animated.View style={styles.fill}>
              <TapGestureHandler
                ref={doubleTapRef}
                numberOfTaps={2}
                simultaneousHandlers={tapSimultaneousHandlers}
                onHandlerStateChange={onDoubleTapStateChange}
              >
                <Animated.View style={[styles.content, contentStyle, animatedStyle]}>
                  {children}
                </Animated.View>
              </TapGestureHandler>
            </Animated.View>
          </PanGestureHandler>
        </Animated.View>
      </PinchGestureHandler>
      {controls ? <View style={styles.controls} /> : null}
    </View>
  );
}

export default memo(ZoomableMedia);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: "hidden",
  },
  fill: {
    flex: 1,
  },
  content: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  controls: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 4,
    overflow: "hidden",
    backgroundColor: "rgba(17,24,39,0.78)",
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.16)",
  },
});
