import { Canvas, LinearGradient, Path, Skia, vec } from '@shopify/react-native-skia';
import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { Theme } from './theme';
import { useReduceMotion } from './useReduceMotion';

/** The nova's colors: whiter and hotter than a spark's gold, so it reads as something rarer. */
const CORE = ['#FFFFFF', '#FFF3B0', '#FFC21A', '#FF8A00'];
const GLOW = 'rgba(255,200,40,0.7)';
const RAYS = 'rgba(255,184,0,0.45)';

const PULSE_MS = 2200;
const SPIN_MS = 9000;
/** Rays through the centre (each makes two opposite rays), alternating long and short. */
const RAY_ANGLES = [0, 30, 60, 90, 120, 150];

/**
 * The nova: a nova challenge's one life, worth NOVA_VALUE sparks. Drawn as a four-pointed
 * sparkle with a white-hot core, inside a pulsing glow and a slowly turning crown of rays, with
 * a glint that twinkles at its tip. With reduced motion nothing turns or scales: the glow and
 * glint just brighten and fade in place. `spent` draws it dark and still (lost).
 *
 * Only the sparkle is a Skia canvas; the glow, rays and glint are plain views. Each canvas costs a
 * WebGL context on web, where browsers allow only a few per page, and a win screen already has many.
 */
export function Nova({ size, theme, spent = false }: { size: number; theme: Theme; spent?: boolean }) {
  const reduceMotion = useReduceMotion();
  const [pulse] = useState(() => new Animated.Value(0));
  const [spin] = useState(() => new Animated.Value(0));
  const animate = !spent && reduceMotion !== null;
  const moving = animate && !reduceMotion;

  useEffect(() => {
    if (!animate) return;
    const loops = [
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 1, duration: PULSE_MS / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 0, duration: PULSE_MS / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ]),
      ),
      ...(moving
        ? [Animated.loop(Animated.timing(spin, { toValue: 1, duration: SPIN_MS, easing: Easing.linear, useNativeDriver: true }))]
        : []),
    ];
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [animate, moving, pulse, spin]);

  const body = useMemo(() => sparkle(size / 2, size / 2, size * 0.47, size * 0.1), [size]);
  // The rays reach past the nova's box, in a bigger, centred one.
  const outer = size * 1.65;
  const glow = size * 0.6;
  const ray = Math.max(1, size * 0.04);
  const glint = size * 0.4;

  return (
    <View style={{ width: size, height: size }} pointerEvents="none">
      {!spent && (
        <>
          <Animated.View
            style={[
              styles.layer,
              {
                left: (size - glow) / 2,
                top: (size - glow) / 2,
                width: glow,
                height: glow,
                borderRadius: glow / 2,
                backgroundColor: GLOW,
                boxShadow: `0 0 ${size * 0.45}px ${size * 0.3}px ${GLOW}`,
                opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.65, 1] }),
                transform: moving ? [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.1] }) }] : [],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.layer,
              {
                left: (size - outer) / 2,
                top: (size - outer) / 2,
                width: outer,
                height: outer,
                opacity: moving ? 1 : pulse.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }),
                transform: moving ? [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] : [],
              },
            ]}
          >
            {RAY_ANGLES.map((angle, k) => {
              const length = outer * (k % 2 ? 0.7 : 1);
              return (
                <View
                  key={angle}
                  style={[
                    styles.layer,
                    {
                      left: (outer - length) / 2,
                      top: (outer - ray) / 2,
                      width: length,
                      height: ray,
                      borderRadius: ray / 2,
                      backgroundColor: RAYS,
                      transform: [{ rotate: `${angle}deg` }],
                    },
                  ]}
                />
              );
            })}
          </Animated.View>
        </>
      )}
      <Canvas style={{ width: size, height: size }}>
        <Path path={body} color={spent ? theme.border : undefined}>
          {!spent && <LinearGradient start={vec(size * 0.25, 0)} end={vec(size * 0.75, size)} colors={CORE} positions={[0, 0.3, 0.65, 1]} />}
        </Path>
        <Path
          path={body}
          color={spent ? theme.textMuted : theme.starOutline}
          style="stroke"
          strokeWidth={Math.max(1, size * 0.045)}
          strokeJoin="round"
        />
      </Canvas>
      {!spent && (
        <Animated.View
          style={[
            styles.layer,
            {
              left: size * 0.62,
              top: -size * 0.04,
              width: glint,
              height: glint,
              opacity: pulse.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 0.2, 1] }),
              transform: moving
                ? [
                    { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) },
                    { rotate: pulse.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] }) },
                  ]
                : [],
            },
          ]}
        >
          {/* A twinkle: two crossed slivers of light. */}
          {[0, 90].map((angle) => (
            <View
              key={angle}
              style={[
                styles.layer,
                {
                  left: 0,
                  top: (glint - ray) / 2,
                  width: glint,
                  height: ray,
                  borderRadius: ray / 2,
                  backgroundColor: '#FFFFFF',
                  boxShadow: `0 0 ${ray * 2}px ${ray / 2}px rgba(255,255,255,0.9)`,
                  transform: [{ rotate: `${angle}deg` }],
                },
              ]}
            />
          ))}
        </Animated.View>
      )}
    </View>
  );
}

/**
 * The call to action for a nova challenge: a gold button with the nova on it and a glow that
 * breathes around it, so it outshines the plain buttons next to it. Meant to be the screen's
 * primary action whenever a nova is on offer. With reduced motion the glow fades without moving.
 */
export function NovaButton({
  label,
  detail,
  theme,
  onPress,
}: {
  label: string;
  /** A second line under the label, e.g. what the nova is worth. */
  detail?: string;
  theme: Theme;
  onPress(): void;
}) {
  const reduceMotion = useReduceMotion();
  const [glow] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduceMotion === null) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, { toValue: 1, duration: PULSE_MS / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(glow, { toValue: 0, duration: PULSE_MS / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [glow, reduceMotion]);

  return (
    <View style={styles.buttonWrap}>
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          styles.buttonGlow,
          {
            boxShadow: `0 0 18px 4px ${GLOW}`,
            opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
          },
        ]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={detail ? `${label}. ${detail}` : label}
        onPress={onPress}
        style={({ pressed }) => [styles.button, { backgroundColor: theme.star, borderColor: theme.starOutline, opacity: pressed ? 0.8 : 1 }]}
      >
        <Nova size={30} theme={theme} />
        <View style={styles.buttonText}>
          <Text style={[styles.buttonLabel, { color: NOVA_BUTTON_TEXT }]}>{label}</Text>
          {detail && <Text style={[styles.buttonDetail, { color: NOVA_BUTTON_TEXT }]}>{detail}</Text>}
        </View>
      </Pressable>
    </View>
  );
}

/** Dark text on the gold button, in both themes (the gold is the same in both). */
const NOVA_BUTTON_TEXT = '#1D1B16';

/** A four-pointed sparkle centred on (cx, cy): points `r` out, pinched to `waist` between them. */
function sparkle(cx: number, cy: number, r: number, waist: number) {
  const b = Skia.PathBuilder.Make().moveTo(cx, cy - r);
  b.quadTo(cx + waist, cy - waist, cx + r, cy);
  b.quadTo(cx + waist, cy + waist, cx, cy + r);
  b.quadTo(cx - waist, cy + waist, cx - r, cy);
  b.quadTo(cx - waist, cy - waist, cx, cy - r);
  b.close();
  return b.build();
}

const styles = StyleSheet.create({
  layer: { position: 'absolute' },
  buttonWrap: { alignSelf: 'stretch' },
  buttonGlow: { borderRadius: 18 },
  button: {
    minHeight: 58,
    borderRadius: 18,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  buttonText: { alignItems: 'flex-start' },
  buttonLabel: { fontSize: 19, fontWeight: '800' },
  buttonDetail: { fontSize: 13, fontWeight: '600', opacity: 0.8 },
});
