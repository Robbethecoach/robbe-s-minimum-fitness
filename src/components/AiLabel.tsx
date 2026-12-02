/** Marks text written by an AI model, as promised in the privacy policy and terms. Use on every AI message. */
const AiLabel = ({ className = '' }: { className?: string }) => (
  <span
    title="Written by AI within Robbe's rules, not checked by Robbe. It can be wrong."
    className={`inline-flex items-center rounded-full border border-border px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground ${className}`}
  >
    AI
  </span>
);

export default AiLabel;
