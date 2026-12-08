// Compatibility for anatomical annotations saved before the viewer was removed.
/** Uma marca no corpo: onde, o que e (se for dor) quanto doi. */
export interface BodyMark {
  region: string;
  label: string;
  view: "front" | "back";
  kind: "dor" | "lesao" | "procedimento" | "observacao";
  intensity: number | null;
  note: string;
  /** Marca nova em que o médico ainda não disse o que é (não vai pré-escolhido "dor"). */
  pending?: boolean;
}

export interface BodyMarkHistory extends BodyMark {
  date: string;
}

export const BODY_MARK_KIND_LABEL: Record<BodyMark["kind"], string> = {
  dor: "Dor",
  lesao: "Lesão",
  procedimento: "Procedimento",
  observacao: "Observação",
};

export function bodyMarkSummary(m: Pick<BodyMark, "label" | "kind" | "intensity">): string {
  return `${m.label} · ${BODY_MARK_KIND_LABEL[m.kind].toLowerCase()}${m.kind === "dor" && m.intensity !== null ? ` ${m.intensity}/10` : ""}`;
}
