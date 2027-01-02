import type { GoalTier } from "@/components/ui/keepsake-art";
export const plants: Record<GoalTier, string[]>;
export const stages: Record<GoalTier, number>;
export function plantArt(name: string, stage: number, count?: number): string;
