const toRad = (deg: number) => (deg * Math.PI) / 180
const toDeg = (rad: number) => (rad * 180) / Math.PI

/**
 * Converts a virtual (bicycle-model) steering angle into individual left/right
 * front-wheel angles using Ackermann geometry. Negative = left.
 */
export function ackermannWheelAngles(centerAngle: number, wheelbase = 1.6, track = 1.1) {
  if (Math.abs(centerAngle) < 0.01) return { left: 0, right: 0, radius: Infinity }
  const sign = Math.sign(centerAngle)
  const radius = wheelbase / Math.tan(toRad(Math.abs(centerAngle)))
  const inner = toDeg(Math.atan(wheelbase / (radius - track / 2)))
  const outer = toDeg(Math.atan(wheelbase / (radius + track / 2)))
  return sign < 0
    ? { left: -inner, right: -outer, radius }
    : { left: outer, right: inner, radius }
}
