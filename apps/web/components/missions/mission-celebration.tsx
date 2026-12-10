export function MissionCelebration({ xp }: { xp: number }) {
  return (
    <p className="mission-celebration" role="status">
      <span aria-hidden>🎉</span> ¡Misión completada! +{xp} XP
    </p>
  );
}
