import { Link } from '../interfaces/interfaces';

export const SR_INTERVALS = [1, 3, 7, 14, 30, 60, 90];

export const REMINDER_MAP: Record<string, number> = {
  tomorrow: 0,
  '1week': 2,
  '1month': 4,
};

export const MAX_TODAYS_PICKS = 5;
export const MIN_LINKS_TO_SHOW = 10;

export const ON_THIS_DAY_MILESTONES = [7, 30, 365];

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function calculateNextResurface(intervalIdx: number, baseDate: Date = new Date()): Date {
  const days = SR_INTERVALS[Math.min(intervalIdx, SR_INTERVALS.length - 1)];
  const next = new Date(baseDate);
  next.setDate(next.getDate() + days);
  next.setHours(9, 0, 0, 0);
  return next;
}

export function advanceInterval(link: Link): { newIdx: number; nextAt: Date | null } {
  const currentIdx = link.resurfaceIntervalIdx ?? -1;
  const newIdx = currentIdx + 1;

  if (newIdx >= SR_INTERVALS.length) {
    return { newIdx, nextAt: null };
  }

  const nextAt = calculateNextResurface(newIdx);
  return { newIdx, nextAt };
}

export function scoreLink(link: Link, now: Date = new Date()): number {
  let score = 0;

  if (!link.lastSurfacedAt) {
    score += 50;
  }

  const created = new Date(link.createdAt).getTime();
  const ageDays = (now.getTime() - created) / (1000 * 60 * 60 * 24);
  score += Math.min(ageDays * 2, 60);

  if (link.state === 'unread') {
    score += 20;
  }

  if (link.lastSurfacedAt) {
    const lastSurfaced = new Date(link.lastSurfacedAt).getTime();
    const daysSinceSurfaced = (now.getTime() - lastSurfaced) / (1000 * 60 * 60 * 24);
    score += Math.min(daysSinceSurfaced * 10, 40);
  }

  return score;
}

export function isEligibleForResurfacing(link: Link, now: Date = new Date()): boolean {
  if (!link.resurfaceEnabled) return false;
  if (link.skipResurface) return false;
  if (link.state === 'archived') return false;
  if (link.status === 'dead' && !link.ignored) return false;
  if (link.readAt) return false;
  if (!link.nextResurfaceAt) return false;

  const nextAt = new Date(link.nextResurfaceAt);
  return startOfDay(nextAt).getTime() <= startOfDay(now).getTime();
}

export function getTodaysPicks(links: Link[], now: Date = new Date()): Link[] {
  const eligible = links.filter(link => isEligibleForResurfacing(link, now));

  const scored = eligible.map(link => ({
    link,
    score: scoreLink(link, now),
  }));

  scored.sort((a, b) => b.score - a.score);

  return scored.map(s => s.link);
}

export function autoSnoozeStale(links: Link[], now: Date = new Date()): { id: string; changes: Partial<Link> }[] {
  const results: { id: string; changes: Partial<Link> }[] = [];
  const today = startOfDay(now);

  for (const link of links) {
    if (!isEligibleForResurfacing(link, now)) continue;
    const nextDate = startOfDay(new Date(link.nextResurfaceAt!));
    if (nextDate.getTime() >= today.getTime()) continue;
    results.push({ id: link.id, changes: handleLinkOpened(link) });
  }

  return results;
}

export function getOnThisDay(links: Link[], now: Date = new Date()): { milestone: number; links: Link[] }[] {
  const results: { milestone: number; links: Link[] }[] = [];

  for (const milestone of ON_THIS_DAY_MILESTONES) {
    const targetDate = new Date(now);
    targetDate.setDate(targetDate.getDate() - milestone);

    const targetDay = targetDate.toISOString().split('T')[0];

    const matched = links.filter(link => {
      if (link.state === 'archived') return false;
      if (link.status === 'dead' && !link.ignored) return false;
      try {
        const linkDay = link.createdAt.split('T')[0];
        return linkDay === targetDay;
      } catch {
        return false;
      }
    });

    if (matched.length > 0) {
      results.push({
        milestone,
        links: matched.slice(0, MAX_TODAYS_PICKS),
      });
    }
  }

  return results;
}

export function handleLinkOpened(link: Link): Partial<Link> {
  const now = new Date();
  const { newIdx, nextAt } = advanceInterval(link);

  const changes: Partial<Link> = {
    lastSurfacedAt: now.toISOString(),
    resurfaceIntervalIdx: newIdx,
  };

  if (nextAt) {
    changes.nextResurfaceAt = nextAt.toISOString();
  }

  return changes;
}

export function handleMarkRead(link: Link): Partial<Link> {
  const now = new Date();
  const { newIdx } = advanceInterval(link);

  return {
    readAt: now.toISOString(),
    resurfaceIntervalIdx: newIdx,
    lastSurfacedAt: now.toISOString(),
  };
}

export function handleSkipResurface(link: Link): Partial<Link> {
  return {
    skipResurface: true,
  };
}

export function handleRequeueResurface(link: Link): Partial<Link> {
  return {
    skipResurface: false,
    readAt: undefined,
    resurfaceIntervalIdx: 0,
    nextResurfaceAt: calculateNextResurface(0).toISOString(),
  };
}

export function prepareResurfaceOnSave(reminderChoice: 'tomorrow' | '1week' | '1month' | null): Partial<Link> {
  if (!reminderChoice) {
    return {
      resurfaceEnabled: false,
      skipResurface: false,
    };
  }

  const intervalIdx = REMINDER_MAP[reminderChoice] ?? 0;
  const nextAt = calculateNextResurface(intervalIdx);

  return {
    resurfaceEnabled: true,
    resurfaceIntervalIdx: intervalIdx,
    reminderChoice,
    nextResurfaceAt: nextAt.toISOString(),
    skipResurface: false,
  };
}
