export function readinessScores(entry) {
  const values = {
    sleep_quality: entry?.sleepQuality ?? entry?.sleep_quality,
    fatigue: entry?.energy ?? entry?.fatigue,
    soreness: entry?.soreness,
    stress: entry?.stress,
    mood: entry?.mood,
    prs: entry?.prs,
  };
  return Object.fromEntries(Object.entries(values).filter(([key, n]) =>
    Number.isInteger(n) && (key === "prs" ? n >= 0 && n <= 10 : n >= 1 && n <= 5)));
}

export function ridesOn(activities, date) {
  return activities.filter(a => a.sport === "cycling" && a.date === date && a.id)
    .sort((a, b) => (b.start || "").localeCompare(a.start || ""));
}

export function rating(ride) {
  const value = ride?.srpe;
  return Number.isFinite(value) && value >= 1 && value <= 10 ? value : null;
}

const keys = ["recovery", "endurance", "tempo", "threshold", "vo2", "sprint"];
const palette = ["#5C8AE6", "#1FA378", "#F0BE1A", "#F47216", "#E95353", "#BA89FF"];

// Both block.power and zoneBounds are percentages of cycling FTP.
export function zoneColors(profile) {
  const zones = profile?.zones;
  const bounds = profile?.effective?.cycling?.zoneBounds ?? keys.slice(0, -1).map(k => zones?.[k]?.hi);
  if (!Array.isArray(bounds) || bounds.length !== 5 ||
    !bounds.every((x, i) => Number.isFinite(x) && x > (bounds[i - 1] ?? 0))) return [];
  return keys.map((key, index) => {
    const color = zones?.[key]?.vivid;
    return {
      upper: bounds[index] ?? Infinity,
      color: /^#[0-9a-f]{6}$/i.test(color) ? color : palette[index],
    };
  });
}
