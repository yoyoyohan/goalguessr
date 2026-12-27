import { PITCH } from "../engine/pitch";

export const FIVE = 5;
/** What a right answer is worth in Quick eye: all of it at the start, one point by the time the ball is in. */
export const TOP_VALUE = 10;
export const valueAt = (t: number, from: number, goalTime: number) => Math.min(Math.max(TOP_VALUE - Math.floor(((t - from) / (goalTime - from)) * TOP_VALUE), 1), TOP_VALUE);

/** The goal in six parts as the shooter sees it: left, middle and right, high and then low. */
export const ZONES = ["Top left", "Top middle", "Top right", "Bottom left", "Bottom middle", "Bottom right"];
export function zoneOf(ball: { x: number; z: number }): number {
  const third = (PITCH.rightPost - PITCH.leftPost) / 3;
  const across = Math.min(Math.max(Math.floor((ball.x - PITCH.leftPost) / third), 0), 2);
  return across + (ball.z > PITCH.barHeight / 2 ? 0 : 3);
}
/** Three points for the exact spot, one for the right side at the wrong height. */
export const zonePoints = (picked: number, answer: number) => (picked === answer ? 3 : picked % 3 === answer % 3 ? 1 : 0);
