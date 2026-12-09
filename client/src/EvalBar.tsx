import { useEffect, useState } from "react";
import { analyzeFen, formatEval, scoreToWhiteShare } from "./evalEngine";
import "./EvalBar.css";

interface Props {
  fen: string;
  active: boolean;
  orientation?: "w" | "b";
}

export function EvalBar({ fen, active, orientation = "w" }: Props) {
  const [score, setScore] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    setBusy(true);
    const handle = window.setTimeout(() => {
      try {
        const next = analyzeFen(fen, 2);
        if (!cancelled) setScore(next);
      } finally {
        if (!cancelled) setBusy(false);
      }
    }, 40);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [fen, active]);

  if (!active) return null;

  const whiteShare = scoreToWhiteShare(score);
  const whitePct = orientation === "w" ? whiteShare * 100 : (1 - whiteShare) * 100;
  const label = formatEval(score);

  return (
    <div className={`eval-bar ${orientation === "b" ? "flipped" : ""}`} title="Engine evaluation">
      <div className="eval-fill white" style={{ flexGrow: whitePct }} />
      <div className="eval-fill black" style={{ flexGrow: 100 - whitePct }} />
      <span className={`eval-label ${busy ? "busy" : ""}`}>{label}</span>
    </div>
  );
}
