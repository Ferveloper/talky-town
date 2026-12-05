import Link from "next/link";
import {
  Award,
  Flame,
  Sparkles,
  AlertCircle,
  RotateCcw,
  Mic,
  MessageCircle,
  PawPrint,
  Flag,
  BadgeCheck,
  Trophy,
  Star,
  Rocket,
} from "lucide-react";
import type { ProgressResponse, ChildProfileResponse } from "@talkytown/shared";
import { cn } from "@/lib/utils";
import { Button, type ButtonProps } from "./button";
export function TalkyButton({ className, ...props }: ButtonProps) {
  return (
    <Button
      className={cn("talky-button h-auto whitespace-normal text-base", className)}
      {...props}
    />
  );
}
export function TalkyCard({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <section className={cn("talky-card", className)}>{children}</section>;
}
export function FallbackStateCard({
  text,
  retry,
  busy = false,
}: {
  text: string;
  retry?: () => void;
  busy?: boolean;
}) {
  return (
    <div className="fallback" role="alert">
      <AlertCircle aria-hidden />
      <p>{text}</p>
      {retry && (
        <button className="talky-button secondary" onClick={retry} disabled={busy}>
          <RotateCcw size={18} aria-hidden />
          Reintentar
        </button>
      )}
      <Link href="/login">Entrar de nuevo</Link>
    </div>
  );
}
export function LoadingCard() {
  return (
    <div className="talky-card loading" role="status">
      Preparando tu aventura…
      <span className="loading-dot" aria-hidden />
    </div>
  );
}
export function AvatarDisplay({
  code,
  state = "idle",
  compact = false,
}: {
  code: string | null;
  state?: "idle" | "thinking" | "encouraging" | "celebrating" | "listening" | "speaking";
  compact?: boolean;
}) {
  const name = code === "luna" ? "Luna" : code === "max" ? "Max" : "Acompañante";
  const labels = {
    idle: "Listo para practicar",
    thinking: "Preparando una respuesta",
    encouraging: "Vamos paso a paso",
    celebrating: "¡Buen trabajo!",
    listening: "Escuchando tu frase",
    speaking: "Hablando contigo",
  };
  return (
    <div className={cn("avatar-display", compact && "compact", state)}>
      {code === "luna" ? (
        <img
          src="/avatars/luna.png"
          alt="Luna, un búho amigable"
          width={compact ? 88 : 200}
          height={compact ? 88 : 200}
        />
      ) : code === "max" ? (
        <img
          src="/avatars/max.png"
          alt="Max, un zorro explorador con una pequeña bandolera"
          width={compact ? 88 : 200}
          height={compact ? 88 : 200}
        />
      ) : (
        <Sparkles size={64} />
      )}
      <strong>{name}</strong>
      <span className="avatar-state" role="status">
        {labels[state]}
      </span>
    </div>
  );
}
export function StreakBadge({ days }: { days: number }) {
  return (
    <span className="streak">
      <Flame size={20} aria-hidden />
      {days} {days === 1 ? "día" : "días"} de racha
    </span>
  );
}
export function XpProgressBar({ progress }: { progress: ProgressResponse }) {
  return (
    <div className="xp-block">
      <div className="row between">
        <strong>Nivel {progress.gamificationLevel}</strong>
        <span>{progress.xpTotal} XP</span>
      </div>
      <progress
        aria-label="Progreso al siguiente nivel"
        max={progress.levelProgress.xpPerLevel}
        value={progress.levelProgress.xpIntoLevel}
      />
      <small>{progress.levelProgress.xpToNextLevel} XP para el siguiente nivel</small>
    </div>
  );
}
export function ProfileCard({ profile }: { profile: ChildProfileResponse }) {
  return (
    <Link className="talky-card profile-card" href={`/child/${profile.id}`}>
      <AvatarDisplay code={profile.avatarCode} compact />
      <h2>{profile.alias}</h2>
      <p>
        Nivel {profile.gamificationLevel} · {profile.xpTotal} XP
      </p>
      <StreakBadge days={profile.streakDays} />
      <span className="talky-button">¡Vamos a jugar!</span>
    </Link>
  );
}
const badgeIcons: Record<string, typeof Award> = {
  "message-circle": MessageCircle,
  mic: Mic,
  "paw-print": PawPrint,
  flag: Flag,
  flame: Flame,
  sparkles: Sparkles,
  "badge-check": BadgeCheck,
  trophy: Trophy,
  star: Star,
  rocket: Rocket,
};
export function BadgeIcon({ icon, size = 44 }: { icon: string; size?: number }) {
  const Icon = badgeIcons[icon] || Award;
  return <Icon size={size} aria-hidden />;
}
export function RewardBadgeCard({ badge }: { badge: ProgressResponse["badgeCatalog"][number] }) {
  return (
    <TalkyCard className={cn("badge-card", !badge.unlocked && "locked")}>
      <BadgeIcon icon={badge.icon} />
      <h3 lang="en">{badge.title}</h3>
      <p lang="en">{badge.description}</p>
      <span>{badge.unlocked ? "¡Conseguida!" : "Por descubrir"}</span>
    </TalkyCard>
  );
}
