import { useEffect } from 'react';
import { CircleHelp, TriangleAlert } from 'lucide-react';
import type { ActivePrompt } from '../types';

export function PromptModal({
  prompt,
  onChoose,
}: {
  prompt: ActivePrompt | null;
  onChoose: (buttonId: string) => void;
}) {
  useEffect(() => {
    if (!prompt) return;
    const cancelButton =
      prompt.buttons.find((button) => button.id === 'cancel') ?? prompt.buttons[prompt.buttons.length - 1];
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onChoose(cancelButton.id);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [prompt, onChoose]);

  if (!prompt) return null;

  const tone = prompt.tone ?? 'question';
  const Icon = tone === 'warning' ? TriangleAlert : CircleHelp;
  const preferredFocus =
    prompt.focusId ??
    prompt.buttons.find((button) => button.variant === 'primary')?.id ??
    prompt.buttons[0]?.id;

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          const cancelButton =
            prompt.buttons.find((button) => button.id === 'cancel') ??
            prompt.buttons[prompt.buttons.length - 1];
          onChoose(cancelButton.id);
        }
      }}
    >
      <div
        className="modal-card"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="prompt-title"
        aria-describedby={prompt.message ? 'prompt-message' : undefined}
      >
        <div className={`modal-icon modal-icon-${tone}`}>
          <Icon size={22} />
        </div>
        <h2 id="prompt-title" className="modal-title">
          {prompt.title}
        </h2>
        {prompt.message && (
          <p id="prompt-message" className="modal-message">
            {prompt.message}
          </p>
        )}
        <div className="modal-actions">
          {prompt.buttons.map((button) => (
            <button
              key={button.id}
              type="button"
              className={`btn btn-${button.variant ?? 'ghost'}`}
              autoFocus={button.id === preferredFocus}
              onClick={() => onChoose(button.id)}
            >
              {button.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
