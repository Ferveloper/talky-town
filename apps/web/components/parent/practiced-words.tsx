"use client";
import { useId, useState } from "react";
import { MessageSquareText } from "lucide-react";
import type { VocabularyItemSummary } from "@talkytown/shared";
import { TalkyCard } from "@/components/ui/talky";

const VISIBLE_WORDS = 12;

export function PracticedWords({ vocabulary }: { vocabulary: VocabularyItemSummary[] }) {
  const [open, setOpen] = useState(false);
  const tableId = useId();
  const hidden = Math.max(0, vocabulary.length - VISIBLE_WORDS);
  return (
    <TalkyCard className="adult-card practiced-words">
      <h2>
        <MessageSquareText size={22} aria-hidden /> Palabras practicadas
      </h2>
      {vocabulary.length === 0 ? (
        <p>Aún no hay palabras practicadas. Aparecerán tras la primera conversación.</p>
      ) : (
        <>
          <div className="word-list">
            {vocabulary.slice(0, VISIBLE_WORDS).map((word) => (
              <span lang="en" key={word.id}>
                {word.term}
              </span>
            ))}
            {hidden > 0 && (
              <button
                type="button"
                className="word-more"
                aria-expanded={open}
                aria-controls={tableId}
                onClick={() => setOpen((value) => !value)}
              >
                {open ? "Ver menos" : `+${hidden} más`}
              </button>
            )}
          </div>
          {open && (
            <div className="table-scroll" id={tableId}>
              <table className="data-table">
                <caption className="sr-only">Vocabulario del perfil</caption>
                <thead>
                  <tr>
                    <th scope="col">Palabra</th>
                    <th scope="col">Prácticas</th>
                    <th scope="col">Usos correctos</th>
                  </tr>
                </thead>
                <tbody>
                  {vocabulary.map((word) => (
                    <tr key={word.id}>
                      <td lang="en">{word.term}</td>
                      <td>{word.practiceCount}</td>
                      <td>{word.successfulUseCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </TalkyCard>
  );
}
