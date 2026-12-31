// Data-driven Live Events Engine (America/New_York clock)

const ET_TZ = "America/New_York";

export function getETParts(date = new Date()) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: ET_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  });
  const parts = {};
  for (const p of fmt.formatToParts(date)) {
    parts[p.type] = p.value;
  }
  const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const hour = Number(parts.hour) === 24 ? 0 : Number(parts.hour);
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    dow: dayMap[parts.weekday],
    hour,
    minute: Number(parts.minute),
    second: Number(parts.second),
    dateKey: `${parts.year}-${parts.month}-${parts.day}`
  };
}

// Convert ET wall-clock components to a monotonic pseudo-epoch (minutes) for exact duration math
function etWallToMinutes(y, m, d, h, min) {
  return Math.floor(Date.UTC(y, m - 1, d, h, min, 0) / 60000);
}

function parseETIsoToMinutes(iso) {
  const [datePart, timePart = "00:00:00"] = iso.split("T");
  const [y, m, d] = datePart.split("-").map(Number);
  const [h, min] = timePart.split(":").map(Number);
  return etWallToMinutes(y, m, d, h, min);
}

export function formatCountdown(minutesRemaining) {
  if (minutesRemaining <= 0) return "Soon";
  const d = Math.floor(minutesRemaining / 1440);
  const h = Math.floor((minutesRemaining % 1440) / 60);
  const m = Math.floor(minutesRemaining % 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function computeLiveEvents(config, now = new Date()) {
  const et = getETParts(now);
  const nowMin = etWallToMinutes(et.year, et.month, et.day, et.hour, et.minute);

  // 1. Season calculation (4-week cycle aligned to Monday anchor)
  const [ay, am, ad] = config.seasonAnchorMondayET.split("-").map(Number);
  const anchorMin = etWallToMinutes(ay, am, ad, 10, 0);
  const seasonLenMin = config.seasonLengthDays * 1440;
  let elapsedSeasonMin = nowMin - anchorMin;
  if (elapsedSeasonMin < 0) elapsedSeasonMin = 0;
  const seasonIndex = Math.floor(elapsedSeasonMin / seasonLenMin);
  const seasonElapsedInCycle = elapsedSeasonMin % seasonLenMin;
  const seasonRemainingMin = seasonLenMin - seasonElapsedInCycle;
  const seasonDef = config.seasons[seasonIndex % config.seasons.length];
  const seasonDay = Math.floor(seasonElapsedInCycle / 1440) + 1;

  // 2. Weekly Elemental Surge (Mon 10:00 AM ET -> next Mon 10:00 AM ET)
  const weekLenMin = 7 * 1440;
  const weekNumber = Math.floor(elapsedSeasonMin / weekLenMin);
  const weekElapsed = elapsedSeasonMin % weekLenMin;
  const weekRemainingMin = weekLenMin - weekElapsed;
  const surgeRot = config.weeklySurgeSchedule.rotation;
  const boostedElement = surgeRot[weekNumber % surgeRot.length];
  const weeklySurge = {
    active: true,
    weekNumber: weekNumber + 1,
    element: boostedElement,
    name: config.weeklySurgeSchedule.names[boostedElement] || "Elemental Surge",
    multiplier: config.weeklySurgeSchedule.boostMultiplier,
    endsIn: formatCountdown(weekRemainingMin),
    remainingMin: weekRemainingMin,
    challengeTarget: config.weeklySurgeSchedule.weeklyChallengeTarget,
    challengeReward: config.weeklySurgeSchedule.weeklyChallengeRewardCrystals
  };

  // 3. Mid-week 48h Flash Offer (Wed 6:00 PM ET -> Fri 6:00 PM ET)
  // Within the week starting Mon 10:00 AM ET:
  // Wed 18:00 is +2d 8h = 56h = 3360 min from Mon 10:00 AM
  const flashStartOffset = 56 * 60;
  const flashDurMin = config.midweekFlashSchedule.durationHours * 60;
  const flashEndOffset = flashStartOffset + flashDurMin;
  const flashActive = weekElapsed >= flashStartOffset && weekElapsed < flashEndOffset;
  const flashOfferDef = config.midweekFlashSchedule.offers[weekNumber % config.midweekFlashSchedule.offers.length];
  const flashOffer = {
    active: flashActive,
    offer: flashOfferDef,
    endsIn: flashActive ? formatCountdown(flashEndOffset - weekElapsed) : null,
    startsIn: !flashActive
      ? formatCountdown(weekElapsed < flashStartOffset ? flashStartOffset - weekElapsed : weekLenMin - weekElapsed + flashStartOffset)
      : null
  };

  // 4. Weekend Realm Raid (Fri 5:00 PM ET -> Sun 11:59 PM ET)
  // Fri 17:00 is +4d 7h = 103h = 6180 min from Mon 10:00 AM
  // Sun 23:59 is +6d 13h 59m = 9479 min from Mon 10:00 AM
  const raidStartOffset = 103 * 60;
  const raidEndOffset = 6 * 1440 + 13 * 60 + 59;
  const raidActive = weekElapsed >= raidStartOffset && weekElapsed <= raidEndOffset;
  const weekendRaid = {
    active: raidActive,
    name: config.weekendRaidSchedule.name,
    clubPointMultiplier: config.weekendRaidSchedule.clubPointMultiplier,
    bonusCrystals: config.weekendRaidSchedule.bonusCrystals,
    endsIn: raidActive ? formatCountdown(raidEndOffset - weekElapsed) : null,
    startsIn: !raidActive
      ? formatCountdown(weekElapsed < raidStartOffset ? raidStartOffset - weekElapsed : weekLenMin - weekElapsed + raidStartOffset)
      : null
  };

  // 5. Monthly Patch & Cosmetic Shop Rotation (first Saturday of the month)
  const firstOfMonthDow = new Date(Date.UTC(et.year, et.month - 1, 1)).getUTCDay();
  const firstSatDay = ((6 - firstOfMonthDow + 7) % 7) + 1;
  const rotIdx = (et.month - 1 + (et.day >= firstSatDay ? 1 : 0)) % config.monthlyPatchSchedule.rotations.length;
  const monthlyRotation = config.monthlyPatchSchedule.rotations[rotIdx];

  // 6. Manual Holiday / Special Overrides
  const activeOverrides = (config.overrides || []).filter((ov) => {
    const s = parseETIsoToMinutes(ov.startET);
    const e = parseETIsoToMinutes(ov.endET);
    return nowMin >= s && nowMin <= e;
  }).map((ov) => ({
    ...ov,
    endsIn: formatCountdown(parseETIsoToMinutes(ov.endET) - nowMin)
  }));

  return {
    et,
    season: {
      ...seasonDef,
      number: seasonIndex + 1,
      day: seasonDay,
      totalDays: config.seasonLengthDays,
      endsIn: formatCountdown(seasonRemainingMin)
    },
    weeklySurge,
    flashOffer,
    weekendRaid,
    monthlyRotation,
    activeOverrides
  };
}
