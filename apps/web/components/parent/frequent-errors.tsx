import { TrendingUp } from "lucide-react";
import type { FrequentErrorPattern } from "@talkytown/shared";
import { TalkyCard } from "@/components/ui/talky";

export function FrequentErrors({ errors }: { errors: FrequentErrorPattern[] }) {
  return (
    <TalkyCard className="adult-card improvement-card">
      <h2>
        <TrendingUp size={22} aria-hidden /> Área de mejora
      </h2>
      {errors.length === 0 ? (
        <p>
          Todavía no hay errores que se repitan en los últimos 30 días. Seguiremos observando con
          calma.
        </p>
      ) : (
        <>
          <p>
            Patrones que se repiten en los últimos 30 días. Son fragmentos agrupados, no frases
            completas.
          </p>
          <ul className="error-patterns">
            {errors.map((error) => (
              <li key={`${error.from}→${error.to}`}>
                <span className="error-fix">
                  <span lang="en" className="error-from">
                    {error.from}
                  </span>{" "}
                  <span role="img" aria-label="se corrige como">
                    →
                  </span>{" "}
                  <span lang="en" className="error-to">
                    {error.to}
                  </span>
                </span>
                <span className="error-count">
                  ×{error.count}
                  <span className="sr-only"> {error.count === 1 ? "vez" : "veces"}</span>
                </span>
                {error.explanation && (
                  <small lang="en" className="error-explanation">
                    {error.explanation}
                  </small>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </TalkyCard>
  );
}
